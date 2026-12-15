import { Schema } from "effect";

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

export const UserId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("UserId"));
export type UserId = typeof UserId.Type;

export const TaskId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("TaskId"));
export type TaskId = typeof TaskId.Type;

/** SHA-256 (hex) of the session token — safe to log, useless as a credential. */
export const SessionId = Schema.String.pipe(Schema.brand("SessionId"));
export type SessionId = typeof SessionId.Type;

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export const Email = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMaxLength(254),
  Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { expected: "an email address" }),
).pipe(Schema.brand("Email"));
export type Email = typeof Email.Type;

export const Name = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isNonEmpty(),
  Schema.isMaxLength(100),
);

/** Wrapped in `Redacted` so it never shows up in logs or traces. */
export const Password = Schema.Redacted(
  Schema.String.check(Schema.isMinLength(8), Schema.isMaxLength(256)),
);

const TaskTitle = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isNonEmpty(),
  Schema.isMaxLength(200),
);
const TaskDescription = Schema.String.check(Schema.isMaxLength(5000));

// ---------------------------------------------------------------------------
// Users (`users` table, never exposes the password hash)
// ---------------------------------------------------------------------------

export class User extends Schema.Class<User, { readonly brand: unique symbol }>("User")({
  id: UserId,
  email: Email,
  name: Name,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
}) {}

export class UpdateUserPayload extends Schema.Class<
  UpdateUserPayload,
  { readonly brand: unique symbol }
>("UpdateUserPayload")({
  email: Schema.optionalKey(Email),
  name: Schema.optionalKey(Name),
  password: Schema.optionalKey(Password),
  /** Required when changing `email` or `password`. */
  currentPassword: Schema.optionalKey(Password),
}) {}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export class RegisterPayload extends Schema.Class<
  RegisterPayload,
  { readonly brand: unique symbol }
>("RegisterPayload")({
  email: Email,
  name: Name,
  password: Password,
}) {}

export class LoginPayload extends Schema.Class<LoginPayload, { readonly brand: unique symbol }>(
  "LoginPayload",
)({
  email: Email,
  password: Password,
}) {}

export class AuthSession extends Schema.Class<AuthSession, { readonly brand: unique symbol }>(
  "AuthSession",
)({
  // The session token itself is only sent in the `HttpOnly` cookie.
  expiresAt: Schema.Date,
  user: User,
}) {}

// ---------------------------------------------------------------------------
// Tasks (`tasks` table)
// ---------------------------------------------------------------------------

export class Task extends Schema.Class<Task, { readonly brand: unique symbol }>("Task")({
  id: TaskId,
  userId: UserId,
  title: TaskTitle,
  description: Schema.NullOr(TaskDescription),
  completed: Schema.Boolean,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
}) {}

export class CreateTaskPayload extends Schema.Class<
  CreateTaskPayload,
  { readonly brand: unique symbol }
>("CreateTaskPayload")({
  title: TaskTitle,
  description: TaskDescription.pipe(Schema.NullOr, Schema.optionalKey),
  completed: Schema.optionalKey(Schema.Boolean),
}) {}

export class UpdateTaskPayload extends Schema.Class<
  UpdateTaskPayload,
  { readonly brand: unique symbol }
>("UpdateTaskPayload")({
  title: Schema.optionalKey(TaskTitle),
  description: TaskDescription.pipe(Schema.NullOr, Schema.optionalKey),
  completed: Schema.optionalKey(Schema.Boolean),
}) {}
