import { createFileRoute } from "@tanstack/react-router";

import { apiOrigin } from "#/lib/apiOrigin";

/** Headers that must not be forwarded as-is (fetch decodes bodies itself). */
const stripRequest = ["host", "connection", "content-length"];
const stripResponse = ["connection", "content-encoding", "content-length", "transfer-encoding"];

/**
 * Same-origin proxy: `/api/*` → `apps/api`. Keeps the browser on one origin,
 * so no CORS and the `session` cookie just works. `API_URL` is read per request.
 */
const proxy = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const target = new URL(url.pathname.replace(/^\/api/, "") + url.search, apiOrigin());

  const headers = new Headers(request.headers);
  for (const name of stripRequest) {
    headers.delete(name);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
    signal: request.signal,
    // @ts-expect-error -- required by Node/undici when streaming a request body
    duplex: "half",
  });

  const responseHeaders = new Headers(response.headers);
  for (const name of stripResponse) {
    responseHeaders.delete(name);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
};

export const Route = createFileRoute("/api/$")({
  server: { handlers: { ANY: proxy } },
});
