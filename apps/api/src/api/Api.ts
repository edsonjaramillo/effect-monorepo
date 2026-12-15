import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api";

import { Authentication } from "./Authentication.ts";
import {
  AuthSession,
  CreateTaskPayload,
  LoginPayload,
  RegisterPayload,
  Task,
  TaskId,
  UpdateTaskPayload,
  UpdateUserPayload,
  User,
} from "./Domain.ts";
import { EmailTaken, InvalidCredentials, TaskNotFound, UserNotFound } from "./Errors.ts";

export class SystemApi extends HttpApiGroup.make("system", { topLevel: true }).add(
  HttpApiEndpoint.get("health", "/health", {
    success: HttpApiSchema.NoContent,
  }),
) {}

export class AuthApi extends HttpApiGroup.make("auth")
  .add(
    HttpApiEndpoint.post("register", "/register", {
      payload: RegisterPayload,
      success: AuthSession.pipe(HttpApiSchema.status(201)),
      error: EmailTaken,
    }),
    HttpApiEndpoint.post("login", "/login", {
      payload: LoginPayload,
      success: AuthSession,
      error: InvalidCredentials,
    }),
    // Idempotent: revokes the session (if any) and clears the cookie.
    HttpApiEndpoint.post("logout", "/logout", {
      success: HttpApiSchema.NoContent,
    }),
  )
  .prefix("/auth")
  .annotateMerge(
    OpenApi.annotations({ title: "Auth", description: "Register, log in and log out" }),
  ) {}

export class UsersApi extends HttpApiGroup.make("users")
  .add(
    HttpApiEndpoint.get("me", "/me", {
      success: User,
    }),
    HttpApiEndpoint.patch("updateMe", "/me", {
      payload: UpdateUserPayload,
      success: User,
      error: [EmailTaken, InvalidCredentials, UserNotFound],
    }),
    HttpApiEndpoint.delete("deleteMe", "/me", {
      success: HttpApiSchema.NoContent,
    }),
    /** Revokes every session of the current user except this one. */
    HttpApiEndpoint.post("logoutOthers", "/me/logout-others", {
      success: HttpApiSchema.NoContent,
    }),
  )
  .middleware(Authentication)
  .prefix("/users")
  .annotateMerge(OpenApi.annotations({ title: "Users", description: "The current user" })) {}

export class TasksApi extends HttpApiGroup.make("tasks")
  .add(
    HttpApiEndpoint.get("list", "/", {
      query: {
        completed: Schema.optional(Schema.Boolean),
      },
      success: Schema.Array(Task),
    }),
    HttpApiEndpoint.post("create", "/", {
      payload: CreateTaskPayload,
      success: Task.pipe(HttpApiSchema.status(201)),
    }),
    HttpApiEndpoint.get("getById", "/:id", {
      params: { id: TaskId },
      success: Task,
      error: TaskNotFound,
    }),
    HttpApiEndpoint.patch("update", "/:id", {
      params: { id: TaskId },
      payload: UpdateTaskPayload,
      success: Task,
      error: TaskNotFound,
    }),
    HttpApiEndpoint.delete("remove", "/:id", {
      params: { id: TaskId },
      success: HttpApiSchema.NoContent,
      error: TaskNotFound,
    }),
  )
  .middleware(Authentication)
  .prefix("/tasks")
  .annotateMerge(
    OpenApi.annotations({ title: "Tasks", description: "Tasks owned by the current user" }),
  ) {}

export class Api extends HttpApi.make("api")
  .add(SystemApi)
  .add(AuthApi)
  .add(UsersApi)
  .add(TasksApi)
  .annotateMerge(OpenApi.annotations({ title: "Effect API", version: "0.1.0" })) {}
