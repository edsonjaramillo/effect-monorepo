import { Schema } from "effect";

export class Unauthorized extends Schema.TaggedError<
  Unauthorized,
  { readonly brand: unique symbol }
>()("Unauthorized", { message: Schema.String }, { httpApiStatus: 401 }) {}

export class InvalidCredentials extends Schema.TaggedError<
  InvalidCredentials,
  { readonly brand: unique symbol }
>()("InvalidCredentials", {}, { httpApiStatus: 401 }) {}

export class EmailTaken extends Schema.TaggedError<EmailTaken, { readonly brand: unique symbol }>()(
  "EmailTaken",
  {},
  { httpApiStatus: 409 },
) {}

export class UserNotFound extends Schema.TaggedError<
  UserNotFound,
  { readonly brand: unique symbol }
>()("UserNotFound", {}, { httpApiStatus: 404 }) {}

export class TaskNotFound extends Schema.TaggedError<
  TaskNotFound,
  { readonly brand: unique symbol }
>()("TaskNotFound", {}, { httpApiStatus: 404 }) {}
