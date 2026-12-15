import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/forbidden")({ component: Forbidden });

function Forbidden() {
  return (
    <div className="p-8">
      <h1 className="text-4xl font-bold">Forbidden</h1>
      <p className="mt-4 text-lg">You don't have access to this page.</p>
    </div>
  );
}
