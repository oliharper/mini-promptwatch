import { generateText } from "ai";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { queueExtraction, queueGroupingIfLast } from "#claims/claims.ts";
import { recordCost } from "#costs/costs.ts";
import { db } from "#db/client.ts";
import { costOf } from "#models.ts";
import { projects, prompts } from "#projects/schema.ts";
import { type DeadJob, getSender, isPermanent, lastError, type QueuedJob } from "#queue.ts";
import { type ModelCall, trackedModels } from "./models.ts";
import { answers, answerStatus, type Citation, runs } from "./schema.ts";

export const ANSWER_QUEUE = "answer";
export const FAILED_ANSWER_QUEUE = "answer-failed";

export type AnswerJob = { answerId: string };

export async function startRun(projectId: string) {
  const boss = await getSender();
  return db.transaction(async (tx) => {
    await tx.select().from(projects).where(eq(projects.id, projectId)).for("update");
    const [inProgress] = await tx
      .select({ id: runs.id })
      .from(runs)
      .innerJoin(answers, eq(answers.runId, runs.id))
      .where(and(eq(runs.projectId, projectId), eq(answers.status, "pending")))
      .limit(1);
    if (inProgress) return inProgress.id;

    const projectPrompts = await tx
      .select()
      .from(prompts)
      .where(eq(prompts.projectId, projectId))
      .orderBy(asc(prompts.createdAt));
    if (projectPrompts.length === 0) return undefined;

    const [run] = await tx.insert(runs).values({ projectId }).returning({ id: runs.id });
    const created = await tx
      .insert(answers)
      .values(
        projectPrompts.flatMap((prompt) =>
          trackedModels.map((model) => ({
            runId: run.id,
            promptId: prompt.id,
            promptText: prompt.text,
            trackedModel: model.id,
          })),
        ),
      )
      .returning({ id: answers.id });
    const jobs = created.map(({ id }) => ({ data: { answerId: id } satisfies AnswerJob }));
    await boss.insert(ANSWER_QUEUE, jobs, { db: fromDrizzle(tx, sql) });
    return run.id;
  });
}

export async function processAnswerJob(
  job: QueuedJob<AnswerJob>,
  modelFor: (id: string) => ModelCall,
) {
  try {
    await answerPrompt(job.data.answerId, modelFor, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await failAnswer(job.data.answerId, error.message);
  }
}

export async function processFailedAnswerJob(job: DeadJob<AnswerJob>) {
  await failAnswer(job.data.answerId, lastError(job));
}

async function failAnswer(answerId: string, error: string | undefined) {
  await db.transaction(async (tx) => {
    const [failed] = await tx
      .update(answers)
      .set({ status: "failed", error, claimsStatus: "failed" })
      .where(and(eq(answers.id, answerId), eq(answers.status, "pending")))
      .returning({ runId: answers.runId });
    if (failed) await queueGroupingIfLast(tx, failed.runId);
  });
}

async function answerPrompt(
  answerId: string,
  modelFor: (id: string) => ModelCall,
  abortSignal: AbortSignal,
) {
  const [answer] = await db.select().from(answers).where(eq(answers.id, answerId));
  if (answer.status !== "pending") return;

  const { citedIn, ...settings } = modelFor(answer.trackedModel);
  const result = await generateText({
    ...settings,
    prompt: answer.promptText,
    maxRetries: 0,
    abortSignal,
  });
  const cited =
    citedIn === "text"
      ? result.content.flatMap((part) =>
          part.type === "text" ? (part.citations ?? []).map((citation) => citation.source) : [],
        )
      : result.sources;
  const pages = cited.flatMap((source) =>
    source.sourceType === "url" ? [{ url: source.url, title: source.title }] : [],
  );

  const citations = await resolveAndDedupe(pages);

  await db.transaction(async (tx) => {
    await tx
      .update(answers)
      .set({
        status: "done",
        answeredBy: result.response.modelId,
        text: result.text,
        citations,
        answeredAt: new Date(),
      })
      .where(eq(answers.id, answerId));
    await recordCost(tx, answer.runId, "answer", costOf(result));
    await queueExtraction(tx, answerId);
  });
}

async function resolveAndDedupe(pages: Citation[]) {
  const citations = await Promise.all(
    pages.map(async ({ url, title }) => ({ url: await resolveRedirect(url), title })),
  );
  return [...new Map(citations.map((citation) => [citation.url, citation])).values()];
}

const GOOGLE_REDIRECT = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";

async function resolveRedirect(url: string) {
  if (!url.startsWith(GOOGLE_REDIRECT)) return url;
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  }).catch((error: unknown) => console.warn(error));
  return response?.headers.get("location") ?? url;
}

const countStatus = (status: (typeof answerStatus.enumValues)[number]) =>
  count(sql`case when ${answers.status} = ${status} then 1 end`);

export function listRuns(projectId: string) {
  return db
    .select({
      id: runs.id,
      createdAt: runs.createdAt,
      pending: countStatus("pending"),
      done: countStatus("done"),
      failed: countStatus("failed"),
    })
    .from(runs)
    .leftJoin(answers, eq(answers.runId, runs.id))
    .where(eq(runs.projectId, projectId))
    .groupBy(runs.id)
    .orderBy(desc(runs.createdAt));
}

export async function getRun(projectId: string, runId: string) {
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, runId), eq(runs.projectId, projectId)));
  if (!run) return undefined;
  const runAnswers = await db
    .select()
    .from(answers)
    .where(eq(answers.runId, runId))
    .orderBy(asc(answers.id));
  return { ...run, answers: runAnswers };
}

export type Run = NonNullable<Awaited<ReturnType<typeof getRun>>>;
