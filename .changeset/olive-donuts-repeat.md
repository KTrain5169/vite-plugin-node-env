---
"@ktrain5369/vite-plugin-node-env": minor
---

Framework mode: `entry` is now optional. Without it, the plugin provides the dev runtime so Vite frameworks can integrate directly.

- Dev SSR runs in a worker, driven by the framework's dev middleware.
- `outputRunnableCli: true` now works without `entry`: emits `dist/server/cli.js` that runs the framework's built server.
- A misconfigured `serverType` fails the build with a clear message instead of producing a broken server.
- A missing `srvx` fails the build with an install hint instead of a bundler error.
- Fixed: false "build entries were replaced" warnings, a deadlock on the first worker RPC, and RPC crashes with class-instance payloads (React Router, SolidStart SSR).

**Breaking:** the built entry moved from `dist/server/entry.js` to `dist/server/index.js`.
