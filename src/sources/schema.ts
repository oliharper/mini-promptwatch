import { sql } from "drizzle-orm";
import { boolean, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { runs } from "#runs/schema.ts";

export const readStatus = pgEnum("read_status", ["pending", "read", "failed"]);

export const checkStatus = pgEnum("check_status", ["pending", "done", "failed", "skipped"]);

export const sources = pgTable("sources", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  runId: uuid()
    .notNull()
    .references(() => runs.id),
  url: text().notNull(),
  finalUrl: text(),
  picked: boolean().notNull(),
  status: readStatus().notNull().default("pending"),
  error: text(),
  title: text(),
  published: text(),
  text: text(),
  readAt: timestamp({ withTimezone: true }),
  checkStatus: checkStatus().notNull().default("pending"),
  checkError: text(),
});
