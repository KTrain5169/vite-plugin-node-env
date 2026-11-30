---
"@ktrain5369/vite-plugin-node-env": minor
---

Framework integrations work end to end: dev, build, and a runnable CLI for every playground.

- New `devRuntime: false` for frameworks that drive their dev handler in-process (React Router).
- `outputRunnableCli` accepts a module id, for builds without a default fetch handler (React Router adapter).
- The framework CLI serves the client build's static assets.
- The framework CLI refuses to serve a client build directory that contains the server build output (it would expose the server bundle as static files); it warns and serves server responses only.
- The CLI no longer breaks tools that assume a single build entry (TanStack Start's `vp preview` now works alongside it).
- New `./helpers` export with `defineFetchHandler` and `defineNodeHandler`: wrapping an entry's default export in one of these delegates shape validation to TypeScript's typecheck.
- Fixed SSR crashes over the worker RPC (symbols, Headers, streams).
- RPC calls can no longer hang when the dev worker exits or the channel closes; in-flight calls settle with a clear error.
- Fixed Express backends answering an empty 200 on unmatched routes; they now return Express's own 404.
- Fixed the generated CLI for strict parsers (shebang position) and method-style adapters (lost `this`).
- Vitest sessions no longer crash: the dev runtime is skipped under test runners.
- The build-time entry shape check is removed pending further design; `defineFetchHandler`/`defineNodeHandler` cover the same validation at typecheck time.
