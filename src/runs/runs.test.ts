import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, test, vi } from "vitest";
import {
  addPrompt,
  createProject,
  deletePrompt,
  listPrompts,
  updatePrompt,
} from "#projects/projects.ts";
import { EXTRACT_QUEUE, GROUP_QUEUE } from "#claims/claims.ts";
import { getCosts } from "#costs/costs.ts";
import { getSender } from "#queue.ts";
import { type FakeAnswer, fakeModel } from "#models.ts";
import type { ModelCall } from "./models.ts";
import {
  ANSWER_QUEUE,
  type AnswerJob,
  FAILED_ANSWER_QUEUE,
  getRun,
  listRuns,
  processAnswerJob,
  processFailedAnswerJob,
  startRun,
} from "./runs.ts";

const GPT = "openai/gpt-6.2-sol";
const GEMINI = "google/gemini-4-hydrogen";

async function projectWithPrompts(...texts: string[]) {
  const projectId = await createProject({
    brandName: "Acme",
    websiteUrl: "https://acme.example",
    otherNames: [],
    competitors: [],
  });
  for (const text of texts) await addPrompt(projectId, { text });
  return projectId;
}

async function startedRun(projectId: string) {
  const runId = await startRun(projectId);
  if (!runId) throw new Error("The run did not start");
  return runId;
}

async function takeJobs() {
  const boss = await getSender();
  return boss.fetch<AnswerJob>(ANSWER_QUEUE, { batchSize: 100, ignoreStartAfter: true });
}

async function work(modelFor: (id: string) => ModelCall) {
  for (const job of await takeJobs()) await processAnswerJob(job, modelFor);
}

const answeredWith = (answer: FakeAnswer) => (): ModelCall => ({
  model: fakeModel(answer),
  citedIn: "sources",
});

const failingWith = (error: Error) => (): ModelCall => ({
  model: new MockLanguageModelV4({
    doGenerate: async () => {
      throw error;
    },
  }),
  citedIn: "sources",
});

const apiError = (statusCode: number) =>
  new APICallError({
    message: `HTTP ${statusCode}`,
    url: "https://api.example",
    requestBodyValues: {},
    statusCode,
  });

test("a run asks every prompt to every tracked model and stores the answers", async () => {
  const projectId = await projectWithPrompts("Best CRM?", "Acme pricing?");
  const runId = await startedRun(projectId);

  const pending = await getRun(projectId, runId);
  expect(
    pending?.answers.map(({ promptText, trackedModel, status }) => ({
      promptText,
      trackedModel,
      status,
    })),
  ).toEqual([
    { promptText: "Best CRM?", trackedModel: GPT, status: "pending" },
    { promptText: "Best CRM?", trackedModel: GEMINI, status: "pending" },
    { promptText: "Acme pricing?", trackedModel: GPT, status: "pending" },
    { promptText: "Acme pricing?", trackedModel: GEMINI, status: "pending" },
  ]);

  await work(answeredWith({ text: "Acme is great.", sources: ["https://acme.example/"] }));

  const done = await getRun(projectId, runId);
  for (const answer of done?.answers ?? []) {
    expect(answer).toMatchObject({
      status: "done",
      answeredBy: "fake",
      text: "Acme is great.",
      citations: [{ url: "https://acme.example/" }],
    });
  }
  expect(await listRuns(projectId)).toMatchObject([{ id: runId, done: 4, failed: 0, pending: 0 }]);
  expect(await getCosts(runId)).toEqual([{ step: "answer", model: "fake", calls: 4, usd: 0 }]);
  const boss = await getSender();
  for (const { id } of done?.answers ?? []) {
    expect(await boss.findJobs(EXTRACT_QUEUE, { data: { answerId: id } })).toHaveLength(1);
  }
});

test("for models that cite in the text, only the cited pages are kept, each once", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const runId = await startedRun(projectId);

  await work(() => ({
    model: fakeModel({
      text: "Acme is great.",
      sources: ["https://acme.example/", "https://other.example/"],
      citations: ["https://acme.example/", "https://acme.example/"],
    }),
    citedIn: "text",
  }));

  const run = await getRun(projectId, runId);
  expect(run?.answers.map((answer) => answer.citations)).toEqual([
    [{ url: "https://acme.example/" }],
    [{ url: "https://acme.example/" }],
  ]);
});

test("Gemini redirect links are stored as the pages they lead to, or kept when that fails", async () => {
  const redirect = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
    url === `${redirect}works`
      ? new Response(null, { status: 302, headers: { location: "https://acme.example/pricing" } })
      : Promise.reject(new Error("Network down")),
  );
  const projectId = await projectWithPrompts("Acme pricing?");
  const runId = await startedRun(projectId);

  await work(
    answeredWith({ text: "It costs $10.", sources: [`${redirect}works`, `${redirect}broken`] }),
  );

  const run = await getRun(projectId, runId);
  expect(run?.answers[0].citations).toEqual([
    { url: "https://acme.example/pricing" },
    { url: `${redirect}broken` },
  ]);
});

test("a model that fails for good is marked failed at once, and the other model still answers", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const runId = await startedRun(projectId);

  const gatewayRefusal = Object.assign(
    new Error("Free tier users do not have access to this model"),
    {
      isRetryable: false,
    },
  );
  const rejected = failingWith(gatewayRefusal);
  const answered = answeredWith({ text: "Acme is great." });
  await work((id) => (id === GPT ? rejected() : answered()));

  const run = await getRun(projectId, runId);
  expect(run?.answers).toMatchObject([
    {
      trackedModel: GPT,
      status: "failed",
      error: "Free tier users do not have access to this model",
    },
    { trackedModel: GEMINI, status: "done", text: "Acme is great." },
  ]);
});

test("a passing failure is retried twice, then fails the answer with the last error", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const runId = await startedRun(projectId);
  const overloaded = failingWith(apiError(503));
  const boss = await getSender();
  const statuses = async () =>
    (await getRun(projectId, runId))?.answers.map((answer) => answer.status);

  for (let attempt = 1; attempt <= 3; attempt++) {
    const jobs = await takeJobs();
    expect(jobs).toHaveLength(2);
    for (const job of jobs) {
      await expect(processAnswerJob(job, overloaded)).rejects.toThrow("HTTP 503");
      await boss.fail(ANSWER_QUEUE, job.id, { message: "HTTP 503" });
    }
    expect(await statuses()).toEqual(["pending", "pending"]);
  }

  const gaveUp = await boss.fetch<AnswerJob>(FAILED_ANSWER_QUEUE, {
    batchSize: 100,
    includeMetadata: true,
  });
  for (const job of gaveUp) await processFailedAnswerJob(job);
  expect((await getRun(projectId, runId))?.answers).toMatchObject([
    { status: "failed", error: "HTTP 503" },
    { status: "failed", error: "HTTP 503" },
  ]);
  expect(await boss.findJobs(GROUP_QUEUE, { data: { runId } })).toHaveLength(1);
});

test("a click while a run is in progress opens that run; a later click starts a new one", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const first = await startedRun(projectId);
  expect(await startRun(projectId)).toBe(first);

  await work(answeredWith({ text: "Acme is great." }));
  const second = await startedRun(projectId);
  await work(answeredWith({ text: "Acme is great." }));

  expect(second).not.toBe(first);
  expect(await listRuns(projectId)).toMatchObject([
    { id: second, done: 2 },
    { id: first, done: 2 },
  ]);
});

test("answers keep the prompt as it was asked after the prompt is edited or deleted", async () => {
  const projectId = await projectWithPrompts("Best CRM?", "Acme pricing?");
  const runId = await startedRun(projectId);
  await work(answeredWith({ text: "Acme is great." }));

  const [edited, deleted] = await listPrompts(projectId);
  await updatePrompt(edited.id, { text: "Best CRM for startups?" });
  await deletePrompt(deleted.id);

  const run = await getRun(projectId, runId);
  expect(run?.answers.map(({ promptId, promptText }) => ({ promptId, promptText }))).toEqual([
    { promptId: edited.id, promptText: "Best CRM?" },
    { promptId: edited.id, promptText: "Best CRM?" },
    { promptId: null, promptText: "Acme pricing?" },
    { promptId: null, promptText: "Acme pricing?" },
  ]);
});
