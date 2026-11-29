# vite-plugin-node-env

`vite-plugin-node-env` is a Vite plugin for building Node servers while utilizing Vite as the runner. This allows backend developers to gain access to HMR, Vite plugins, and other features of Vite.

## Testing

Run the automated suite from the repo root:

```
vpr -r build && vp test
```

Tests can run two ways, and both are supported:

- From the repo root: `vpr -r build && vp test` runs a Vitest _projects_
  workspace defined in the root `vite.config.ts` — the plugin package and
  every CLI-emitting playground (node-backend, fetch-backend, tanstack-start,
  solid-start, react-router) is a project with its own `root`. `vp test
  --project <name>` runs one suite.
- From inside a playground: `vp test` uses the playground's own `vite.config.ts`
  `test` key. This is safe because the plugin detects test runners
  (`process.env.VITEST`) and provides a plain dev environment instead of its
  worker runtime — a vitest session forces `resolve.noExternal = true`, so
  the worker's eager entry import would otherwise crash on ssr-transformed
  CommonJS dependencies instead of externalizing them like `vp dev` does.

The build step is required either way — playground tests exercise built
artifacts as real spawned processes. Tests import utilities from
`vite-plus/test` (no separate vitest dependency) and are written in
**TypeScript** — always, in the plugin package and in playgrounds alike.

**Dev-server behavior is NOT covered by automated tests and MUST be validated
manually.** Boot each playground below and check actual response _bodies_,
not just status codes — several past bugs (empty responses, silent middleware
skips) were invisible to status-only checks.

| Playground     | Boot command                                 | Warm-up                          | Verify                                                       |
| -------------- | -------------------------------------------- | -------------------------------- | ------------------------------------------------------------ |
| node-backend   | `npx vp dev --port X --strictPort`           | ~15s                             | `/` → 200 "It works!"; unmatched route → 404 "Cannot GET /x" |
| fetch-backend  | `npx vp dev --port X --strictPort`           | ~15s                             | `/` → 200 "It works!"                                        |
| tanstack-start | `npx vp dev --port X --strictPort`           | **~60s** (route typegen on boot) | `/` → 200 with SSR HTML; `/api` → "It works!"                |
| solid-start    | `npx vp dev --port X --strictPort`           | ~15s                             | `/` → 200 with SSR HTML                                      |
| react-router   | `npx react-router dev --port X --strictPort` | ~15s                             | `/` → 200 with SSR HTML                                      |

Also verify `vp preview` where the playground relies on it (the two backends
and tanstack-start). Hygiene that prevents false alarms:

- Kill stray `node.exe` dev servers before booting — orphaned servers on
  shared ports have previously masked real bugs and produced fake ones.
- TanStack Start takes about a minute before its port listens; do not
  conclude anything from a probe before then.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
