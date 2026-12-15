import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "../../api/Api.ts";
import { CurrentUser } from "../../api/Authentication.ts";
import { AuthenticationLive } from "../Authentication.ts";
import { Tasks, TasksLive } from "../Tasks.ts";

export const TasksHandlersNoDeps = HttpApiBuilder.group(
  Api,
  "tasks",
  Effect.fn(function* (handlers) {
    const tasks = yield* Tasks;

    return handlers.handleAll({
      list: Effect.fn("Tasks.list")(function* ({ query }) {
        const user = yield* CurrentUser;
        return yield* tasks.list(user.id, { completed: query.completed });
      }),
      create: Effect.fn("Tasks.create")(function* ({ payload }) {
        const user = yield* CurrentUser;
        return yield* tasks.create(user.id, payload);
      }),
      getById: Effect.fn("Tasks.getById")(function* ({ params }) {
        const user = yield* CurrentUser;
        return yield* tasks.getById(user.id, params.id);
      }),
      update: Effect.fn("Tasks.update")(function* ({ params, payload }) {
        const user = yield* CurrentUser;
        return yield* tasks.update(user.id, params.id, payload);
      }),
      remove: Effect.fn("Tasks.remove")(function* ({ params }) {
        const user = yield* CurrentUser;
        yield* tasks.remove(user.id, params.id);
      }),
    });
  }),
);

export const TasksHandlers = TasksHandlersNoDeps.pipe(
  Layer.provide([TasksLive, AuthenticationLive]),
);
