import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  EXTRACT_QUEUE,
  FAILED_EXTRACT_QUEUE,
  FAILED_GROUP_QUEUE,
  GROUP_QUEUE,
} from "#claims/claims.ts";
import { FAILED_PICK_QUEUE, FAILED_READ_QUEUE, PICK_QUEUE, READ_QUEUE } from "#sources/sources.ts";
import { newBoss, retriedQueue } from "#queue.ts";
import { ANSWER_QUEUE, FAILED_ANSWER_QUEUE } from "#runs/runs.ts";
import { CHECK_QUEUE, FAILED_CHECK_QUEUE } from "#verdicts/check.ts";
import { db } from "./client.ts";

await migrate(db, { migrationsFolder: "drizzle" });

const boss = await newBoss().start();
for (const [queue, deadLetter] of [
  [ANSWER_QUEUE, FAILED_ANSWER_QUEUE],
  [EXTRACT_QUEUE, FAILED_EXTRACT_QUEUE],
  [GROUP_QUEUE, FAILED_GROUP_QUEUE],
  [PICK_QUEUE, FAILED_PICK_QUEUE],
  [READ_QUEUE, FAILED_READ_QUEUE],
  [CHECK_QUEUE, FAILED_CHECK_QUEUE],
]) {
  // A queue names its dead letter queue, so that one must exist first.
  await boss.createQueue(deadLetter);
  await boss.createQueue(queue, retriedQueue(deadLetter));
  await boss.updateQueue(queue, retriedQueue(deadLetter));
}
await boss.stop();

await db.$client.end();
