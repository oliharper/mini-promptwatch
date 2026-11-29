import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { Mode } from "../runs/models.ts";
import savedClaims from "./fake-claims.json" with { type: "json" };

export type ClaimsModel = Pick<Parameters<typeof generateText>[0], "model" | "providerOptions">;

export const claimsModel: ClaimsModel = {
  model: anthropic("claude-opus-5-5"),
  providerOptions: { anthropic: { effort: "medium" } satisfies AnthropicLanguageModelOptions },
};

const foundClaims = z.object({
  claims: z.array(z.object({ claim: z.string(), quote: z.string() })),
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
You read an answer that an AI assistant gave to a buyer, and list the facts it states about ${brand}, so that each one can later be checked against ${brand}'s own website.

List a fact only if ${brand}'s website could confirm or refute it: prices and plans, limits and quotas, features, integrations, supported platforms or AI engines, free trials, security and compliance, facts about the company.

Leave out:
- opinions, recommendations and judgements, such as "best for small teams" or "easy to use";
- rankings and comparisons with other products; from a comparison keep only the fact about ${brand}, if there is one;
- statements about other companies;
- advice to the reader.

Each claim:
- states one fact with one value: "the Starter plan costs $95 per month and includes 50 prompts" is two claims;
- stands on its own: it names ${brand} and keeps every condition the fact depends on, such as the plan;
- is one short, plain sentence.

For each claim, copy as \`quote\` the shortest passage of the answer that states the fact, character for character, including any markdown.

If the answer states no such facts about ${brand}, return an empty list.`;

const groupingInstructions = (brand: string) => `\
Each numbered line is a claim about ${brand}, taken from several AI answers. Group the claims that state the same fact with the same value, however they are worded.

Claims about the same thing with different values are different facts: "the Starter plan costs $95 per month" and "the Starter plan costs $89 per month" go in separate groups. A claim with no equal is a group of its own. Put every claim number in exactly one group.`;
