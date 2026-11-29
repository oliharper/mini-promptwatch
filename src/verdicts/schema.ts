import { sql } from "drizzle-orm";
import { pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { claims } from "#claims/schema.ts";
import { sources } from "#sources/schema.ts";

export const stance = pgEnum("stance", ["supports", "contradicts", "related"]);

export const evidence = pgTable("evidence", {
  id: uuid()
    .primaryKey()
    .default(sql`uuidv7()`),
  sourceId: uuid()
    .notNull()
    .references(() => sources.id),
  claimId: uuid()
    .notNull()
    .references(() => claims.id),
  quote: text().notNull(),
  stance: stance().notNull(),
});
