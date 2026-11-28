import { inject } from "vitest";

// Set before any test imports the database client, which reads it once.
process.env.DATABASE_URL = inject("databaseUrl");
