import { sql } from "drizzle-orm";
import { boolean, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { answers, runs } from "../runs/schema.ts";

export const claims = pgTable("claims", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  runId: uuid()
    .notNull()
    .references(() => runs.id),
  text: text().notNull(),
});

export const claimMentions = pgTable("claim_mentions", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  answerId: uuid()
    .notNull()
    .references(() => answers.id),
  claimId: uuid().references(() => claims.id),
  text: text().notNull(),
  quote: text().notNull(),
  unsure: boolean().notNull(),
});
