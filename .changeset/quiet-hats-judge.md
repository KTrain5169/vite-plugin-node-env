---
"@ktrain5369/vite-plugin-node-env": minor
---

Framework integration hardening and a build-time-only runnable CLI.

- Fix the worker RPC boundary for values frameworks pass during SSR: symbols
  now cross via a marker (registered symbols such as React's element
  `$$typeof` keep their identity), `Headers` are serialized as entries
  because Node's structured clone rejects them, and `ReadableStream`s are
  transferred through the postMessage transfer list instead of being drained
  into empty shells.
- Add `devRuntime: false` for entry-less mode: leaves
  `dev.createEnvironment` to the environment's owner. Required for
  frameworks whose dev middleware drive the request handler in-process
  (e.g. React Router) — a worker-isolated runner cannot serve them.
- In framework mode the runnable CLI is no longer injected as a second build
  input (which mutates the shared input and breaks tools that assume a
  single-entry build, such as TanStack Start's preview). It is written by a
  `writeBundle` hook after the framework's build completes, importing the
  emitted server entry discovered from the actual bundle. Output hooks only
  run during builds — dev sessions never generate a CLI (guarded explicitly).
- The CLI now serves the client build's static assets in framework mode,
  where the client environment is part of the product: an `srvx/static`
  middleware is baked in with the client outDir and `base` taken from the
  resolved config at build time, falling through to the server handler for
  everything else. Backend-only projects are deliberately excluded — their
  default `client` environment's output is never built, so baking it would
  point the middleware at a stale or wrong directory.
- `outputRunnableCli` also accepts a module id: the module's default export
  is what the CLI serves, enabling plain-Node adapters around server builds
  that do not default-export a fetch handler.
- Emit the CLI shebang at byte zero of the generated module so strict
  parsers accept it.
- Fix `serverType: "node"` handlers (e.g. Express apps) answering an empty
  200 on unmatched routes: srvx's adapter treats a three-argument handler as
  Connect middleware and ends the response itself, bypassing Express's 404
  finalhandler. The plugin now passes a two-argument wrapper, matching
  `http.createServer(handler)` semantics.
- Run the build-time entry shape check only during builds. `buildStart` also
  fires when a dev server (or a vitest instance, which boots one) starts;
  evaluating the user's entry in-process there duplicates the worker's
  evaluation and can crash on CommonJS dependencies.
- Skip the dev runtime under test runners (`process.env.VITEST`): a vitest
  session boots a Vite dev server with `resolve.noExternal = true`, so the
  worker's eager entry import would receive ssr-transformed CommonJS
  dependencies and crash instead of externalizing them like a real
  `vp dev` session. Under vitest the environment is a plain runnable one;
  dev behavior remains a manual check (see the repo's AGENTS.md).
