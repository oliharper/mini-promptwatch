import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import type { generateText, LanguageModelUsage, ProviderMetadata } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";

export const MODES = ["fake", "claude", "live"] as const;
export type Mode = (typeof MODES)[number];

export type InternalModel = Pick<Parameters<typeof generateText>[0], "model" | "providerOptions">;

export const internalModel: InternalModel = {
  model: anthropic("claude-haiku-5-5"),
  providerOptions: { anthropic: { effort: "medium" } satisfies AnthropicLanguageModelOptions },
};

export type FakeAnswer = { text: string; sources?: string[]; citations?: string[] };

export function fakeModel({ text, sources = [], citations = [] }: FakeAnswer) {
  const source = (url: string) => ({
    type: "source" as const,
    sourceType: "url" as const,
    id: url,
    url,
  });
  return new MockLanguageModelV4({
    modelId: "fake",
    doGenerate: {
      content: [
        { type: "text", text, citations: citations.map((url) => ({ source: source(url) })) },
        ...sources.map(source),
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 0, text: 0, reasoning: undefined },
      },
      warnings: [],
    },
  });
}

export type Cost = { model: string; usd: number };

export const FREE: Cost = { model: "fake", usd: 0 };

type Billed = {
  response: { modelId: string };
  usage: Pick<LanguageModelUsage, "inputTokens" | "outputTokens">;
  providerMetadata: ProviderMetadata | undefined;
};

const billing = z.object({
  gateway: z.object({ cost: z.coerce.number() }).optional(),
  anthropic: z
    .object({
      usage: z.object({
        server_tool_use: z.object({ web_search_requests: z.number() }).optional(),
      }),
    })
    .optional(),
});

const perMillionTokens: Record<string, { input: number; output: number }> = {
  fake: { input: 0, output: 0 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};
const LONG_PROMPT_TOKENS = 100_000;
const LONG_PROMPT_FACTOR = 5;
const PER_SEARCH = 0.01;

export function costOf({ response, usage, providerMetadata }: Billed): Cost {
  const model = response.modelId;
  const billed = billing.parse(providerMetadata ?? {});
  if (billed.gateway) return { model, usd: billed.gateway.cost };

  const price = perMillionTokens[model];
  if (!price) throw new Error(`No price for ${model}`);
  const input = usage.inputTokens ?? 0;
  const factor = input > LONG_PROMPT_TOKENS ? LONG_PROMPT_FACTOR : 1;
  const tokens = (input * price.input + (usage.outputTokens ?? 0) * price.output) * factor;
  const searches = billed.anthropic?.usage.server_tool_use?.web_search_requests ?? 0;
  return { model, usd: tokens / 1_000_000 + searches * PER_SEARCH };
}
