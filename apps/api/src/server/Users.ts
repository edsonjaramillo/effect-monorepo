import { Database, DatabaseLive, eq, users } from "@repo/database";
import { Context, Effect, Layer, Option, Schema } from "effect";

import { User } from "../api/Domain.ts";
import type { Email, UserId } from "../api/Domain.ts";
import { EmailTaken, UserNotFound } from "../api/Errors.ts";
import { dieQuery, isUniqueViolation, orDieQuery } from "./DbErrors.ts";

export interface UserCredentials {
  readonly user: User;
  readonly passwordHash: string;
}

export class Users extends Context.Service<
  Users,
  {
    findById(id: UserId): Effect.Effect<Option.Option<User>>;
    findCredentialsByEmail(email: Email): Effect.Effect<Option.Option<UserCredentials>>;
    create(input: {
      readonly email: Email;
      readonly name: string;
      readonly passwordHash: string;
    }): Effect.Effect<User, EmailTaken>;
    update(
      id: UserId,
      input: {
        readonly email?: Email;
        readonly name?: string;
        readonly passwordHash?: string;
      },
    ): Effect.Effect<User, EmailTaken | UserNotFound>;
    remove(id: UserId): Effect.Effect<void>;
  }
>()("api/server/Users") {}

// Rows carry the password hash; decoding into `User` strips it and validates
// the brands, so it can never leak into a response.
const decodeUser = Schema.decodeUnknownEffect(User);
export const toUser = (row: typeof users.$inferSelect) =>
  decodeUser(row).pipe(Effect.catch(() => Effect.die(new Error("Invalid user row"))));

export const UsersLiveNoDeps = Layer.effect(
  Users,
  Effect.gen(function* () {
    const db = yield* Database;

    const findById = Effect.fn("Users.findById")(function* (id: UserId) {
      const [row] = yield* db.select().from(users).where(eq(users.id, id)).pipe(orDieQuery);
      if (row === undefined) {
        return Option.none<User>();
      }
      const user = yield* toUser(row);
      return Option.some(user);
    });

    const findCredentialsByEmail = Effect.fn("Users.findCredentialsByEmail")(function* (
      email: Email,
    ) {
      const [row] = yield* db.select().from(users).where(eq(users.email, email)).pipe(orDieQuery);
      if (row === undefined) {
        return Option.none<UserCredentials>();
      }
      const user = yield* toUser(row);
      return Option.some<UserCredentials>({ user, passwordHash: row.password });
    });

    const create = Effect.fn("Users.create")(function* (input: {
      readonly email: Email;
      readonly name: string;
      readonly passwordHash: string;
    }) {
      const [row] = yield* db
        .insert(users)
        .values({ email: input.email, name: input.name, password: input.passwordHash })
        .returning()
        .pipe(
          Effect.catch((error) =>
            isUniqueViolation(error) ? Effect.fail(EmailTaken.make()) : dieQuery(error),
          ),
        );
      if (row === undefined) {
        return yield* Effect.die("insert returned no rows");
      }
      return yield* toUser(row);
    });

    const update = Effect.fn("Users.update")(function* (
      id: UserId,
      input: {
        readonly email?: Email;
        readonly name?: string;
        readonly passwordHash?: string;
      },
    ) {
      const values = {
        ...(input.email !== undefined && { email: input.email }),
        ...(input.name !== undefined && { name: input.name }),
        ...(input.passwordHash !== undefined && { password: input.passwordHash }),
      };
      if (Object.keys(values).length === 0) {
        const existing = yield* findById(id);
        if (Option.isNone(existing)) {
          return yield* UserNotFound.make();
        }
        return existing.value;
      }
      const [row] = yield* db
        .update(users)
        .set(values)
        .where(eq(users.id, id))
        .returning()
        .pipe(
          Effect.catch((error) =>
            isUniqueViolation(error) ? Effect.fail(EmailTaken.make()) : dieQuery(error),
          ),
        );
      if (row === undefined) {
        return yield* UserNotFound.make();
      }
      return yield* toUser(row);
    });

    const remove = Effect.fn("Users.remove")(function* (id: UserId) {
      yield* db.delete(users).where(eq(users.id, id)).pipe(orDieQuery);
    });

    return Users.of({ findById, findCredentialsByEmail, create, update, remove });
  }),
);

export const UsersLive = UsersLiveNoDeps.pipe(Layer.provide(DatabaseLive));
