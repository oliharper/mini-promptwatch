import { and, asc, eq, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { claims } from "#claims/schema.ts";
import { recordCost } from "#costs/costs.ts";
import { db, type Transaction } from "#db/client.ts";
import { projects } from "#projects/schema.ts";
import { type DeadJob, getSender, isPermanent, lastError, type QueuedJob } from "#queue.ts";
import { runs } from "#runs/schema.ts";
import { sources } from "#sources/schema.ts";
import type { Checked, Judge } from "./models.ts";
import { evidence } from "./schema.ts";

export const CHECK_QUEUE = "check-source";
export const FAILED_CHECK_QUEUE = "check-source-failed";

export type CheckJob = { sourceId: string };

export async function queueCheck(tx: Transaction, sourceId: string) {
  const boss = await getSender();
  await boss.send(CHECK_QUEUE, { sourceId } satisfies CheckJob, { db: fromDrizzle(tx, sql) });
}

export async function processCheckJob(job: QueuedJob<CheckJob>, judge: Judge) {
  try {
    await checkSource(job.data.sourceId, judge, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await failCheck(job.data.sourceId, error.message);
  }
}

export async function processFailedCheckJob(job: DeadJob<CheckJob>) {
  await failCheck(job.data.sourceId, lastError(job));
}

async function failCheck(sourceId: string, error: string | undefined) {
  await db
    .update(sources)
    .set({ checkStatus: "failed", checkError: error })
    .where(and(eq(sources.id, sourceId), eq(sources.checkStatus, "pending")));
}

async function checkSource(sourceId: string, judge: Judge, abortSignal: AbortSignal) {
  const [source] = await db
    .select({
      runId: sources.runId,
      url: sources.url,
      title: sources.title,
      text: sources.text,
      checkStatus: sources.checkStatus,
      brand: projects.brandName,
    })
    .from(sources)
    .innerJoin(runs, eq(runs.id, sources.runId))
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(sources.id, sourceId));
  if (source.checkStatus !== "pending") return;

  const runClaims = await db
    .select({ id: claims.id, text: claims.text })
    .from(claims)
    .where(eq(claims.runId, source.runId))
    .orderBy(asc(claims.id));
  const text = source.text ?? "";
  const checked = await judge(
    runClaims.map((claim) => claim.text),
    { url: source.url, title: source.title, text },
    source.brand,
    abortSignal,
  );
  const { missing, kept, dropped } = readCheck(checked.claims, runClaims.length, text);
  if (missing.length > 0) throw new Error(`The check left out claims ${missing.join(", ")}`);
  for (const quote of dropped) console.warn(`Dropped a quote of source ${sourceId}:`, quote);
  const rows = kept.map(({ claim, quote, stance }) => ({
    sourceId,
    claimId: runClaims[claim].id,
    quote,
    stance,
  }));

  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(sources)
      .set({ checkStatus: "done" })
      .where(and(eq(sources.id, sourceId), eq(sources.checkStatus, "pending")))
      .returning({ id: sources.id });
    if (!finished) return;
    await recordCost(tx, source.runId, "check", checked.cost);
    if (rows.length > 0) await tx.insert(evidence).values(rows);
  });
}

export function readCheck(checked: Checked[], claimCount: number, text: string) {
  const answered = new Set(checked.map(({ claim }) => claim));
  const missing = Array.from({ length: claimCount }, (_, claim) => claim).filter(
    (claim) => !answered.has(claim),
  );
  const quoted = checked.flatMap(({ claim, quotes }) =>
    quotes.map((quote) => ({ claim, ...quote })),
  );
  const isVerified = ({ claim, quote }: (typeof quoted)[number]) =>
    claim >= 0 &&
    claim < claimCount &&
    quote !== "" &&
    !quote.includes("\n") &&
    text.includes(quote);
  return {
    missing,
    kept: quoted.filter(isVerified),
    dropped: quoted.filter((quote) => !isVerified(quote)),
  };
}
