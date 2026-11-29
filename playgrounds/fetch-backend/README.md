# fetch-backend

Hono web server playground. Should work with other fetch-based web servers (e.g. h3, Hono, Elysia).

## Manual verification

Dev-server behavior is not covered by the automated suite (see the repo AGENTS.md).
Boot `npx vp dev --port <p> --strictPort` and check actual response bodies:

- `/` → 200, body `It works!`

Kill stray `node.exe` dev servers before booting.
