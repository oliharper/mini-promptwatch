import { pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

// Temporary scaffolding that proves the app -> queue -> worker path. Real runs replace it.
export const pings = pgTable("pings", {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp({ withTimezone: true }),
});
