import type { JobWithMetadata } from "pg-boss";
import { z } from "zod";
import { newBoss } from "./queue.ts";
import { MODES, modelFor } from "./runs/models.ts";
import { ANSWER_QUEUE, type AnswerJob, processAnswerJob } from "./runs/runs.ts";

const mode = z.enum(MODES).default("fake").parse(process.env.MODELS);

const boss = newBoss({ migrate: false });
boss.on("error", console.error);
await boss.start();

// Up to four model calls at a time: each one mostly waits on the provider.
await boss.work(
  ANSWER_QUEUE,
  { localConcurrency: 4, includeMetadata: true },
  ([job]: JobWithMetadata<AnswerJob>[]) => processAnswerJob(job, (id) => modelFor(id, mode)),
);
console.log(`Worker is answering prompts with ${mode} models`);

// Docker sends SIGTERM on stop and deploy: let running jobs finish, then exit.
process.on("SIGTERM", async () => {
  await boss.stop();
  process.exit(0);
});
