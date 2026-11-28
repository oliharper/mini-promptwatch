import { PostgreSqlContainer } from "@testcontainers/postgresql";

// One fresh Postgres per test run, migrated by the same script that docker compose runs.
// The test workers start after this and inherit DATABASE_URL.
export default async function setup() {
  const container = await new PostgreSqlContainer("postgres:19-alpine").start();
  process.env.DATABASE_URL = container.getConnectionUri();
  await import("../src/db/migrate.ts");
  return () => container.stop();
}
