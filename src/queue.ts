import { type ConstructorOptions, type JobWithMetadata, PgBoss, type Queue } from "pg-boss";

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

export function lastError(job: Pick<JobWithMetadata, "sourceOutput">) {
  return (job.sourceOutput as { message?: string } | null)?.message;
}
