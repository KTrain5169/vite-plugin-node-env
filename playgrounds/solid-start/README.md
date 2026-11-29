# solid-start

SolidStart v2 framework playground.

## Notes

This playground will be migrated to Solid v2 soon, just using SolidStart as a "works for sure" base.

## Manual verification

Dev-server behavior is not covered by the automated suite (see the repo AGENTS.md).
Boot `npx vp dev --port <p> --strictPort` and check actual response bodies:

- `/` → 200 with SSR HTML

Kill stray `node.exe` dev servers before booting.
