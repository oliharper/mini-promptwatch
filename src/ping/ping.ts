import { count, eq, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { db } from "../db/client.ts";
import { getSender } from "../queue.ts";
import { pings } from "./schema.ts";

export const PING_QUEUE = "ping";

export type PingJob = { pingId: string };

// The ping row and its job are written in one transaction: both exist or neither does.
export async function sendPing() {
  const boss = await getSender();
  await db.transaction(async (tx) => {
    const [ping] = await tx.insert(pings).values({}).returning({ id: pings.id });
    const job: PingJob = { pingId: ping.id };
    await boss.send(PING_QUEUE, job, { db: fromDrizzle(tx, sql) });
  });
}

// Safe to run twice: a retried job just sets the timestamp again.
export async function processPing({ pingId }: PingJob) {
  await db.update(pings).set({ processedAt: new Date() }).where(eq(pings.id, pingId));
}

export async function countPings() {
  const [counts] = await db
    .select({ sent: count(), processed: count(pings.processedAt) })
    .from(pings);
  return counts;
}
