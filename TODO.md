# Task list

- [x] Get build working
- [x] Get preview working
- [x] Support Node.js server handlers
- [ ] Fix that issue with code splitting
- [ ] Support for non-server backends (e.g. [seedcord](https://github.com/seedcord/seedcord)) (via module import mode)
- [ ] More verbose logging & flags in srvx?
- [ ] Mixed client & server handling
- [x] Framework-as-Vite-plugin integrations
- [x] Tests
- [ ] Deep-resolve framework imports in the build-time entry check, so
      framework constructors (`new Hono()`, `express()`, `new Elysia()`, h3,
      Fastify) are statically recognized instead of skipped

See AGENTS.md "Testing" for what the automated suite (`vpr -r build && vp test`) covers and the manual dev-server checklist it does not.

## Known issues

- [ ] Build-time entry shape check silently skips entries that import CSS
      (`Failed to load url ./style.css`). Standalone probes resolve fine with
      `configFile: false`, so the real config is re-entering the user plugin chain.
