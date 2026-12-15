import base, { env, ignorePatterns } from "@repo/config/oxlint/base";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [base],
  env,
  ignorePatterns: [...ignorePatterns, "src/schema.ts", "openapi.json"],
});
