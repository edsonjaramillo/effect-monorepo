import { Effect, Layer, Option, Redacted } from "effect";
import { Password } from "effect/crypto";
import { HttpServerRequest } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "../../api/Api.ts";
import { SessionCookie } from "../../api/Authentication.ts";
import { AuthSession } from "../../api/Domain.ts";
import type { User } from "../../api/Domain.ts";
import { InvalidCredentials } from "../../api/Errors.ts";
import { PasswordLive } from "../Crypto.ts";
import { Sessions, SessionsLive } from "../Sessions.ts";
import { Users, UsersLive } from "../Users.ts";

/** The session token from the request cookie, if any. */
const requestSessionToken = HttpServerRequest.HttpServerRequest.pipe(
  Effect.map((request) =>
    Option.fromNullishOr(request.cookies[SessionCookie.key]).pipe(Option.map(Redacted.make)),
  ),
);

export const AuthHandlersNoDeps = HttpApiBuilder.group(
  Api,
  "auth",
  Effect.fn(function* (handlers) {
    const users = yield* Users;
    const sessions = yield* Sessions;
    const passwords = yield* Password.Password;

    // Verified against when the email is unknown, so login takes the same time
    // whether or not the account exists (no user enumeration via timing).
    const dummyHash = yield* passwords.hash("timing-safe-dummy-password").pipe(Effect.orDie);

    /** Revokes any session the client already had, so tokens are never reused. */
    const revokeRequestSession = requestSessionToken.pipe(
      Effect.flatMap(
        Option.match({ onNone: () => Effect.void, onSome: (token) => sessions.revoke(token) }),
      ),
    );

    const startSession = Effect.fn("Auth.startSession")(function* (user: User) {
      yield* revokeRequestSession;
      const { token, expiresAt } = yield* sessions.create(user.id);
      yield* sessions.setCookie(token, expiresAt);
      return AuthSession.make({ expiresAt, user });
    });

    return handlers.handleAll({
      register: Effect.fn("Auth.register")(function* ({ payload }) {
        const passwordHash = yield* passwords.hash(payload.password).pipe(Effect.orDie);
        const user = yield* users.create({
          email: payload.email,
          name: payload.name,
          passwordHash,
        });
        return yield* startSession(user);
      }),

      login: Effect.fn("Auth.login")(function* ({ payload }) {
        const credentials = yield* users.findCredentialsByEmail(payload.email);
        const storedHash = Option.match(credentials, {
          onNone: () => dummyHash,
          onSome: (c) => c.passwordHash,
        });
        const valid = yield* passwords.verify(payload.password, storedHash).pipe(Effect.orDie);
        if (!valid || Option.isNone(credentials)) {
          return yield* InvalidCredentials.make();
        }
        const { user, passwordHash } = credentials.value;

        // Transparently upgrade hashes created with older argon2 parameters.
        if (yield* passwords.needsRehash(passwordHash).pipe(Effect.orElseSucceed(() => false))) {
          yield* passwords.hash(payload.password).pipe(
            Effect.flatMap((newHash) => users.update(user.id, { passwordHash: newHash })),
            Effect.ignoreCause({ log: "Warn" }),
          );
        }

        return yield* startSession(user);
      }),

      logout: Effect.fn("Auth.logout")(function* () {
        yield* revokeRequestSession;
        yield* sessions.clearCookie;
      }),
    });
  }),
);

export const AuthHandlers = AuthHandlersNoDeps.pipe(
  Layer.provide([UsersLive, SessionsLive, PasswordLive]),
);
