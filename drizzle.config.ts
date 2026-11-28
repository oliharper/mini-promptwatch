import { defineConfig } from "drizzle-kit";

// Each feature folder owns its tables in its own schema.ts.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/*/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
});
