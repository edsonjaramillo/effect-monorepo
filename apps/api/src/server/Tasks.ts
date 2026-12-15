import { and, Database, DatabaseLive, desc, eq, tasks } from "@repo/database";
import { Context, Effect, Layer, Schema } from "effect";

import { Task } from "../api/Domain.ts";
import type { CreateTaskPayload, TaskId, UpdateTaskPayload, UserId } from "../api/Domain.ts";
import { TaskNotFound } from "../api/Errors.ts";
import { orDieQuery } from "./DbErrors.ts";

/** Task repository. Every operation is scoped to the owning user. */
export class Tasks extends Context.Service<
  Tasks,
  {
    list(
      userId: UserId,
      filter: { readonly completed?: boolean | undefined },
    ): Effect.Effect<ReadonlyArray<Task>>;
    getById(userId: UserId, id: TaskId): Effect.Effect<Task, TaskNotFound>;
    create(userId: UserId, input: CreateTaskPayload): Effect.Effect<Task>;
    update(userId: UserId, id: TaskId, input: UpdateTaskPayload): Effect.Effect<Task, TaskNotFound>;
    remove(userId: UserId, id: TaskId): Effect.Effect<void, TaskNotFound>;
  }
>()("api/server/Tasks") {}

const decodeTask = Schema.decodeUnknownEffect(Task);
const toTask = (row: typeof tasks.$inferSelect) =>
  decodeTask(row).pipe(Effect.catch(() => Effect.die(new Error("Invalid task row"))));

const owned = (userId: UserId, id: TaskId) => and(eq(tasks.userId, userId), eq(tasks.id, id));

export const TasksLiveNoDeps = Layer.effect(
  Tasks,
  Effect.gen(function* () {
    const db = yield* Database;

    const list = Effect.fn("Tasks.list")(function* (
      userId: UserId,
      filter: { readonly completed?: boolean | undefined },
    ) {
      const rows = yield* db
        .select()
        .from(tasks)
        .where(
          filter.completed === undefined
            ? eq(tasks.userId, userId)
            : and(eq(tasks.userId, userId), eq(tasks.completed, filter.completed)),
        )
        .orderBy(desc(tasks.createdAt))
        .pipe(orDieQuery);
      return yield* Effect.forEach(rows, toTask, { concurrency: "unbounded" });
    });

    const getById = Effect.fn("Tasks.getById")(function* (userId: UserId, id: TaskId) {
      const [row] = yield* db.select().from(tasks).where(owned(userId, id)).pipe(orDieQuery);
      if (row === undefined) {
        return yield* TaskNotFound.make();
      }
      return yield* toTask(row);
    });

    const create = Effect.fn("Tasks.create")(function* (userId: UserId, input: CreateTaskPayload) {
      const [row] = yield* db
        .insert(tasks)
        .values({
          userId,
          title: input.title,
          description: input.description ?? null,
          completed: input.completed ?? false,
        })
        .returning()
        .pipe(orDieQuery);
      if (row === undefined) {
        return yield* Effect.die("insert returned no rows");
      }
      return yield* toTask(row);
    });

    const update = Effect.fn("Tasks.update")(function* (
      userId: UserId,
      id: TaskId,
      input: UpdateTaskPayload,
    ) {
      const values = {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.completed !== undefined && { completed: input.completed }),
      };
      if (Object.keys(values).length === 0) {
        return yield* getById(userId, id);
      }
      const [row] = yield* db
        .update(tasks)
        .set(values)
        .where(owned(userId, id))
        .returning()
        .pipe(orDieQuery);
      if (row === undefined) {
        return yield* TaskNotFound.make();
      }
      return yield* toTask(row);
    });

    const remove = Effect.fn("Tasks.remove")(function* (userId: UserId, id: TaskId) {
      const deleted = yield* db
        .delete(tasks)
        .where(owned(userId, id))
        .returning({ id: tasks.id })
        .pipe(orDieQuery);
      if (deleted.length === 0) {
        return yield* TaskNotFound.make();
      }
    });

    return Tasks.of({ list, getById, create, update, remove });
  }),
);

export const TasksLive = TasksLiveNoDeps.pipe(Layer.provide(DatabaseLive));
