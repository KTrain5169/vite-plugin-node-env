import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: ["**/routeTree.gen.ts"],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    // Root-level test workspace: every suite is a project with its own
    // package root, so a single `vp test` (from here, after `vpr -r build`)
    // runs everything, and `vp test --project <name>` runs one package.
    projects: [
      {
        test: {
          name: "plugin",
          root: "plugins/node",
          include: ["tests/*.test.ts"],
        },
      },
      {
        test: {
          name: "node-backend",
          root: "playgrounds/node-backend",
          include: ["tests/*.test.ts"],
        },
      },
      {
        test: {
          name: "fetch-backend",
          root: "playgrounds/fetch-backend",
          include: ["tests/*.test.ts"],
        },
      },
      {
        test: {
          name: "tanstack-start",
          root: "playgrounds/tanstack-start",
          include: ["tests/*.test.ts"],
        },
      },
      {
        test: {
          name: "solid-start",
          root: "playgrounds/solid-start",
          include: ["tests/*.test.ts"],
        },
      },
      {
        test: {
          name: "react-router",
          root: "playgrounds/react-router",
          include: ["tests/*.test.ts"],
        },
      },
    ],
  },
});
