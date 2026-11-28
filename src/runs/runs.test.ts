import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, test, vi } from "vitest";
import {
  addPrompt,
  createProject,
  deletePrompt,
  listPrompts,
  updatePrompt,
} from "../projects/projects.ts";
import { getSender } from "../queue.ts";
import { fakeModel, type ModelCall } from "./models.ts";
import {
  ANSWER_QUEUE,
  type AnswerJob,
  getRun,
  listRuns,
  processAnswerJob,
  startRun,
} from "./runs.ts";

const GPT = "openai/gpt-6.2-sol";
const GEMINI = "google/gemini-4-hydrogen";

async function projectWithPrompts(...texts: string[]) {
  const projectId = await createProject({ brandName: "Acme", websiteUrl: "https://acme.example" });
  for (const text of texts) await addPrompt(projectId, { text });
  return projectId;
}

async function startedRun(projectId: string) {
  const runId = await startRun(projectId);
  if (!runId) throw new Error("The run did not start");
  return runId;
}

// Takes every queued job, as the worker would, on its first attempt.
async function takeJobs() {
  const boss = await getSender();
  return boss.fetch<AnswerJob>(ANSWER_QUEUE, { batchSize: 100, includeMetadata: true });
}

async function work(modelFor: (id: string) => ModelCall) {
  for (const job of await takeJobs()) await processAnswerJob(job, modelFor);
}

const answeredWith = (answer: Parameters<typeof fakeModel>[0]) => (): ModelCall => ({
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
    pending?.answers.map(({ promptText, model, status }) => ({ promptText, model, status })),
  ).toEqual([
    { promptText: "Best CRM?", model: GPT, status: "pending" },
    { promptText: "Best CRM?", model: GEMINI, status: "pending" },
    { promptText: "Acme pricing?", model: GPT, status: "pending" },
    { promptText: "Acme pricing?", model: GEMINI, status: "pending" },
  ]);

  const jobs = await takeJobs();
  expect(jobs.map((job) => job.data.answerId).toSorted()).toEqual(
    pending?.answers.map((answer) => answer.id).toSorted(),
  );
  const modelFor = answeredWith({ text: "Acme is great.", sources: ["https://acme.example/"] });
  for (const job of jobs) await processAnswerJob(job, modelFor);

  const done = await getRun(projectId, runId);
  for (const answer of done?.answers ?? []) {
    expect(answer).toMatchObject({
      status: "done",
      modelId: "fake",
      text: "Acme is great.",
      citations: [{ url: "https://acme.example/" }],
    });
  }
  expect(await listRuns(projectId)).toMatchObject([{ id: runId, done: 4, failed: 0, pending: 0 }]);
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
  // Stands in for Google's redirect service: one link answers, the other cannot be reached.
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

  // A bad key or a spent budget: a retry would fail the same way.
  const rejected = failingWith(apiError(401));
  const answered = answeredWith({ text: "Acme is great." });
  await work((id) => (id === GPT ? rejected() : answered()));

  const run = await getRun(projectId, runId);
  expect(run?.answers).toMatchObject([
    { model: GPT, status: "failed", error: expect.stringContaining("HTTP 401") },
    { model: GEMINI, status: "done", text: "Acme is great." },
  ]);
});

test("a passing failure is retried, and fails the answer only on the last attempt", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const runId = await startedRun(projectId);
  const overloaded = failingWith(apiError(503));

  for (const job of await takeJobs()) {
    // Throwing hands the job back to the queue for a retry.
    await expect(processAnswerJob(job, overloaded)).rejects.toThrow("HTTP 503");
    await processAnswerJob({ ...job, retryCount: job.retryLimit }, overloaded);
  }

  const run = await getRun(projectId, runId);
  expect(run?.answers.map((answer) => answer.status)).toEqual(["failed", "failed"]);
});

test("a click while a run is in progress opens that run; a later click starts a new one", async () => {
  const projectId = await projectWithPrompts("Best CRM?");
  const first = await startedRun(projectId);
  expect(await startRun(projectId)).toBe(first);

  await work(answeredWith({ text: "Acme is great." }));
  const second = await startedRun(projectId);

  expect(second).not.toBe(first);
  expect(await listRuns(projectId)).toMatchObject([
    { id: second, pending: 2 },
    { id: first, done: 2 },
  ]);
  await work(answeredWith({ text: "Acme is great." }));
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
