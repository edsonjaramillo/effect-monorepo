import { availableParallelism } from "node:os";

import { BunCrypto } from "@effect/platform-bun";
import { Config, Effect, Layer, Semaphore } from "effect";
import { Kdf, Password } from "effect/crypto";

/** All crypto primitives (SecureRandom + Digest for sessions, Kdf, ...). */
export const CryptoLive = BunCrypto.layer;

/**
 * Argon2id password hashing (PHC strings, e.g. `$argon2id$v=19$m=...`).
 * Argon2id runs on Bun's `node:crypto` via `BunCrypto.layerKdf`.
 *
 * Every hash / verify allocates ~64 MiB, so concurrent calls are capped by a
 * semaphore (`PASSWORD_HASH_CONCURRENCY`, default = CPU count) to keep
 * unauthenticated `/auth/*` traffic from exhausting memory.
 */
export const PasswordLive = Layer.effect(
  Password.Password,
  Effect.gen(function* () {
    const inner = yield* Password.Password;
    const permits = yield* Config.Int("PASSWORD_HASH_CONCURRENCY").pipe(
      Config.withDefault(availableParallelism()),
    );
    const semaphore = yield* Semaphore.make(permits);
    return Password.Password.of({
      hash: (password) => semaphore.withPermit(inner.hash(password)),
      verify: (password, hash) => semaphore.withPermit(inner.verify(password, hash)),
      needsRehash: inner.needsRehash,
    });
  }),
).pipe(Layer.provide(Password.layer({ algorithm: Kdf.argon2id() })), Layer.provide(CryptoLive));
