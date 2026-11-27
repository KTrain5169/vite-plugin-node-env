import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Type-only: pulls @tanstack/react-start's module augmentations into the
// program (notably the `server` route option on createFileRoute, typed in
// @tanstack/start-client-core and re-exported here). Fully erased at runtime.
import type {} from "@tanstack/react-start";

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
