import { Effect, Layer, Option } from "effect";
import { Password } from "effect/crypto";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "../../api/Api.ts";
import { CurrentSession, CurrentUser } from "../../api/Authentication.ts";
import { InvalidCredentials } from "../../api/Errors.ts";
import { AuthenticationLive } from "../Authentication.ts";
import { PasswordLive } from "../Crypto.ts";
import { Sessions, SessionsLive } from "../Sessions.ts";
import { Users, UsersLive } from "../Users.ts";

export const UsersHandlersNoDeps = HttpApiBuilder.group(
  Api,
  "users",
  Effect.fn(function* (handlers) {
    const users = yield* Users;
    const passwords = yield* Password.Password;
    const sessions = yield* Sessions;

    return handlers.handleAll({
      // `CurrentUser` is provided by the Authentication middleware. Using it in
      // a group without that middleware would not type-check.
      me: () => CurrentUser,

      updateMe: Effect.fn("Users.updateMe")(function* ({ payload }) {
        const current = yield* CurrentUser;

        // Changing login credentials requires re-entering the current password,
        // so a hijacked session alone cannot take over the account.
        const changesCredentials = payload.email !== undefined || payload.password !== undefined;
        if (changesCredentials) {
          const credentials = yield* users.findCredentialsByEmail(current.email);
          const valid =
            payload.currentPassword !== undefined &&
            Option.isSome(credentials) &&
            (yield* passwords
              .verify(payload.currentPassword, credentials.value.passwordHash)
              .pipe(Effect.orDie));
          if (!valid) {
            return yield* InvalidCredentials.make();
          }
        }

        const passwordHash =
          payload.password === undefined
            ? undefined
            : yield* passwords.hash(payload.password).pipe(Effect.orDie);
        const updated = yield* users.update(current.id, {
          ...(payload.email !== undefined && { email: payload.email }),
          ...(payload.name !== undefined && { name: payload.name }),
          ...(passwordHash !== undefined && { passwordHash }),
        });

        // Credential changes rotate this session and log out every other device.
        if (changesCredentials) {
          const fresh = yield* sessions.create(current.id);
          yield* sessions.revokeAllForUser(current.id, { except: fresh.id });
          yield* sessions.setCookie(fresh.token, fresh.expiresAt);
        }
        return updated;
      }),

      deleteMe: Effect.fn("Users.deleteMe")(function* () {
        const current = yield* CurrentUser;
        // Sessions are removed by the `ON DELETE CASCADE` foreign key.
        yield* users.remove(current.id);
        yield* sessions.clearCookie;
      }),

      logoutOthers: Effect.fn("Users.logoutOthers")(function* () {
        const current = yield* CurrentUser;
        const session = yield* CurrentSession;
        yield* sessions.revokeAllForUser(current.id, { except: session.id });
      }),
    });
  }),
);

export const UsersHandlers = UsersHandlersNoDeps.pipe(
  Layer.provide([UsersLive, PasswordLive, SessionsLive, AuthenticationLive]),
);
