import { sql } from "drizzle-orm";
import { numeric, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { runs } from "#runs/schema.ts";

export const modelCallStep = pgEnum("model_call_step", [
  "answer",
  "extraction",
  "grouping",
  "picking",
  "check",
]);

export const modelCalls = pgTable("model_calls", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  runId: uuid()
    .notNull()
    .references(() => runs.id),
  step: modelCallStep().notNull(),
  model: text().notNull(),
  usd: numeric({ precision: 12, scale: 8, mode: "number" }).notNull(),
});
