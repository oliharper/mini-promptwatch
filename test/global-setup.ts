import { PostgreSqlContainer } from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

// One fresh Postgres per test run, migrated by the same script that docker compose runs.
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer("postgres:19-alpine").start();
  process.env.DATABASE_URL = container.getConnectionUri();
  await import("../src/db/migrate.ts");
  project.provide("databaseUrl", container.getConnectionUri());
  return () => container.stop();
}
