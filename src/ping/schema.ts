import { pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

// Temporary table that proves the app -> queue -> worker path. Replaced by real runs in phase 2.
export const pings = pgTable("pings", {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp({ withTimezone: true }),
});
