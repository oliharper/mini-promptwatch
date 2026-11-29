import { type ConstructorOptions, PgBoss } from "pg-boss";

export function newBoss(options: ConstructorOptions = {}) {
  return new PgBoss({ connectionString: process.env.DATABASE_URL, ...options });
}

let sender: Promise<PgBoss> | undefined;

export function getSender() {
  sender ??= newBoss({ supervise: false, schedule: false, migrate: false }).start();
  return sender;
}
