# node-backend

Express web server playground. Should work with other Node web servers (such as Fastify).

## Notes

Since Express is CJS there may be some CJS/ESM interop issues at play... sometimes.

## Manual verification

Dev-server behavior is not covered by the automated suite (see the repo AGENTS.md).
Boot `npx vp dev --port <p> --strictPort` and check actual response bodies:

- `/` → 200, body `It works!`
- any unmatched route → 404 with `Cannot GET <path>` (Express's finalhandler, not an empty response).

Kill stray `node.exe` dev servers before booting.
