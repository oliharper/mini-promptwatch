import type { JobWithMetadata } from "pg-boss";
import { z } from "zod";
import {
  EXTRACT_QUEUE,
  type ExtractJob,
  FAILED_EXTRACT_QUEUE,
  FAILED_GROUP_QUEUE,
  GROUP_QUEUE,
  type GroupJob,
  processExtractJob,
  processFailedExtractJob,
  processFailedGroupJob,
  processGroupJob,
} from "#claims/claims.ts";
import { claimSteps } from "#claims/models.ts";
import { sourceSteps } from "#sources/models.ts";
import {
  FAILED_PICK_QUEUE,
  FAILED_READ_QUEUE,
  PICK_QUEUE,
  type PickJob,
  processFailedPickJob,
  processFailedReadJob,
  processPickJob,
  processReadJob,
  READ_QUEUE,
  type ReadJob,
} from "#sources/sources.ts";
import { newBoss } from "./queue.ts";
import { MODES } from "./models.ts";
import { modelFor } from "#runs/models.ts";
import {
  ANSWER_QUEUE,
  type AnswerJob,
  FAILED_ANSWER_QUEUE,
  processAnswerJob,
  processFailedAnswerJob,
} from "#runs/runs.ts";
import { judgeFor } from "#verdicts/models.ts";
import {
  CHECK_QUEUE,
  type CheckJob,
  FAILED_CHECK_QUEUE,
  processCheckJob,
  processFailedCheckJob,
} from "#verdicts/verdicts.ts";

const mode = z.enum(MODES).default("fake").parse(process.env.MODELS);
const { extract, group } = claimSteps(mode);
const { find, pick, read } = sourceSteps(mode);
const judge = judgeFor(mode);

const polling = { pollingIntervalSeconds: 0.5 };

const boss = newBoss({ migrate: false });
boss.on("error", console.error);
await boss.start();

await boss.work<AnswerJob>(ANSWER_QUEUE, { ...polling, localConcurrency: 4 }, ([job]) =>
  processAnswerJob(job, (id) => modelFor(id, mode)),
);
await boss.work(
  FAILED_ANSWER_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<AnswerJob>[]) => processFailedAnswerJob(job),
);
await boss.work<ExtractJob>(EXTRACT_QUEUE, { ...polling, localConcurrency: 4 }, ([job]) =>
  processExtractJob(job, extract),
);
await boss.work(
  FAILED_EXTRACT_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<ExtractJob>[]) => processFailedExtractJob(job),
);
await boss.work<GroupJob>(GROUP_QUEUE, polling, ([job]) => processGroupJob(job, group));
await boss.work(
  FAILED_GROUP_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<GroupJob>[]) => processFailedGroupJob(job),
);
await boss.work<PickJob>(PICK_QUEUE, polling, ([job]) => processPickJob(job, { find, pick }));
await boss.work(
  FAILED_PICK_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<PickJob>[]) => processFailedPickJob(job),
);
await boss.work<ReadJob>(READ_QUEUE, { ...polling, localConcurrency: 8 }, ([job]) =>
  processReadJob(job, read),
);
await boss.work(
  FAILED_READ_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<ReadJob>[]) => processFailedReadJob(job),
);
await boss.work<CheckJob>(CHECK_QUEUE, { ...polling, localConcurrency: 8 }, ([job]) =>
  processCheckJob(job, judge),
);
await boss.work(
  FAILED_CHECK_QUEUE,
  { ...polling, includeMetadata: true },
  ([job]: JobWithMetadata<CheckJob>[]) => processFailedCheckJob(job),
);
console.log(`Worker is answering prompts with ${mode} models`);

process.on("SIGTERM", async () => {
  await boss.stop();
  process.exit(0);
});
