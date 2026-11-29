import { expect, test } from "vitest";
import { costOf } from "./costs.ts";

const tokens = (inputTokens: number, outputTokens: number) => ({ inputTokens, outputTokens });

test("a Gateway call costs what the Gateway billed", () => {
  expect(
    costOf({
      response: { modelId: "openai/gpt-6.2-sol" },
      usage: tokens(17_054, 843),
      providerMetadata: { gateway: { cost: "0.0540697" } },
    }),
  ).toEqual({ model: "openai/gpt-6.2-sol", usd: 0.0540697 });
});

test("a Claude Haiku call costs its tokens and web searches, five times the token price above 100,000 input tokens", () => {
  const haiku = (usage: { inputTokens: number; outputTokens: number }, searches = 0) =>
    costOf({
      response: { modelId: "claude-haiku-5-5" },
      usage,
      providerMetadata: {
        anthropic: { usage: { server_tool_use: { web_search_requests: searches } } },
      },
    }).usd;

  expect(haiku(tokens(20_000, 2_000), 2)).toBeCloseTo(0.002 + 0.001 + 0.02, 10);
  expect(haiku(tokens(120_000, 1_000))).toBeCloseTo((0.012 + 0.0005) * 5, 10);
});

test("a model without a price fails instead of counting as free", () => {
  expect(() =>
    costOf({
      response: { modelId: "claude-sonnet-5-5" },
      usage: tokens(1_000, 100),
      providerMetadata: undefined,
    }),
  ).toThrow("No price for claude-sonnet-5-5");
});
