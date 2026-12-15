import { BunRuntime } from "@effect/platform-bun";
import { Layer } from "effect";

import { HttpServerLive } from "./src/server/Server.ts";

Layer.launch(HttpServerLive).pipe(BunRuntime.runMain);
