import { Effect, Layer, Option } from "effect";

import { Authentication, CurrentSession, CurrentUser } from "../api/Authentication.ts";
import { Unauthorized } from "../api/Errors.ts";
import { Sessions, SessionsLive } from "./Sessions.ts";

/**
 * Validates the session cookie against the `sessions` table and provides the
 * user / session to every downstream handler. Renewed sessions get a fresh
 * cookie expiry.
 */
export const AuthenticationLiveNoDeps = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const sessions = yield* Sessions;

    return Authentication.of({
      session: Effect.fn("Authentication.session")(function* (httpEffect, { credential }) {
        const session = yield* sessions.validate(credential);
        // The cookie is deliberately not cleared here: a stale in-flight request
        // could otherwise delete a fresh cookie set by a concurrent login.
        if (Option.isNone(session)) {
          return yield* Unauthorized.make({ message: "Invalid or expired session" });
        }
        const { id, expiresAt, user, renewed } = session.value;
        if (renewed) {
          yield* sessions.setCookie(credential, expiresAt);
        }
        return yield* httpEffect.pipe(
          Effect.provideService(CurrentUser, user),
          Effect.provideService(CurrentSession, { id, expiresAt }),
        );
      }),
    });
  }),
);

export const AuthenticationLive = AuthenticationLiveNoDeps.pipe(Layer.provide(SessionsLive));
