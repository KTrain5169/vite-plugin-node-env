# tanstack-start

TanStack Start framework playground.

## Manual verification

Dev-server behavior is not covered by the automated suite (see the repo AGENTS.md).
Boot `npx vp dev --port <p> --strictPort` and wait out the ~60-second warm-up before concluding anything.
Check actual response bodies:

- `/` → 200 with SSR HTML
- `/api` → 200, body `It works!`

Kill stray `node.exe` dev servers before booting.
