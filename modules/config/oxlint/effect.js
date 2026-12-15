// @ts-check
import { strict, style } from "@effect/tsgo/oxlint-presets";

import base from "./base.js";

export { env, ignorePatterns } from "./base.js";

/** @satisfies {import("oxlint").OxlintConfig} */
const config = {
  // Later entries win: Effect rules override the base preset. `style` adds
  // style-only rules (e.g. new-schema-class) at `warn`; it goes before `strict`
  // so shared rules stay at `error`. `recommended` is omitted: `strict` has the
  // same rules at equal or higher severity.
  extends: [base, style, strict],
  rules: {
    // Many Effect v4 modules (http-api, crypto, jose, sql-pg, platform-bun) are
    // still marked unstable; using them is intentional.
    "effecttsgo/unstable-api-usage": "off",
  },
};

export default config;
