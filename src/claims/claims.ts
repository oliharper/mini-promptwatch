import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { db, type Transaction } from "#db/client.ts";
import { type Cost, recordCost } from "#costs/costs.ts";
import { namesBrand } from "#mentions/mentions.ts";
import { queuePicking } from "#sources/sources.ts";
import { projects } from "#projects/schema.ts";
import { type DeadJob, getSender, isPermanent, lastError, type QueuedJob } from "#queue.ts";
import { trackedModels } from "#runs/models.ts";
import { answers, runs } from "#runs/schema.ts";
import type { Extract, FoundClaim, Group } from "./models.ts";
import { claims, statements } from "./schema.ts";

export const EXTRACT_QUEUE = "extract-claims";
export const FAILED_EXTRACT_QUEUE = "extract-claims-failed";
export const GROUP_QUEUE = "group-claims";
export const FAILED_GROUP_QUEUE = "group-claims-failed";

export type ExtractJob = { answerId: string };
export type GroupJob = { runId: string };

export async function queueExtraction(tx: Transaction, answerId: string) {
  const boss = await getSender();
  await boss.send(EXTRACT_QUEUE, { answerId } satisfies ExtractJob, { db: fromDrizzle(tx, sql) });
}

export async function queueGroupingIfLast(tx: Transaction, runId: string) {
  await tx.select({ id: runs.id }).from(runs).where(eq(runs.id, runId)).for("no key update");
  const [unfinished] = await tx
    .select({ id: answers.id })
    .from(answers)
    .where(and(eq(answers.runId, runId), eq(answers.claimsStatus, "pending")))
    .limit(1);
  if (unfinished) return;

  const boss = await getSender();
  await boss.send(GROUP_QUEUE, { runId } satisfies GroupJob, { db: fromDrizzle(tx, sql) });
}

export async function processExtractJob(job: QueuedJob<ExtractJob>, extract: Extract) {
  try {
    await extractClaims(job.data.answerId, extract, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await finishExtraction(job.data.answerId, {
      claimsStatus: "failed",
      claimsError: error.message,
    });
  }
}

export async function processFailedExtractJob(job: DeadJob<ExtractJob>) {
  await finishExtraction(job.data.answerId, {
    claimsStatus: "failed",
    claimsError: lastError(job),
  });
}

async function extractClaims(answerId: string, extract: Extract, abortSignal: AbortSignal) {
  const [answer] = await db
    .select({
      text: answers.text,
      trackedModel: answers.trackedModel,
      claimsStatus: answers.claimsStatus,
      brandName: projects.brandName,
      otherNames: projects.otherNames,
    })
    .from(answers)
    .innerJoin(runs, eq(runs.id, answers.runId))
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(answers.id, answerId));
  if (answer.claimsStatus !== "pending") return;

  const text = answer.text ?? "";
  const extracted = namesBrand(text, answer)
    ? await extract({ text, trackedModel: answer.trackedModel }, answer.brandName, abortSignal)
    : undefined;
  const found = extracted?.claims ?? [];
  const isVerified = (claim: FoundClaim) =>
    isQuoted(claim.quote, text) && namesBrand(claim.claim, answer);
  for (const claim of found.filter((claim) => !isVerified(claim))) {
    console.warn(`Dropped a claim of answer ${answerId}:`, claim);
  }

  await finishExtraction(
    answerId,
    { claimsStatus: "done" },
    found.filter(isVerified),
    extracted?.cost,
  );
}

function isQuoted(quote: string, text: string) {
  const normalized = normalize(quote);
  return normalized !== "" && normalize(text).includes(normalized);
}

function normalize(text: string) {
  return text
    .replaceAll("*", "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

async function finishExtraction(
  answerId: string,
  result: { claimsStatus: "done" | "failed"; claimsError?: string },
  found: FoundClaim[] = [],
  cost?: Cost,
) {
  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(answers)
      .set(result)
      .where(and(eq(answers.id, answerId), eq(answers.claimsStatus, "pending")))
      .returning({ runId: answers.runId });
    if (!finished) return;
    if (found.length > 0) {
      await tx
        .insert(statements)
        .values(found.map(({ claim, quote }) => ({ answerId, text: claim, quote })));
    }
    await queueGroupingIfLast(tx, finished.runId);
    if (cost) await recordCost(tx, finished.runId, "extraction", cost);
  });
}

export async function processGroupJob(job: QueuedJob<GroupJob>, group: Group) {
  try {
    await groupClaims(job.data.runId, group, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await failGrouping(job.data.runId, error.message);
  }
}

export async function processFailedGroupJob(job: DeadJob<GroupJob>) {
  await failGrouping(job.data.runId, lastError(job));
}

async function failGrouping(runId: string, error: string | undefined) {
  await db
    .update(runs)
    .set({ claimsStatus: "failed", claimsError: error })
    .where(and(eq(runs.id, runId), eq(runs.claimsStatus, "pending")));
}

async function groupClaims(runId: string, group: Group, abortSignal: AbortSignal) {
  const [run] = await db
    .select({ claimsStatus: runs.claimsStatus, brand: projects.brandName })
    .from(runs)
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(runs.id, runId));
  if (run.claimsStatus !== "pending") return;

  const runStatements = await db
    .select({ id: statements.id, text: statements.text })
    .from(statements)
    .innerJoin(answers, eq(answers.id, statements.answerId))
    .where(eq(answers.runId, runId))
    .orderBy(asc(statements.id));
  const texts = runStatements.map((statement) => statement.text);
  const grouped = texts.length > 0 ? await group(texts, run.brand, abortSignal) : undefined;

  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(runs)
      .set({ claimsStatus: "done", sourcesStatus: runStatements.length > 0 ? "pending" : "done" })
      .where(and(eq(runs.id, runId), eq(runs.claimsStatus, "pending")))
      .returning({ id: runs.id });
    if (!finished) return;
    if (grouped) await recordCost(tx, runId, "grouping", grouped.cost);
    if (runStatements.length > 0) await queuePicking(tx, runId);
    for (const indexes of everyClaimOnce(grouped?.groups ?? [], runStatements.length)) {
      const members = indexes.map((index) => runStatements[index]);
      const [claim] = await tx
        .insert(claims)
        .values({ runId, text: members[0].text })
        .returning({ id: claims.id });
      await tx
        .update(statements)
        .set({ claimId: claim.id })
        .where(
          inArray(
            statements.id,
            members.map((member) => member.id),
          ),
        );
    }
  });
}

function everyClaimOnce(groups: number[][], count: number) {
  const ownGroups = Array.from({ length: count }, (_, index) => [index]);
  const placed = new Set<number>();
  const result: number[][] = [];
  for (const group of [...groups, ...ownGroups]) {
    const members = group.filter((index) => index >= 0 && index < count && !placed.has(index));
    for (const index of members) placed.add(index);
    if (members.length > 0) result.push(members);
  }
  return result;
}

export async function getClaims(runId: string) {
  const rows = await db
    .select({
      claimId: claims.id,
      claim: claims.text,
      statementId: statements.id,
      answerId: statements.answerId,
      trackedModel: answers.trackedModel,
      promptText: answers.promptText,
      quote: statements.quote,
    })
    .from(claims)
    .innerJoin(statements, eq(statements.claimId, claims.id))
    .innerJoin(answers, eq(answers.id, statements.answerId))
    .where(eq(claims.runId, runId))
    .orderBy(asc(statements.id));
  return [...Map.groupBy(rows, (row) => row.claimId).values()].map((claimStatements) => ({
    id: claimStatements[0].claimId,
    text: claimStatements[0].claim,
    statements: claimStatements,
  }));
}

export type RunClaim = Awaited<ReturnType<typeof getClaims>>[number];
type Answer = Pick<typeof answers.$inferSelect, "trackedModel" | "claimsStatus">;

export function countClaims(runClaims: RunClaim[], runAnswers: Answer[]) {
  const read = runAnswers.filter((answer) => answer.claimsStatus === "done");
  const counted = runClaims.map((claim) => {
    const perModel = trackedModels.map((model) => {
      const byModel = claim.statements.filter((statement) => statement.trackedModel === model.id);
      const stated = new Set(byModel.map((statement) => statement.answerId));
      const checked = read.filter((answer) => answer.trackedModel === model.id);
      return { model, stated: stated.size, checked: checked.length };
    });
    const stated = perModel.reduce((sum, { stated }) => sum + stated, 0);
    return { ...claim, perModel, stated };
  });
  return counted.toSorted((a, b) => b.stated - a.stated);
}

export type CountedClaim = ReturnType<typeof countClaims>[number];
