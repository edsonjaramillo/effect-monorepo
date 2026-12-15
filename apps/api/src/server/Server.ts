import { BunHttpServer } from "@effect/platform-bun";
import { Config, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";

import { Api } from "../api/Api.ts";
import { AuthHandlers } from "./handlers/Auth.ts";
import { SystemHandlers } from "./handlers/System.ts";
import { TasksHandlers } from "./handlers/Tasks.ts";
import { UsersHandlers } from "./handlers/Users.ts";

/** API routes + OpenAPI spec at `/openapi.json`. */
const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
  Layer.provide([SystemHandlers, AuthHandlers, UsersHandlers, TasksHandlers]),
);

/** Scalar API reference UI at `/docs`. */
const DocsRoute = HttpApiScalar.layer(Api, { path: "/docs" });

export const HttpServerLive = HttpRouter.serve(Layer.mergeAll(ApiRoutes, DocsRoute)).pipe(
  Layer.provide(
    BunHttpServer.layerConfig({
      port: Config.Port("PORT").pipe(Config.withDefault(8080)),
    }),
  ),
);
