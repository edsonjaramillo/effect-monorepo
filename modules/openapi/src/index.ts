import createClient from "openapi-fetch";
import type { ClientOptions } from "openapi-fetch";

import type { components, operations, paths } from "./schema.ts";

export type { components, operations, paths };

/** Shorthand for a schema from `components.schemas`, e.g. `Schemas["Task"]`. */
export type Schemas = components["schemas"];

/**
 * Typed fetch client for `apps/api`. Auth is a `session` cookie, so
 * `credentials: "include"` is set by default (needed for cross-origin browsers).
 */
export const createApiClient = (options: ClientOptions = {}) =>
  createClient<paths>({ credentials: "include", ...options });

export type ApiClient = ReturnType<typeof createApiClient>;
