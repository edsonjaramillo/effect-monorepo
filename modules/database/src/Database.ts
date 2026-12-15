import { PgClient } from "@effect/sql-pg";
import { makeWithDefaults } from "drizzle-orm/effect-postgres";
import { Config, Context, Layer } from "effect";
import type { Effect } from "effect";

import { relations } from "./db/relations/index.ts";

const makeDatabase = makeWithDefaults({ relations });

/**
 * Drizzle database bound to an Effect `PgClient`. Every query is an `Effect`
 * that fails with `EffectDrizzleQueryError`.
 */
export class Database extends Context.Service<Database, Effect.Success<typeof makeDatabase>>()(
  "@repo/database/Database",
) {}

/** Requires a `PgClient`, so tests / apps can provide their own. */
export const DatabaseLiveNoDeps = Layer.effect(Database, makeDatabase);

/** Pg client configured from the `DATABASE_URL` environment variable. */
export const PgClientLive = PgClient.layerConfig({
  url: Config.Redacted("DATABASE_URL"),
});

export const DatabaseLive = DatabaseLiveNoDeps.pipe(Layer.provide(PgClientLive));
