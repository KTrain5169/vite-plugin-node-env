import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [
    import("@ktrain5369/vite-plugin-node-env").then(({ node }) =>
      node({ environment: "ssr", devRuntime: false, outputRunnableCli: "app/cli-entry.ts" }),
    ),
    import("@react-router/dev/vite").then(({ reactRouter }) => reactRouter()),
  ]),
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ["tests/*.test.ts"],
  },
});
