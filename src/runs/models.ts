import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";

// The models whose answers we track. Every run asks each of them every prompt.
export const trackedModels = [
  { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol" },
  { id: "google/gemini-4-hydrogen", name: "Gemini 4 Hydrogen" },
];

// Who answers for the tracked models:
// - fake: a fixed answer without any network call, for tests and a first `docker compose up`;
// - claude: Claude with web search stands in for every tracked model, paid from the API
//   credits of the Claude plan rather than the Gateway budget, for development;
// - live: the tracked models themselves through Vercel AI Gateway, paid.
export const MODES = ["fake", "claude", "live"] as const;
export type Mode = (typeof MODES)[number];

// How to ask one model: its generateText settings, and where it lists the pages it cited.
// OpenAI and Claude mark them inside the answer text; Gemini lists its sources.
export type ModelCall = Pick<
  Parameters<typeof generateText>[0],
  "model" | "tools" | "providerOptions"
> & { citedIn: "text" | "sources" };

// Searches cost more than the tokens of an answer (one search costs about $0.01), so an answer
// may search at most this often wherever the provider lets us set a limit.
const MAX_SEARCHES = 2;

// Built for every job, because a fake model keeps a record of every call made to it.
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
  // A plain model id goes through Vercel AI Gateway, which reads AI_GATEWAY_API_KEY.
  // Web search is turned on, and the model decides whether to use it.
  // Each model gets the lightest search its provider offers.
  if (id === "openai/gpt-6.2-sol") {
    return {
      model: id,
      tools: { web_search: openai.tools.webSearch({ searchContextSize: "low" }) },
      providerOptions: { openai: { maxToolCalls: MAX_SEARCHES } },
      citedIn: "text",
    };
  }
  if (id === "google/gemini-4-hydrogen") {
    // Google Search grounding has no limit on searches. Less thinking is the closest control:
    // the model plans fewer searches. The Gateway may route Gemini through Google AI Studio
    // or Vertex AI, and each reads its options under its own name.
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

// A model that answers with the given text, and with links as sources or as citations
// in the text, the two ways real providers return them.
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
