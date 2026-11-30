import { defineConfig, lazyPlugins } from "vite-plus";

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() => [
    import("@tanstack/devtools-vite").then(({ devtools }) => devtools()),
    import("@ktrain5369/vite-plugin-node-env").then(({ node }) =>
      node({ environment: "ssr", outputRunnableCli: true }),
    ),
    import("@tailwindcss/vite").then(({ default: tailwindcss }) => tailwindcss()),
    import("@tanstack/react-start/plugin/vite").then(({ tanstackStart }) => tanstackStart()),
    import("@vitejs/plugin-react").then(({ default: viteReact }) => viteReact()),
  ]),
  test: {
    include: ["tests/*.test.ts"],
  },
});

export default config;
