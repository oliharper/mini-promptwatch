import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  EXTRACT_QUEUE,
  FAILED_EXTRACT_QUEUE,
  FAILED_GROUP_QUEUE,
  GROUP_QUEUE,
} from "../claims/claims.ts";
import { newBoss, retriedQueue } from "../queue.ts";
import { ANSWER_QUEUE, FAILED_ANSWER_QUEUE } from "../runs/runs.ts";
import { db } from "./client.ts";

await migrate(db, { migrationsFolder: "drizzle" });

const boss = await newBoss().start();
for (const [queue, deadLetter] of [
  [ANSWER_QUEUE, FAILED_ANSWER_QUEUE],
  [EXTRACT_QUEUE, FAILED_EXTRACT_QUEUE],
  [GROUP_QUEUE, FAILED_GROUP_QUEUE],
]) {
  // A queue names its dead letter queue, so that one must exist first.
  await boss.createQueue(deadLetter);
  await boss.createQueue(queue, retriedQueue(deadLetter));
}
await boss.stop();

await db.$client.end();
