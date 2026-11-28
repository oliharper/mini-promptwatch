import { type ConstructorOptions, PgBoss } from "pg-boss";

export function newBoss(options: ConstructorOptions = {}) {
  return new PgBoss({ connectionString: process.env.DATABASE_URL, ...options });
}

let sender: Promise<PgBoss> | undefined;

// The web app only enqueues jobs, so its instance runs no maintenance and expects
// the schema that the migrate step already installed.
export function getSender() {
  sender ??= newBoss({ supervise: false, schedule: false, migrate: false }).start();
  return sender;
}
