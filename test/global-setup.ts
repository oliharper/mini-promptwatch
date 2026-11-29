import { PostgreSqlContainer } from "@testcontainers/postgresql";

export default async function setup() {
  const container = await new PostgreSqlContainer("postgres:19-alpine").start();
  process.env.DATABASE_URL = container.getConnectionUri();
  await import("../src/db/migrate.ts");
  return () => container.stop();
}
