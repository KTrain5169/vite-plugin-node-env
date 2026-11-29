---
"@ktrain5369/vite-plugin-node-env": minor
---

Framework integrations work end to end: dev, build, and a runnable CLI for every playground.

- New `devRuntime: false` for frameworks that drive their dev handler in-process (React Router).
- `outputRunnableCli` accepts a module id, for builds without a default fetch handler (React Router adapter).
- The framework CLI serves the client build's static assets.
- The CLI no longer breaks tools that assume a single build entry (TanStack Start's `vp preview` now works alongside it).
- Fixed SSR crashes over the worker RPC (symbols, Headers, streams).
- Fixed Express backends answering an empty 200 on unmatched routes; they now return Express's own 404.
- Fixed the generated CLI for strict parsers (shebang position) and method-style adapters (lost `this`).
- Vitest sessions no longer crash: the dev runtime and the build-time entry check are skipped under test runners.
- Fixed RPC calls hanging after shutdown, and the entry check clobbering a user environment named like its probe.
