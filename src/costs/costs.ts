import { eq, sql } from "drizzle-orm";
import { db, type Transaction } from "#db/client.ts";
import type { Cost } from "#models.ts";
import { modelCalls, type step } from "./schema.ts";

export type Step = (typeof step.enumValues)[number];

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
