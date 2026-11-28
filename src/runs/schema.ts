import { sql } from "drizzle-orm";
import { jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { projects, prompts } from "../projects/schema.ts";

// One click on "Run prompts": every prompt of the project, asked to every tracked model.
// Its status is not stored; it follows from the statuses of its answers.
export const runs = pgTable("runs", {
  id: uuid().primaryKey().defaultRandom(),
  projectId: uuid()
    .notNull()
    .references(() => projects.id),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const answerStatus = pgEnum("answer_status", ["pending", "done", "failed"]);

export type Citation = { url: string; title?: string };

// One prompt asked to one model. It keeps the prompt text it sent, so a prompt that is
// edited or deleted later leaves its stored answers as they were.
export const answers = pgTable("answers", {
  // uuidv7 grows with time, so ordering by id lists answers in the order they were created.
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  runId: uuid()
    .notNull()
    .references(() => runs.id),
  promptId: uuid().references(() => prompts.id, { onDelete: "set null" }),
  promptText: text().notNull(),
  // The tracked model this answer is for, such as "openai/gpt-6.2-sol".
  model: text().notNull(),
  // The model that actually answered: a stand-in during development, see models.ts.
  modelId: text(),
  status: answerStatus().notNull().default("pending"),
  text: text(),
  citations: jsonb().$type<Citation[]>(),
  error: text(),
  answeredAt: timestamp({ withTimezone: true }),
});
