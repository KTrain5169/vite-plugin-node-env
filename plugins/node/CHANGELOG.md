# @ktrain5369/vite-plugin-node-env

## 0.1.0

### Minor Changes

- [#4](https://github.com/KTrain5169/vite-plugin-node-env/pull/4) [`20eaa69`](https://github.com/KTrain5169/vite-plugin-node-env/commit/20eaa69d1b8e98bc426d47d57afb4bd460feb6a1) Thanks [@KTrain5169](https://github.com/KTrain5169)! - Framework mode: `entry` is now optional. Without it, the plugin provides the dev runtime so Vite frameworks can integrate directly.
  
  - Dev SSR runs in a worker, driven by the framework's dev middleware.
  - `outputRunnableCli: true` now works without `entry`: emits `dist/server/cli.js` that runs the framework's built server.
  - A misconfigured `serverType` fails the build with a clear message instead of producing a broken server.
  - A missing `srvx` fails the build with an install hint instead of a bundler error.
  - Fixed: false "build entries were replaced" warnings, a deadlock on the first worker RPC, and RPC crashes with class-instance payloads (React Router, SolidStart SSR).
  
  **Breaking:** the built entry moved from `dist/server/entry.js` to `dist/server/index.js`.

- [#4](https://github.com/KTrain5169/vite-plugin-node-env/pull/4) [`386d328`](https://github.com/KTrain5169/vite-plugin-node-env/commit/386d3288a5ef8ba0745e6d75d4437cfd95b7f364) Thanks [@KTrain5169](https://github.com/KTrain5169)! - Framework integrations work end to end: dev, build, and a runnable CLI for every playground.
  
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

### Patch Changes

- [`069acc1`](https://github.com/KTrain5169/vite-plugin-node-env/commit/069acc1ccf720d9707ed6ba7f30dd47970ed834d) Thanks [@KTrain5169](https://github.com/KTrain5169)! - disallow setting environment to client

## 0.0.1

### Patch Changes

- [`a9dd28c`](https://github.com/KTrain5169/vite-plugin-node-env/commit/a9dd28c50cb4e7a232533c08343f36adfca6d3ee) Thanks [@KTrain5169](https://github.com/KTrain5169)! - Initial version
