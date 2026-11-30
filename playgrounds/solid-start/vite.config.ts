import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [
    import("@ktrain5369/vite-plugin-node-env").then(({ node }) =>
      node({ environment: "ssr", outputRunnableCli: true }),
    ),
    import("@solidjs/start/config").then(({ solidStart }) => solidStart()),
  ]),
  test: {
    include: ["tests/*.test.ts"],
  },
});
