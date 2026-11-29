import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";

export const trackedModels = [
  { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol" },
  { id: "google/gemini-4-hydrogen", name: "Gemini 4 Hydrogen" },
];

export const MODES = ["fake", "claude", "live"] as const;
export type Mode = (typeof MODES)[number];

export type ModelCall = Pick<
  Parameters<typeof generateText>[0],
  "model" | "tools" | "providerOptions"
> & { citedIn: "text" | "sources" };

const MAX_SEARCHES = 2;

export function modelFor(id: string, mode: Mode): ModelCall {
  if (mode === "fake") {
    return {
      model: fakeModel({
        text: "This is a fake answer. Set MODELS=claude or MODELS=live for real ones.",
        sources: ["https://example.com/"],
      }),
      citedIn: "sources",
    };
  }
  if (mode === "claude") {
    return {
      model: anthropic("claude-haiku-5-5"),
      tools: { web_search: anthropic.tools.webSearch_20260318({ maxUses: MAX_SEARCHES }) },
      citedIn: "text",
    };
  }
  if (id === "openai/gpt-6.2-sol") {
    return {
      model: id,
      tools: { web_search: openai.tools.webSearch({ searchContextSize: "low" }) },
      providerOptions: { openai: { maxToolCalls: MAX_SEARCHES } },
      citedIn: "text",
    };
  }
  if (id === "google/gemini-4-hydrogen") {
    // The Gateway routes Gemini through Google AI Studio or Vertex AI, and each reads only the options under its own name.
    const thinking = { thinkingConfig: { thinkingLevel: "low" } };
    return {
      model: id,
      tools: { google_search: google.tools.googleSearch({}) },
      providerOptions: { google: thinking, vertex: thinking },
      citedIn: "sources",
    };
  }
  throw new Error(`Unknown tracked model: ${id}`);
}

type FakeAnswer = { text: string; sources?: string[]; citations?: string[] };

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
