import {
  type ConstructorOptions,
  type Job,
  type JobWithMetadata,
  PgBoss,
  type Queue,
} from "pg-boss";
import { z } from "zod";

export function newBoss(options: ConstructorOptions = {}) {
  return new PgBoss({ connectionString: process.env.DATABASE_URL, ...options });
}

let sender: Promise<PgBoss> | undefined;

export function getSender() {
  sender ??= newBoss({ supervise: false, schedule: false, migrate: false }).start();
  return sender;
}

export function retriedQueue(deadLetter: string) {
  return {
    retryLimit: 2,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 120,
    deadLetter,
  } satisfies Omit<Queue, "name">;
}

export function isPermanent(error: unknown): error is Error {
  return error instanceof Error && "isRetryable" in error && !error.isRetryable;
}

export type QueuedJob<Data> = Pick<Job<Data>, "data" | "signal">;

export type DeadJob<Data> = Pick<JobWithMetadata<Data>, "data" | "sourceOutput">;

const failure = z.object({ message: z.string() });

export function lastError(job: DeadJob<unknown>) {
  return failure.safeParse(job.sourceOutput).data?.message;
}
