import { defineConfig } from "drizzle-kit";
import { Config, Effect, Redacted } from "effect";

const DatabaseUrl = Config.Redacted("DATABASE_URL");

const databaseUrl = Effect.runSync(DatabaseUrl);

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema/index.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: Redacted.value(databaseUrl),
  },
});
