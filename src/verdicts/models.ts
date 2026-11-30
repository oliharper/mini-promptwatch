import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { Output, streamText } from "ai";
import { z } from "zod";
import { type Cost, costOf, FREE } from "#costs/costs.ts";
import { type InternalModel, type Mode } from "#models.ts";
import savedEvidence from "./fake-evidence.json" with { type: "json" };

const stance = z.enum(["supports", "contradicts", "related"]);

const checkedClaims = z.object({
  claims: z.array(
    z.object({
      claim: z.number().int(),
      quotes: z.array(z.object({ quote: z.string(), stance })),
    }),
  ),
});

export type Checked = z.infer<typeof checkedClaims>["claims"][number];

export type Page = { url: string; title: string | null; text: string };

export type Judge = (
  claims: string[],
  page: Page,
  brand: string,
  abortSignal: AbortSignal,
) => Promise<{ claims: Checked[]; cost: Cost }>;

export const judgeModel: InternalModel = {
  model: anthropic("claude-haiku-5-5"),
  providerOptions: { anthropic: { effort: "high" } satisfies AnthropicLanguageModelOptions },
};

export function judgeFor(mode: Mode) {
  return mode === "fake" ? fakeJudge : judgeWith(judgeModel);
}

export function judgeWith(settings: InternalModel): Judge {
  return async (claims, page, brand, abortSignal) => {
    const result = streamText({
      ...settings,
      system: judgingInstructions(brand),
      prompt: [
        "Claims:",
        ...claims.map((claim, index) => `${index}. ${claim}`),
        "",
        `Page: ${page.url}`,
        ...(page.title ? [`Title: ${page.title}`] : []),
        "",
        page.text,
      ].join("\n"),
      output: Output.object({ schema: checkedClaims }),
      maxRetries: 0,
      abortSignal,
    });
    for await (const part of result.fullStream) if (part.type === "error") throw part.error;
    const [output, response, usage, providerMetadata] = await Promise.all([
      result.output,
      result.response,
      result.usage,
      result.providerMetadata,
    ]);
    return { claims: output.claims, cost: costOf({ response, usage, providerMetadata }) };
  };
}

const savedQuote = z.object({ claim: z.string(), quote: z.string(), stance });

const saved = z.record(z.string(), z.array(savedQuote)).parse(savedEvidence);

const fakeJudge: Judge = async (claims, page) => ({
  claims: claims.map((text, claim) => ({
    claim,
    quotes: (saved[page.url] ?? [])
      .filter((quoted) => quoted.claim === text)
      .map(({ quote, stance }) => ({ quote, stance })),
  })),
  cost: FREE,
});

const judgingInstructions = (brand: string) => `\
You check claims that AI assistants made about ${brand} against one web page, so that ${brand} sees which of the claims the page confirms or contradicts, with the page's own words as proof.

You get the numbered claims and the text of the page, one block of the page per line. Judge each claim only by what this page states. Do not use what you know about ${brand} from anywhere else, even when you are sure of it: a claim this page does not settle stays unsettled, and that is a valid result.

For each claim the page speaks to, quote the passages that show it and give each quote a stance:
- supports: the passage states the claim's whole fact about the same subject. "The standing desk costs €489" supports "the standing desk costs €489"; "desks from €389" does not, and neither does a passage about another product or another brand.
- contradicts: the passage states a different value for the same fact about the same subject, or says the fact no longer holds. "The standing desk now costs €529" contradicts "the standing desk costs €489", and "we no longer ship to Spain" contradicts "ships to Spain".
- related: the passage is about the claim's subject but neither confirms nor refutes it, such as "prices depend on the size" next to a claim about one price.

A page may describe several offerings, such as plans for different kinds of customers. A passage contradicts a claim only when it is about the offering the claim is about; when the claim does not say which offering it means, a passage about one of several offerings is related.

Each quote is shown to a person next to the claim, so it must let them see the subject and the value together: "Desk Pro €489", not "€489". Quote the shortest passage that does this, in whole words, copied character for character from a single line of the page. When the page puts the subject and the value on different lines, such as a product named in a table's header and its price in a row below, quote both lines, each with the claim's stance. Code checks every quote against the page and discards any that it does not find, and only quotes that pass count toward a verdict. Give at most three quotes per claim, the clearest first.

Return every claim number, each with its quotes; a claim the page does not speak to gets an empty list. Code checks that every number is there, and a missing one means the page has to be checked again.

Think the problem through before you answer.`;
