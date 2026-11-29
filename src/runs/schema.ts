import { sql } from "drizzle-orm";
import { jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { projects, prompts } from "../projects/schema.ts";

export const claimsStatus = pgEnum("claims_status", ["pending", "done", "failed"]);

export const sourcesStatus = pgEnum("sources_status", ["pending", "done", "failed"]);

export const runs = pgTable("runs", {
  id: uuid().primaryKey().defaultRandom(),
  projectId: uuid()
    .notNull()
    .references(() => projects.id),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  claimsStatus: claimsStatus().notNull().default("pending"),
  claimsError: text(),
  sourcesStatus: sourcesStatus().notNull().default("pending"),
  sourcesError: text(),
});

export const answerStatus = pgEnum("answer_status", ["pending", "done", "failed"]);

export type Citation = { url: string; title?: string };

export const answers = pgTable("answers", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  runId: uuid()
    .notNull()
    .references(() => runs.id),
  promptId: uuid().references(() => prompts.id, { onDelete: "set null" }),
  promptText: text().notNull(),
  trackedModel: text().notNull(),
  answeredBy: text(),
  status: answerStatus().notNull().default("pending"),
  text: text(),
  citations: jsonb().$type<Citation[]>(),
  error: text(),
  answeredAt: timestamp({ withTimezone: true }),
  claimsStatus: claimsStatus().notNull().default("pending"),
  claimsError: text(),
});
