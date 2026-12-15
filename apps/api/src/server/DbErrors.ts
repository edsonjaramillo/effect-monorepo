import type { EffectDrizzleQueryError } from "@repo/database";
import { Cause, Effect, Option } from "effect";
import { SqlError } from "effect/sql";

const sqlErrorOf = (error: EffectDrizzleQueryError): Option.Option<SqlError.SqlError> =>
  Cause.isCause(error.cause)
    ? error.cause.pipe(Cause.findErrorOption, Option.filter(SqlError.isSqlError))
    : Option.none();

/** `true` when a drizzle query failed with a Postgres unique violation (23505). */
export const isUniqueViolation = (error: EffectDrizzleQueryError): boolean =>
  sqlErrorOf(error).pipe(Option.exists((e) => e.reason._tag === "UniqueViolation"));

/**
 * Turns a query failure into a defect (500) *without* the drizzle error itself:
 * its message embeds the query params (emails, password hashes), and defects
 * get logged. Only the SQL error reason tag is kept.
 */
export const dieQuery = (error: EffectDrizzleQueryError): Effect.Effect<never> =>
  Effect.die(
    new Error(
      `Database query failed: ${sqlErrorOf(error).pipe(
        Option.match({ onNone: () => "unknown", onSome: (e) => e.reason._tag }),
      )}`,
    ),
  );

/** {@link dieQuery} as a combinator. */
export const orDieQuery = <A, R>(
  self: Effect.Effect<A, EffectDrizzleQueryError, R>,
): Effect.Effect<A, never, R> => Effect.catch(self, dieQuery);
