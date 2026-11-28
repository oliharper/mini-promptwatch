import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PING_QUEUE } from "../ping/ping.ts";
import { newBoss } from "../queue.ts";
import { db } from "./client.ts";

// Runs once before the app and worker start: our tables, then pg-boss's schema and queues.
await migrate(db, { migrationsFolder: "drizzle" });

const boss = await newBoss().start();
await boss.createQueue(PING_QUEUE);
await boss.stop();

await db.$client.end();
