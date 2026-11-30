# react-router

React Router framework playground.

## Notes

`isbot` looks unused in this playground's own source but is required.
React Router's default `entry.server` template imports it, and `react-router typegen` re-adds it to `package.json` whenever it is missing.

## Manual verification

Dev-server behavior is not covered by the automated suite (see the repo AGENTS.md).
Boot `npx react-router dev --port <p> --strictPort` and check actual response bodies:

- `/` → 200 with SSR HTML

Kill stray `node.exe` dev servers before booting.
