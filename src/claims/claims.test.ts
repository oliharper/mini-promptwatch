import { expect, test } from "vitest";
import { db } from "../db/client.ts";
import { createProject } from "../projects/projects.ts";
import { getSender } from "../queue.ts";
import { fakeModel } from "../runs/models.ts";
import { getRun, processFailedAnswerJob } from "../runs/runs.ts";
import { answers, runs } from "../runs/schema.ts";
import { PICK_QUEUE, type PickJob } from "../sources/sources.ts";
import {
  countClaims,
  getClaims,
  GROUP_QUEUE,
  type GroupJob,
  processExtractJob,
  processFailedExtractJob,
  processFailedGroupJob,
  processGroupJob,
} from "./claims.ts";
import { type Extract, extractWith, type FoundClaim, type Group, groupWith } from "./models.ts";

const GPT = "openai/gpt-6.2-sol";
const GEMINI = "google/gemini-4-hydrogen";

type AnswerRow = Pick<typeof answers.$inferInsert, "trackedModel" | "status" | "text">;

type Brand = { brandName: string; otherNames: string[] };

async function runWith(...rows: AnswerRow[]) {
  return runOf({ brandName: "Acme", otherNames: [] }, ...rows);
}

async function runOf(brand: Brand, ...rows: AnswerRow[]) {
  const projectId = await createProject({
    ...brand,
    websiteUrl: "https://acme.example",
    competitors: [],
  });
  const [run] = await db.insert(runs).values({ projectId }).returning({ id: runs.id });
  const created = await db
    .insert(answers)
    .values(rows.map((row) => ({ runId: run.id, promptText: "Acme pricing?", ...row })))
    .returning({ id: answers.id });
  return { projectId, runId: run.id, answerIds: created.map(({ id }) => id) };
}

const answered = (trackedModel: string, text: string): AnswerRow => ({
  trackedModel,
  status: "done",
  text,
});

const signal = new AbortController().signal;

const extractJob = (answerId: string, extract: Extract) =>
  processExtractJob({ data: { answerId }, signal }, extract);

const groupJob = (runId: string, group: Group) =>
  processGroupJob({ data: { runId }, signal }, group);

async function groupingJobs(runId: string) {
  const boss = await getSender();
  return boss.findJobs<GroupJob>(GROUP_QUEUE, { data: { runId } });
}

async function pickingJobs(runId: string) {
  const boss = await getSender();
  return boss.findJobs<PickJob>(PICK_QUEUE, { data: { runId } });
}

const extracting = (claims: FoundClaim[]) =>
  extractWith({ model: fakeModel({ text: JSON.stringify({ claims }) }) });

const grouping = (groups: number[][]) =>
  groupWith({ model: fakeModel({ text: JSON.stringify({ groups }) }) });

const notCalled = async (): Promise<never> => {
  throw new Error("The model was called");
};

test("claims are kept with their quotes, unless the quote is not in the answer or the claim does not name the brand", async () => {
  const text = "Acme costs **$10/month** on the Starter plan and has a “free” trial.";
  const { runId, answerIds } = await runWith(answered(GPT, text));

  await extractJob(
    answerIds[0],
    extracting([
      {
        claim: "Acme's Starter plan costs $10 per month.",
        quote: "Acme costs $10/month",
        unsure: false,
      },
      { claim: "Acme has a free trial.", quote: 'has a "free" trial', unsure: false },
      { claim: "Acme has an API.", quote: "Acme has an API", unsure: false },
      { claim: "The Starter plan includes 5 seats.", quote: "on the Starter plan", unsure: false },
    ]),
  );
  await groupJob(runId, grouping([]));

  const claims = await getClaims(runId);
  expect(claims.map(({ text, mentions }) => [text, mentions.map((m) => m.quote)])).toEqual([
    ["Acme's Starter plan costs $10 per month.", ["Acme costs $10/month"]],
    ["Acme has a free trial.", ['has a "free" trial']],
  ]);
});

test("an answer that does not name the brand is not sent to the model and has no claims, so no pages are read", async () => {
  const { projectId, runId, answerIds } = await runWith(answered(GPT, "Try Rival, it costs $5."));

  await extractJob(answerIds[0], notCalled);
  await groupJob(runId, notCalled);

  expect(await getRun(projectId, runId)).toMatchObject({
    claimsStatus: "done",
    sourcesStatus: "done",
  });
  expect(await getClaims(runId)).toEqual([]);
  expect(await pickingJobs(runId)).toHaveLength(0);
});

test("an answer and a claim that use only another name of the brand count as naming it", async () => {
  const { runId, answerIds } = await runOf(
    { brandName: "Acme Labs", otherNames: ["Acme"] },
    answered(GPT, "Acme costs $10."),
  );

  await extractJob(
    answerIds[0],
    extracting([{ claim: "Acme costs $10.", quote: "Acme costs $10.", unsure: false }]),
  );
  await groupJob(runId, grouping([]));

  expect((await getClaims(runId)).map(({ text }) => text)).toEqual(["Acme costs $10."]);
});

test("grouping is queued once, after the last answer's claims, and a failed answer does not hold it up", async () => {
  const { runId, answerIds } = await runWith(
    answered(GPT, "Acme costs $10."),
    answered(GEMINI, "Acme costs $10."),
    { trackedModel: GPT, status: "pending", text: null },
    answered(GEMINI, "Acme costs $10."),
  );
  const extract = extracting([
    { claim: "Acme costs $10.", quote: "Acme costs $10.", unsure: false },
  ]);

  await extractJob(answerIds[0], extract);
  await processFailedAnswerJob({ data: { answerId: answerIds[2] }, sourceOutput: null });
  expect(await groupingJobs(runId)).toHaveLength(0);
  await Promise.all([extractJob(answerIds[1], extract), extractJob(answerIds[3], extract)]);
  expect(await groupingJobs(runId)).toHaveLength(1);

  await extractJob(answerIds[1], notCalled);
  expect(await groupingJobs(runId)).toHaveLength(1);
});

test("equal claims are grouped and counted once per answer for each model, as unsure only when the answer is never sure of it, and their pages are picked next", async () => {
  const { projectId, runId, answerIds } = await runWith(
    answered(GPT, "Acme costs $10. Acme costs $10 a month."),
    answered(GPT, "Acme costs $10 per month."),
    answered(GEMINI, "Acme has an API."),
  );
  await extractJob(
    answerIds[0],
    extracting([
      { claim: "Acme costs $10 per month.", quote: "Acme costs $10.", unsure: false },
      { claim: "Acme costs $10 a month.", quote: "Acme costs $10 a month.", unsure: true },
    ]),
  );
  await extractJob(
    answerIds[1],
    extracting([
      { claim: "Acme costs $10 monthly.", quote: "Acme costs $10 per month.", unsure: true },
    ]),
  );
  await extractJob(
    answerIds[2],
    extracting([{ claim: "Acme has an API.", quote: "Acme has an API.", unsure: false }]),
  );

  await groupJob(runId, grouping([[0, 1, 2], [2], [7]]));
  expect(await pickingJobs(runId)).toHaveLength(1);

  const run = await getRun(projectId, runId);
  const counted = countClaims(await getClaims(runId), run?.answers ?? []);
  expect(counted.map(({ text, perModel }) => ({ text, perModel }))).toEqual([
    {
      text: "Acme costs $10 per month.",
      perModel: [
        { stated: 2, unsure: 1, checked: 2 },
        { stated: 0, unsure: 0, checked: 1 },
      ],
    },
    {
      text: "Acme has an API.",
      perModel: [
        { stated: 0, unsure: 0, checked: 2 },
        { stated: 1, unsure: 0, checked: 1 },
      ],
    },
  ]);
});

test("a failed extraction is shown on its answer and the other claims are still grouped; a failed grouping is shown on the run", async () => {
  const { projectId, runId, answerIds } = await runWith(
    answered(GPT, "Acme costs $10."),
    answered(GEMINI, "Acme costs $10."),
  );
  const refusal = Object.assign(new Error("Credit balance is too low"), { isRetryable: false });

  await extractJob(answerIds[0], async () => {
    throw refusal;
  });
  await processFailedExtractJob({
    data: { answerId: answerIds[1] },
    sourceOutput: { message: "Timed out" },
  });
  expect(await groupingJobs(runId)).toHaveLength(1);
  await processFailedGroupJob({ data: { runId }, sourceOutput: { message: "Overloaded" } });

  const run = await getRun(projectId, runId);
  expect(run?.answers).toMatchObject([
    { claimsStatus: "failed", claimsError: "Credit balance is too low" },
    { claimsStatus: "failed", claimsError: "Timed out" },
  ]);
  expect(run).toMatchObject({ claimsStatus: "failed", claimsError: "Overloaded" });
});
