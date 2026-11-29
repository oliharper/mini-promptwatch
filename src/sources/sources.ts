import { and, asc, eq, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { claimMentions, claims } from "#claims/schema.ts";
import { recordCost } from "#costs/costs.ts";
import { db, type Transaction } from "#db/client.ts";
import { isNamed } from "#mentions/mentions.ts";
import { projects } from "#projects/schema.ts";
import { type DeadJob, getSender, isPermanent, lastError, type QueuedJob } from "#queue.ts";
import { answers, runs } from "#runs/schema.ts";
import { queueCheck } from "#verdicts/verdicts.ts";
import type { FindCandidates, PickSources, Read } from "./models.ts";
import { sources } from "./schema.ts";
import { isOnSite, normalizeUrl } from "./site.ts";

export const PICK_QUEUE = "pick-sources";
export const FAILED_PICK_QUEUE = "pick-sources-failed";
export const READ_QUEUE = "read-source";
export const FAILED_READ_QUEUE = "read-source-failed";

export type PickJob = { runId: string };
export type ReadJob = { sourceId: string };

const MAX_PICKED = 15;

export async function queuePicking(tx: Transaction, runId: string) {
  const boss = await getSender();
  await boss.send(PICK_QUEUE, { runId } satisfies PickJob, { db: fromDrizzle(tx, sql) });
}

export async function processPickJob(
  job: QueuedJob<PickJob>,
  steps: { find: FindCandidates; pick: PickSources },
) {
  try {
    await pickSources(job.data.runId, steps, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await failPicking(job.data.runId, error.message);
  }
}

export async function processFailedPickJob(job: DeadJob<PickJob>) {
  await failPicking(job.data.runId, lastError(job));
}

async function failPicking(runId: string, error: string | undefined) {
  await db
    .update(runs)
    .set({ sourcesStatus: "failed", sourcesError: error })
    .where(and(eq(runs.id, runId), eq(runs.sourcesStatus, "pending")));
}

async function pickSources(
  runId: string,
  steps: { find: FindCandidates; pick: PickSources },
  abortSignal: AbortSignal,
) {
  const [run] = await db
    .select({
      sourcesStatus: runs.sourcesStatus,
      brand: projects.brandName,
      website: projects.websiteUrl,
    })
    .from(runs)
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(runs.id, runId));
  if (run.sourcesStatus !== "pending") return;

  const runClaims = await db
    .select({ text: claims.text })
    .from(claims)
    .where(eq(claims.runId, runId))
    .orderBy(asc(claims.id));
  const candidates = await steps.find(run.website, abortSignal);
  const picks =
    candidates.length > 0
      ? await steps.pick(
          runClaims.map((claim) => claim.text),
          candidates,
          run.brand,
          abortSignal,
        )
      : undefined;
  const picked = [...new Set(picks?.pages)]
    .filter((index) => index >= 0 && index < candidates.length)
    .slice(0, MAX_PICKED)
    .map((index) => candidates[index]);
  const cited = (await citedUrls(runId)).filter((url) => !picked.includes(url));

  const rows = [
    ...picked.map((url) => ({ url, picked: true })),
    ...cited.map((url) => ({ url, picked: false })),
  ].map((source) => ({ ...source, runId }));

  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(runs)
      .set({ sourcesStatus: "done" })
      .where(and(eq(runs.id, runId), eq(runs.sourcesStatus, "pending")))
      .returning({ id: runs.id });
    if (!finished) return;
    if (picks) await recordCost(tx, runId, "picking", picks.cost);
    if (rows.length === 0) return;
    const created = await tx.insert(sources).values(rows).returning({ id: sources.id });
    const boss = await getSender();
    const jobs = created.map(({ id }) => ({ data: { sourceId: id } satisfies ReadJob }));
    await boss.insert(READ_QUEUE, jobs, { db: fromDrizzle(tx, sql) });
  });
}

async function citedUrls(runId: string) {
  const withClaims = await db
    .selectDistinct({ id: answers.id, citations: answers.citations })
    .from(answers)
    .innerJoin(claimMentions, eq(claimMentions.answerId, answers.id))
    .where(eq(answers.runId, runId));
  const urls = withClaims.flatMap((answer) =>
    (answer.citations ?? []).map((citation) => normalizeUrl(citation.url)),
  );
  return [...new Set(urls)];
}

export async function processReadJob(job: QueuedJob<ReadJob>, read: Read) {
  const [source] = await db
    .select({
      url: sources.url,
      status: sources.status,
      brand: projects.brandName,
      otherNames: projects.otherNames,
      website: projects.websiteUrl,
    })
    .from(sources)
    .innerJoin(runs, eq(runs.id, sources.runId))
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(sources.id, job.data.sourceId));
  if (source.status !== "pending") return;

  const result = await read(source.url, job.signal);
  const isWorthChecking =
    result.status === "read" &&
    (isOnSite(result.finalUrl, source.website) ||
      isNamed(result.text, source.brand, ...source.otherNames));
  await finishReading(job.data.sourceId, result, isWorthChecking);
}

export async function processFailedReadJob(job: DeadJob<ReadJob>) {
  await finishReading(job.data.sourceId, { status: "failed", error: lastError(job) }, false);
}

type Reading = Pick<
  typeof sources.$inferInsert,
  "finalUrl" | "status" | "error" | "title" | "published" | "text"
>;

async function finishReading(sourceId: string, result: Reading, isWorthChecking: boolean) {
  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(sources)
      .set({ ...result, readAt: new Date(), checkStatus: isWorthChecking ? "pending" : "skipped" })
      .where(and(eq(sources.id, sourceId), eq(sources.status, "pending")))
      .returning({ id: sources.id });
    if (finished && isWorthChecking) await queueCheck(tx, sourceId);
  });
}

export async function getSources(runId: string) {
  const rows = await db
    .select({
      id: sources.id,
      url: sources.url,
      finalUrl: sources.finalUrl,
      picked: sources.picked,
      status: sources.status,
      error: sources.error,
      title: sources.title,
      published: sources.published,
      checkStatus: sources.checkStatus,
      checkError: sources.checkError,
      website: projects.websiteUrl,
    })
    .from(sources)
    .innerJoin(runs, eq(runs.id, sources.runId))
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(sources.runId, runId))
    .orderBy(asc(sources.id));
  return rows.map(({ website, ...source }) => {
    const address = source.finalUrl ?? source.url;
    return { ...source, address, onBrandSite: isOnSite(address, website) };
  });
}

export type Source = Awaited<ReturnType<typeof getSources>>[number];
