import { drizzle } from "drizzle-orm/node-postgres";

export const db = drizzle({
  connection: { connectionString: process.env.DATABASE_URL },
  casing: "snake_case",
});

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
