// @ts-check
import cloudflare from "@cloudflare/oxlint-config";

/** @satisfies {import("oxlint").OxlintConfig} */
const config = {
  extends: [cloudflare],
  options: {
    typeAware: true,
    typeCheck: true,
  },
};

// Oxlint only reads `env` and `ignorePatterns` from the root config,
// so consumers must spread these into their own `oxlint.config.ts`.
export const env = cloudflare.env;
export const ignorePatterns = cloudflare.ignorePatterns;

export default config;
