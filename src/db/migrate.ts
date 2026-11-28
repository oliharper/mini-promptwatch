import { migrate } from "drizzle-orm/node-postgres/migrator";
import { newBoss } from "../queue.ts";
import { ANSWER_QUEUE, answerQueueOptions, FAILED_ANSWER_QUEUE } from "../runs/runs.ts";
import { db } from "./client.ts";

// Runs once before the app and worker start: our tables, then pg-boss's schema and queues.
await migrate(db, { migrationsFolder: "drizzle" });

const boss = await newBoss().start();
// The dead letter queue first: the answer queue refers to it.
await boss.createQueue(FAILED_ANSWER_QUEUE);
await boss.createQueue(ANSWER_QUEUE, answerQueueOptions);
await boss.stop();

await db.$client.end();
