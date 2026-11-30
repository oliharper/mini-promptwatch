import { anthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { type generateText, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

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
  const finishReason = { unified: "stop" as const, raw: undefined };
  const usage = {
    inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 0, text: 0, reasoning: undefined },
  };
  return new MockLanguageModelV4({
    modelId: "fake",
    doGenerate: {
      content: [
        { type: "text", text, citations: citations.map((url) => ({ source: source(url) })) },
        ...sources.map(source),
      ],
      finishReason,
      usage,
      warnings: [],
    },
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start", id: "text" },
          { type: "text-delta", id: "text", delta: text },
          { type: "text-end", id: "text" },
          { type: "finish", finishReason, usage },
        ],
      }),
    }),
  });
}
