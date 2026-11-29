# Task list

- [x] Get build working
- [x] Get preview working
- [x] Support Node.js server handlers
- [ ] Fix that issue with code splitting
- [ ] Support for non-server backends (e.g. [seedcord](https://github.com/seedcord/seedcord))
- [ ] More verbose logging & flags in srvx?
- [ ] Mixed client & server handling
- [x] Framework-as-Vite-plugin integrations
- [x] Tests

See AGENTS.md "Testing" for what the automated suite (`vpr -r build &&
vpr -r test`) covers and the manual dev-server checklist it does not.

## Known issues

- [ ] Build-time entry shape check silently skips entries that import CSS
      (`Failed to load url ./style.css`). Standalone probes resolve fine with
      `configFile: false`, so the real config is re-entering the user plugin chain.

## Resolved: SolidStart preview (2026-11)

SolidStart's `vp preview` previously failed with "Could not find the
SolidStart server entry" because the CLI input injection renamed their build
entry: their preview plugin imports `dist/server/entry-server.js`, and adding
a second input turned theirs into `index`. With the CLI emitted via
`writeBundle` (build input untouched), their natural entry name survives and
their preview works. Covered by the solid-start CLI structure test, which
asserts the CLI imports `./entry-server.js` by name.

## Resolved: empty 200 on unmatched Node routes (2026-11)

With `serverType: "node"`, an Express app whose route stack runs out answered
an **empty 200** instead of Express's 404, in dev, preview, and the CLI alike.
Root cause (reproduced standalone against srvx 1.0.8, no plugin involved):
srvx's Node-request adapter (`fetchNodeHandler`/`toFetchHandler`) treats a
handler with a third `next` argument as Connect-style middleware and passes
its **own** callback as that argument. Express's router then calls it when the
stack runs out — instead of installing Express's finalhandler — and srvx's
callback just does `res.end()`, with the default status 200 and no body.

The plugin now hands srvx a **two-argument wrapper**
(`toFetchHandler((req, res) => handler(req, res))`, same in dev), which is
exactly what `http.createServer(handler)` does: Express/connect receive no
`next` and install their own finalhandler, so unmatched routes get the proper
`404 Cannot GET /x`. Worth reporting upstream to srvx as well — their
middleware callback should answer 404 when nothing was written.

## Resolved: framework integrations (2026-11)

All three framework playgrounds now pass dev, build, and a production run.
The dev 404s were duplicate physical copies of Vite under pnpm: the version
override (`vite@*: 'catalog:'`) converged the _versions_, but
`typescript` (7.0.2 vs 6.0.3) and `@types/node` (26 vs 22) are peers of
vite-plus-core, so divergent versions still produced separate `.pnpm`
peer-hash copies — and `isRunnableDevEnvironment` is an `instanceof`, which
fails across copies. Both are now catalog-pinned so every consumer resolves
one identical copy. (`typescript` is deliberately NOT a global override:
attw and other tools vendor the classic TS API as a direct dependency, which
the native `typescript@7` lacks.)

Framework-by-framework arrangement:

- **TanStack Start** — framework mode; our worker provides the dev runtime
  (`ssr` env), their middleware drives SSR through `runner.import()`.
  Dev 200 (`/` and `/api`), `vp build`, and `vp preview` all pass — and the
  opt-in runnable CLI coexists with their preview, because the CLI is
  written by a `writeBundle` hook after their build rather than injected as
  a second build input (their preview middleware assumes the input is a
  single string). The CLI serves SSR, `/api`, and the client build's static
  assets via a baked-in `srvx/static` middleware.
- **SolidStart** — same arrangement; dev 200 SSR via the worker, build
  emits a runnable CLI (verified serving SSR and assets), preview blocked
  only by their `entry-server.js` naming assumption (see known issues).
- **React Router** — their dev middleware builds the request handler
  in-process from the runner-imported build, so a worker-isolated runner
  cannot satisfy it (route-component hooks would run in a React realm with
  no active render). The playground uses `devRuntime: false` (react-router
  keeps its own dev environment) plus `outputRunnableCli` pointing at an
  adapter module (`app/cli-entry.ts` wrapping
  `createRequestHandler(serverBuild)` over the _built_ server output, since
  build-time virtual modules cannot exist in a runtime CLI). Dev 200, build
  emits the CLI (verified serving SSR and assets).
