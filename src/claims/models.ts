import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { Mode } from "../runs/models.ts";
import savedClaims from "./fake-claims.json" with { type: "json" };

export type ClaimsModel = Pick<Parameters<typeof generateText>[0], "model" | "providerOptions">;

export const claimsModel: ClaimsModel = {
  model: anthropic("claude-haiku-5-5"),
  providerOptions: { anthropic: { effort: "medium" } satisfies AnthropicLanguageModelOptions },
};

const foundClaims = z.object({
  claims: z.array(z.object({ claim: z.string(), quote: z.string(), unsure: z.boolean() })),
});

export type FoundClaim = z.infer<typeof foundClaims>["claims"][number];

const claimGroups = z.object({ groups: z.array(z.array(z.number().int())) });

type Answer = { text: string; trackedModel: string };

export type Extract = (
  answer: Answer,
  brand: string,
  abortSignal: AbortSignal,
) => Promise<FoundClaim[]>;

export type Group = (
  claims: string[],
  brand: string,
  abortSignal: AbortSignal,
) => Promise<number[][]>;

export function claimSteps(mode: Mode) {
  if (mode === "fake") return { extract: fakeExtract, group: groupSameText };
  return { extract: extractWith(claimsModel), group: groupWith(claimsModel) };
}

export function extractWith(settings: ClaimsModel): Extract {
  return async (answer, brand, abortSignal) => {
    const { output } = await generateText({
      ...settings,
      system: extractionInstructions(brand),
      prompt: answer.text,
      output: Output.object({ schema: foundClaims }),
      maxRetries: 0,
      abortSignal,
    });
    return output.claims;
  };
}

export function groupWith(settings: ClaimsModel): Group {
  return async (claims, brand, abortSignal) => {
    const { output } = await generateText({
      ...settings,
      system: groupingInstructions(brand),
      prompt: claims.map((claim, index) => `${index}. ${claim}`).join("\n"),
      output: Output.object({ schema: claimGroups }),
      maxRetries: 0,
      abortSignal,
    });
    return output.groups;
  };
}

const fakeClaims: Record<string, FoundClaim[]> = savedClaims;

const fakeExtract: Extract = async (answer) => fakeClaims[answer.trackedModel];

const groupSameText: Group = async (claims) => [
  ...Map.groupBy(claims.keys(), (index) => claims[index]).values(),
];

const extractionInstructions = (brand: string) => `\
You read an answer that an AI assistant gave to a person, and list the facts it states about ${brand}, so that each one can later be checked against ${brand}'s own website and ${brand} sees where AI assistants are wrong about it.

A fact here is something ${brand}'s website could confirm or refute: what ${brand} offers, what it costs, what it includes, where and how it is available, and facts about the company itself.

Leave out:
- opinions, judgements and recommendations, such as "great value" or "best for beginners";
- rankings and comparisons with other brands; from a comparison keep only the fact about ${brand}, if there is one;
- statements about other companies;
- advice to the reader;
- facts that only repeat another fact you list, such as "has three models" next to the three models.

The answer may be prose, analysis, a list or a table. A fact counts wherever the answer states it, even inside reasoning such as "B is cheaper at $15 a month".

Each claim gets one verdict from the website, confirmed or contradicted, and a claim that holds two facts cannot get one when one part is right and the other wrong. So each claim:
- states exactly one fact with one value: split wherever one part could be true while the other is false. Where the answer lists several items, such as features, products or places, write one claim per item: "the standing desk costs €489 and comes in four colours" is two claims, and "ships to France, Spain and Italy" is three. Keep together what is only true or false as a whole, such as "delivery is free on orders over €100";
- is read later without the answer, next to claims from other answers, so it names ${brand} and keeps a condition only when the fact would be wrong without it, such as which product or plan it is about, or the billing period when the answer gives different prices for each; it leaves out other qualifiers;
- says only what the answer states; something it only implies, such as a feature guessed from who a product suits, is left out, not marked unsure;
- is one short, plain sentence in your own words, however the answer is written, and states the fact plainly even when the answer is unsure of it.

Set \`unsure\` to true when the answer presents the fact as uncertain, disputed or out of date, such as "one review says there is a free trial", so that ${brand} sees it as a doubt rather than a statement; otherwise set it to false.

For each claim, copy as \`quote\` the shortest passage of the answer that states the fact, in whole words, character for character, including any markdown. It is checked against the answer and shown as the claim's source.

If the answer states no such facts about ${brand}, return an empty list.

Think the problem through before you answer.`;

const groupingInstructions = (brand: string) => `\
Each numbered line is a claim about ${brand}, taken from several AI answers. Group the claims that a reader would take as the same statement, however they are worded, so that ${brand} sees how many answers make each statement.

Claims belong together when they say the same thing about the same subject, such as the same product or plan, even if one adds a detail that does not change it: "the standing desk costs €489" and "the standing desk costs about €489 in the online shop" go together. Claims with different values always stay apart, because that is where answers disagree: "the standing desk costs €489" and "the standing desk costs €529" go in separate groups, and so do claims with the same value about different subjects. A claim with no equal is a group of its own. Put every claim number in exactly one group.

Think the problem through before you answer.`;
