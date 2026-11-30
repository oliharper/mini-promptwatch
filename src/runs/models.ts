import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { generateText } from "ai";
import { type FakeAnswer, fakeModel, type Mode } from "#models.ts";
import savedAnswers from "./fake-answers.json" with { type: "json" };

export const trackedModels = [
  { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol" },
  { id: "google/gemini-4-hydrogen", name: "Gemini 4 Hydrogen" },
];

export type TrackedModel = (typeof trackedModels)[number];

export function modelName(id: string) {
  return trackedModels.find((model) => model.id === id)?.name ?? id;
}

export type ModelCall = Pick<
  Parameters<typeof generateText>[0],
  "model" | "tools" | "providerOptions"
> & { citedIn: "text" | "sources" };

const MAX_SEARCHES = 2;

export function modelFor(id: string, mode: Mode): ModelCall {
  if (mode === "fake") {
    return { model: fakeModel(fakeAnswers[id]), citedIn: "sources" };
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

const fakeAnswers: Record<string, FakeAnswer> = savedAnswers;
