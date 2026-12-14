import { Console, Effect, Random, Schema } from "effect";

class TooHigh extends Schema.TaggedError<TooHigh, { readonly brand: unique symbol }>()(
  "TooHigh",
  {},
) {}
class TooLow extends Schema.TaggedError<TooLow, { readonly brand: unique symbol }>()(
  "TooLow",
  {},
) {}

const safeRoll = (min: number, max: number) =>
  Effect.gen(function* () {
    const random = yield* Random.nextIntBetween(min, max);

    if (random > 6) {
      return yield* TooHigh.make();
    }

    if (random < 1) {
      return yield* TooLow.make();
    }

    return random;
  });

const roll = safeRoll(0, 10);

const handledAllAtOnce = roll.pipe(
  Effect.catchTags({
    TooHigh: () => Effect.succeed(6),
    TooLow: () => Effect.succeed(1),
  }),
);

const program: Effect.Effect<void, never> = Effect.gen(function* () {
  for (let i = 0; i < 100; i++) {
    const answer = yield* handledAllAtOnce; // rolls again on each run
    yield* Console.log(answer);
  }
});

await Effect.runPromise(program);
