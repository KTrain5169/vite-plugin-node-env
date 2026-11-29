import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [
    import("@ktrain5369/vite-plugin-node-env").then((nodeEnv) =>
      nodeEnv.node({
        entry: "./src/index.ts",
        serverType: "node",
        outputRunnableCli: true,
      }),
    ),
  ]),
  test: {
    include: ["tests/*.test.ts"],
  },
});
