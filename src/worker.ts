import type { JobWithMetadata } from "pg-boss";
import { z } from "zod";
import { newBoss } from "./queue.ts";
import { MODES, modelFor } from "./runs/models.ts";
import {
  ANSWER_QUEUE,
  type AnswerJob,
  FAILED_ANSWER_QUEUE,
  processAnswerJob,
  processFailedAnswerJob,
} from "./runs/runs.ts";

const mode = z.enum(MODES).default("fake").parse(process.env.MODELS);

const boss = newBoss({ migrate: false });
boss.on("error", console.error);
await boss.start();

// Up to four model calls at a time: each one mostly waits on the provider.
await boss.work<AnswerJob>(ANSWER_QUEUE, { localConcurrency: 4 }, ([job]) =>
  processAnswerJob(job, (id) => modelFor(id, mode)),
);
await boss.work(
  FAILED_ANSWER_QUEUE,
  { includeMetadata: true },
  ([job]: JobWithMetadata<AnswerJob>[]) => processFailedAnswerJob(job),
);
console.log(`Worker is answering prompts with ${mode} models`);

// Docker sends SIGTERM on stop and deploy: let running jobs finish, then exit.
process.on("SIGTERM", async () => {
  await boss.stop();
  process.exit(0);
});
