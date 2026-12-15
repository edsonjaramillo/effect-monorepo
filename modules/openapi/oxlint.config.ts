import effect, { env, ignorePatterns } from "@repo/config/oxlint/effect";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [effect],
  env,
  ignorePatterns: [...ignorePatterns, "src/schema.ts", "openapi.json"],
});
