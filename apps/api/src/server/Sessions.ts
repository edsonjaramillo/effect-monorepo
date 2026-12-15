import { and, Database, DatabaseLive, eq, gt, lte, ne, sessions, users } from "@repo/database";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
} from "effect";
import { Digest, SecureRandom } from "effect/crypto";
import { Base64Url } from "effect/encoding";
import { HttpEffect, HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { SessionCookie } from "../api/Authentication.ts";
import { SessionId } from "../api/Domain.ts";
import type { User, UserId } from "../api/Domain.ts";
import { CryptoLive } from "./Crypto.ts";
import { orDieQuery } from "./DbErrors.ts";
import { toUser } from "./Users.ts";

export interface IssuedSession {
  readonly id: SessionId;
  readonly token: Redacted.Redacted<string>;
  readonly expiresAt: Date;
}

export interface ValidSession {
  readonly id: SessionId;
  readonly expiresAt: Date;
  readonly user: User;
  /** `true` when the expiry was extended and the cookie must be re-sent. */
  readonly renewed: boolean;
}

/**
 * Server-side sessions backed by the `sessions` table.
 *
 * Tokens are 256-bit random values. Only their SHA-256 is stored, so the
 * table is useless to an attacker who can read it.
 */
export class Sessions extends Context.Service<
  Sessions,
  {
    create(userId: UserId): Effect.Effect<IssuedSession>;
    /** Looks the token up, sliding its expiry when past half of the TTL. */
    validate(token: Redacted.Redacted<string>): Effect.Effect<Option.Option<ValidSession>>;
    revoke(token: Redacted.Redacted<string>): Effect.Effect<void>;
    revokeAllForUser(
      userId: UserId,
      options?: { readonly except?: SessionId | undefined },
    ): Effect.Effect<void>;
    /** Sets the session cookie on the current response. */
    setCookie(
      token: Redacted.Redacted<string>,
      expiresAt: Date,
    ): Effect.Effect<void, never, HttpServerRequest.HttpServerRequest>;
    /** Expires the session cookie on the current response. */
    clearCookie: Effect.Effect<void, never, HttpServerRequest.HttpServerRequest>;
  }
>()("api/server/Sessions") {}

// 32 random bytes → 43 base64url chars. Anything else can't be ours.
const TOKEN_BYTES = 32;
const TOKEN_LENGTH = 43;

const encoder = new TextEncoder();

const isWellFormed = (token: Redacted.Redacted<string>) =>
  Redacted.value(token).length === TOKEN_LENGTH;

export const SessionsLiveNoDeps = Layer.effect(
  Sessions,
  Effect.gen(function* () {
    const db = yield* Database;
    const random = yield* SecureRandom.SecureRandom;
    const digest = yield* Digest.Digest;

    const ttl = yield* Config.Duration("SESSION_TTL").pipe(Config.withDefault(Duration.days(30)));
    const secure = yield* Config.Boolean("SESSION_COOKIE_SECURE").pipe(Config.withDefault(true));
    const ttlMillis = Duration.toMillis(ttl);

    const cookieOptions = { path: "/", sameSite: "lax", httpOnly: true, secure } as const;

    const hash = (token: Redacted.Redacted<string>) =>
      digest
        .digestHex(Digest.sha256, encoder.encode(Redacted.value(token)))
        .pipe(Effect.map((hex) => SessionId.make(hex)));

    const expiryFrom = (now: number) => new Date(now + ttlMillis);

    const create = Effect.fn("Sessions.create")(function* (userId: UserId) {
      const bytes = yield* random.randomBytes(TOKEN_BYTES);
      const token = Redacted.make(Base64Url.encode(bytes));
      const id = yield* hash(token);
      const now = yield* Clock.currentTimeMillis;
      const expiresAt = expiryFrom(now);
      yield* db.insert(sessions).values({ id, userId, expiresAt }).pipe(orDieQuery);
      return { id, token, expiresAt } satisfies IssuedSession;
    });

    const validate = Effect.fn("Sessions.validate")(function* (token: Redacted.Redacted<string>) {
      if (!isWellFormed(token)) {
        return Option.none<ValidSession>();
      }
      const id = yield* hash(token);
      const now = yield* Clock.currentTimeMillis;

      const [row] = yield* db
        .select({ session: sessions, user: users })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date(now))))
        .pipe(orDieQuery);
      if (row === undefined) {
        return Option.none<ValidSession>();
      }
      const user = yield* toUser(row.user);

      // Sliding expiration: only write when past half the TTL, so active users
      // stay logged in without a DB write on every request.
      if (row.session.expiresAt.getTime() - now < ttlMillis / 2) {
        const expiresAt = expiryFrom(now);
        yield* db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id)).pipe(orDieQuery);
        return Option.some<ValidSession>({ id, expiresAt, user, renewed: true });
      }
      return Option.some<ValidSession>({
        id,
        expiresAt: row.session.expiresAt,
        user,
        renewed: false,
      });
    });

    const revoke = Effect.fn("Sessions.revoke")(function* (token: Redacted.Redacted<string>) {
      if (!isWellFormed(token)) {
        return;
      }
      const id = yield* hash(token);
      yield* db.delete(sessions).where(eq(sessions.id, id)).pipe(orDieQuery);
    });

    const revokeAllForUser = Effect.fn("Sessions.revokeAllForUser")(function* (
      userId: UserId,
      options?: { readonly except?: SessionId | undefined },
    ) {
      yield* db
        .delete(sessions)
        .where(
          options?.except === undefined
            ? eq(sessions.userId, userId)
            : and(eq(sessions.userId, userId), ne(sessions.id, options.except)),
        )
        .pipe(orDieQuery);
    });

    const setCookie = (token: Redacted.Redacted<string>, expiresAt: Date) =>
      HttpApiBuilder.securitySetCookie(SessionCookie, token, {
        ...cookieOptions,
        expires: expiresAt,
      });

    const clearCookie = HttpEffect.appendPreResponseHandler((_request, response) =>
      HttpServerResponse.expireCookie(response, SessionCookie.key, cookieOptions).pipe(
        Effect.orDie,
      ),
    );

    // Periodically purge expired sessions (validation already ignores them).
    const deleteExpired = Clock.currentTimeMillis.pipe(
      Effect.flatMap((now) =>
        db
          .delete(sessions)
          .where(lte(sessions.expiresAt, new Date(now)))
          .pipe(orDieQuery),
      ),
      Effect.withSpan("Sessions.deleteExpired"),
    );
    yield* deleteExpired.pipe(
      // `ignoreCause`: query errors are defects, and must not kill the loop.
      Effect.ignoreCause({ log: "Warn" }),
      Effect.repeat(Schedule.spaced(Duration.hours(1))),
      Effect.forkScoped,
    );

    return Sessions.of({ create, validate, revoke, revokeAllForUser, setCookie, clearCookie });
  }),
);

export const SessionsLive = SessionsLiveNoDeps.pipe(Layer.provide([DatabaseLive, CryptoLive]));
