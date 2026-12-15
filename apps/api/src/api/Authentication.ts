import { Context } from "effect";
import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api";

import type { SessionId, User } from "./Domain.ts";
import { Unauthorized } from "./Errors.ts";

/**
 * The authenticated user. Only available to handlers of groups / endpoints
 * that use the {@link Authentication} middleware — accessing it anywhere else
 * is a type error.
 */
export class CurrentUser extends Context.Service<CurrentUser, User>()(
  "api/api/Authentication/CurrentUser",
) {}

/** The session the current request was authenticated with. */
export class CurrentSession extends Context.Service<
  CurrentSession,
  { readonly id: SessionId; readonly expiresAt: Date }
>()("api/api/Authentication/CurrentSession") {}

/** Opaque session token, sent as an `HttpOnly` cookie. */
export const SessionCookie = HttpApiSecurity.apiKey({ key: "session", in: "cookie" });

/**
 * Cookie session authentication. Looks the session up in the database, loads
 * the user and provides it as {@link CurrentUser} / {@link CurrentSession}.
 */
export class Authentication extends HttpApiMiddleware.Service<
  Authentication,
  {
    provides: CurrentUser | CurrentSession;
    requires: never;
  }
>()("api/api/Authentication", {
  requiredForClient: true,
  security: {
    session: SessionCookie,
  },
  error: Unauthorized,
}) {}
