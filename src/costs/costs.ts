import type { LanguageModelUsage, ProviderMetadata } from "ai";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Transaction } from "#db/client.ts";
import { modelCalls, type modelCallStep } from "./schema.ts";

export type Step = (typeof modelCallStep.enumValues)[number];

export type Cost = { model: string; usd: number };

export const FREE: Cost = { model: "fake", usd: 0 };

type Billed = {
  response: { modelId: string };
  usage: Pick<LanguageModelUsage, "inputTokens" | "outputTokens">;
  providerMetadata: ProviderMetadata | undefined;
};

const billing = z.object({
  gateway: z.object({ cost: z.string().min(1).pipe(z.coerce.number()) }).optional(),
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
  if (!price) throw Object.assign(new Error(`No price for ${model}`), { isRetryable: false });
  const input = usage.inputTokens ?? 0;
  const factor = input > LONG_PROMPT_TOKENS ? LONG_PROMPT_FACTOR : 1;
  const tokens = (input * price.input + (usage.outputTokens ?? 0) * price.output) * factor;
  const searches = billed.anthropic?.usage.server_tool_use?.web_search_requests ?? 0;
  return { model, usd: tokens / 1_000_000 + searches * PER_SEARCH };
}

export async function recordCost(tx: Transaction, runId: string, step: Step, cost: Cost) {
  await tx.insert(modelCalls).values({ runId, step, ...cost });
}

export async function getCosts(runId: string) {
  return db
    .select({
      step: modelCalls.step,
      model: modelCalls.model,
      calls: sql<number>`count(*)::int`,
      usd: sql<number>`sum(${modelCalls.usd})::float8`,
    })
    .from(modelCalls)
    .where(eq(modelCalls.runId, runId))
    .groupBy(modelCalls.step, modelCalls.model)
    .orderBy(modelCalls.step, modelCalls.model);
}

export type RunCost = Awaited<ReturnType<typeof getCosts>>[number];
