import { APICallError, generateText } from "ai";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { fromDrizzle, type JobWithMetadata, type Queue } from "pg-boss";
import { db } from "../db/client.ts";
import { projects, prompts } from "../projects/schema.ts";
import { getSender } from "../queue.ts";
import { type ModelCall, trackedModels } from "./models.ts";
import { answers, type Citation, runs } from "./schema.ts";

export const ANSWER_QUEUE = "answer";

// A job answers one prompt with one model, so a model that fails never holds up the others.
// The queue retries an attempt twice, 30 s and then about 60 s later. A call with web search
// takes up to a minute; one still running after two minutes is stopped through job.signal.
export const answerQueueOptions = {
  retryLimit: 2,
  retryDelay: 30,
  retryBackoff: true,
  expireInSeconds: 120,
} satisfies Omit<Queue, "name">;

export type AnswerJob = { answerId: string };

// Writes the run, one pending answer per prompt and model, and their jobs in one
// transaction: all of them exist or none do. While a run is still in progress, a click
// returns that run instead of paying for the same answers twice.
export async function startRun(projectId: string) {
  const boss = await getSender();
  return db.transaction(async (tx) => {
    // Locks the project, so two clicks at the same moment cannot both start a run.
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
            model: model.id,
          })),
        ),
      )
      .returning({ id: answers.id });
    const jobs = created.map(({ id }) => ({ data: { answerId: id } satisfies AnswerJob }));
    await boss.insert(ANSWER_QUEUE, jobs, { db: fromDrizzle(tx, sql) });
    return run.id;
  });
}

type AnswerAttempt = Pick<
  JobWithMetadata<AnswerJob>,
  "data" | "retryCount" | "retryLimit" | "signal"
>;

// A failed attempt goes back to the queue for a retry. An error that a retry cannot fix
// (a bad key, a spent budget, a rejected request) or a failed last attempt marks the
// answer failed instead.
export async function processAnswerJob(job: AnswerAttempt, modelFor: (id: string) => ModelCall) {
  try {
    await answerPrompt(job.data.answerId, modelFor, job.signal);
  } catch (error) {
    const permanent = APICallError.isInstance(error) && !error.isRetryable;
    if (!permanent && job.retryCount < job.retryLimit) throw error;
    console.error(error);
    await db
      .update(answers)
      .set({ status: "failed", error: String(error) })
      .where(eq(answers.id, job.data.answerId));
  }
}

// A retry of an answer that is already saved does nothing.
async function answerPrompt(
  answerId: string,
  modelFor: (id: string) => ModelCall,
  abortSignal: AbortSignal,
) {
  const [answer] = await db.select().from(answers).where(eq(answers.id, answerId));
  if (answer.status !== "pending") return;

  const { model, tools, citedIn } = modelFor(answer.model);
  // The queue owns retries; the SDK's own retries would multiply the paid calls.
  const result = await generateText({
    model,
    tools,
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

  await db
    .update(answers)
    .set({
      status: "done",
      modelId: result.response.modelId,
      text: result.text,
      citations: await resolveAndDedupe(pages),
      answeredAt: new Date(),
    })
    .where(eq(answers.id, answerId));
}

async function resolveAndDedupe(pages: Citation[]) {
  const citations = await Promise.all(
    pages.map(async ({ url, title }) => ({ url: await resolveRedirect(url), title })),
  );
  // An answer often cites the same page more than once.
  return [...new Map(citations.map((citation) => [citation.url, citation])).values()];
}

const GOOGLE_REDIRECT = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";

// Gemini cites pages through Google redirect links that stop working after a while. Following
// the redirect right after the answer gives the page's real address. If that fails, the
// redirect link is kept: the answer is already paid for, and a retry would pay again.
async function resolveRedirect(url: string) {
  if (!url.startsWith(GOOGLE_REDIRECT)) return url;
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
  return response?.headers.get("location") ?? url;
}

const countStatus = (status: "pending" | "done" | "failed") =>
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
