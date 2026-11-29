import { migrate } from "drizzle-orm/node-postgres/migrator";
import { newBoss } from "../queue.ts";
import { ANSWER_QUEUE, answerQueueOptions, FAILED_ANSWER_QUEUE } from "../runs/runs.ts";
import { db } from "./client.ts";

await migrate(db, { migrationsFolder: "drizzle" });

const boss = await newBoss().start();
// The answer queue names this one as its dead letter queue, so it must exist first.
await boss.createQueue(FAILED_ANSWER_QUEUE);
await boss.createQueue(ANSWER_QUEUE, answerQueueOptions);
await boss.stop();

await db.$client.end();
