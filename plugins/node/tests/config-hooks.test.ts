import { existsSync, readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { resolvedVirtualServerId } from "../src/consts.ts";
import { asTestPlugin, makeLogger, makeResolvedConfig, makeTempDir } from "./utils.ts";

const outDirs: string[] = [];

afterEach(() => {
  for (const dir of outDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("config hook", () => {
  it("claims the dev runtime by default and leaves it with devRuntime: false", () => {
    const claimed = asTestPlugin({ environment: "ssr" }).config({}, {});

    expect(typeof claimed.environments.ssr?.dev?.createEnvironment).toBe("function");

    const unclaimed = asTestPlugin({ environment: "ssr", devRuntime: false }).config({}, {});

    expect(unclaimed.environments.ssr?.dev?.createEnvironment).toBeUndefined();
  });

  it("injects the backend build inputs only in backend mode", () => {
    const backend = asTestPlugin({ entry: "./src/index.ts" }).config({}, {});

    expect(backend.environments.server?.build?.rolldownOptions?.input).toMatchObject({
      index: expect.any(String),
      cli: expect.any(String),
    });

    const framework = asTestPlugin({ environment: "ssr" }).config({}, {});

    expect(framework.environments.ssr?.build).toBeUndefined();
  });
});

describe("framework CLI emission (writeBundle)", () => {
  it("writes cli.js with a shebang, a relative entry import, and the baked client dir", async () => {
    const plugin = asTestPlugin({ environment: "ssr", outputRunnableCli: true });

    plugin.configResolved(
      makeResolvedConfig({
        client: { build: { outDir: "dist/client" } },
        ssr: { build: { outDir: "dist/server" } },
      }),
    );

    const outDir = makeTempDir();

    outDirs.push(outDir);

    await plugin.writeBundle.handler.call(
      { environment: { name: "ssr" } },
      { dir: outDir },
      {
        entry: {
          type: "chunk",
          isEntry: true,
          fileName: "server.js",
          facadeModuleId: "\0virtual:server",
        },
      },
    );

    const cli = readFileSync(`${outDir}/cli.js`, "utf8");

    expect(cli.startsWith("#!/usr/bin/env node\n")).toBe(true);
    expect(cli).toContain('import entry from "./server.js"');
    expect(cli).toContain('new URL("../client", import.meta.url)');
  });

  it("picks the framework server build among multiple entries and warns when it cannot", async () => {
    const { logger, warnings } = makeLogger();

    const plugin = asTestPlugin({ environment: "ssr", outputRunnableCli: true });

    plugin.configResolved(
      makeResolvedConfig(
        {
          client: { build: { outDir: "dist/client" } },
          ssr: {
            build: {
              outDir: "dist/server",
              rolldownOptions: { input: { index: "virtual:server" } },
            },
          },
        },
        logger,
      ),
    );

    const bundle = {
      server: {
        type: "chunk",
        isEntry: true,
        fileName: "server.js",
        facadeModuleId: "\0virtual:server",
      },
      adapter: {
        type: "chunk",
        isEntry: true,
        fileName: "adapter.js",
        facadeModuleId: "\0virtual:adapter",
      },
    };

    const outDir = makeTempDir();

    outDirs.push(outDir);

    await plugin.writeBundle.handler.call(
      { environment: { name: "ssr" } },
      { dir: outDir },
      bundle,
    );

    expect(readFileSync(`${outDir}/cli.js`, "utf8")).toContain('import entry from "./server.js"');

    // A config whose input matches neither entry: warning, no CLI written.
    const ambiguous = asTestPlugin({ environment: "ssr", outputRunnableCli: true });

    ambiguous.configResolved(
      makeResolvedConfig(
        {
          ssr: {
            build: {
              outDir: "dist/server",
              rolldownOptions: { input: { index: "virtual:gone" } },
            },
          },
        },
        logger,
      ),
    );

    const outDir2 = makeTempDir();

    outDirs.push(outDir2);

    await ambiguous.writeBundle.handler.call(
      { environment: { name: "ssr" } },
      { dir: outDir2 },
      bundle,
    );

    expect(existsSync(`${outDir2}/cli.js`)).toBe(false);
    expect(warnings.some((message) => /multiple build entries/.test(message))).toBe(true);
  });

  it("does nothing for environments it does not own", async () => {
    const plugin = asTestPlugin({ environment: "ssr", outputRunnableCli: true });

    plugin.configResolved(makeResolvedConfig({}));

    const outDir = makeTempDir();

    outDirs.push(outDir);

    await plugin.writeBundle.handler.call(
      { environment: { name: "client" } },
      { dir: outDir },
      {
        entry: { type: "chunk", isEntry: true, fileName: "index.js" },
      },
    );

    expect(existsSync(`${outDir}/cli.js`)).toBe(false);
  });
});

describe("backend CLI static exclusion", () => {
  it("bakes no static middleware even though a default client environment exists", async () => {
    // Backend-only projects get a `client` environment in the resolved config
    // whose output is never built; baking it would point the static
    // middleware at a wrong directory. Framework mode only.
    const plugin = asTestPlugin({ entry: "./src/index.ts" });

    plugin.configResolved(
      makeResolvedConfig({
        client: { build: { outDir: "dist" } },
        server: { build: { outDir: "dist/server" } },
      }),
    );

    const cli = await plugin.load.handler.call(
      { environment: { name: "server" } },
      resolvedVirtualServerId,
    );

    expect(cli.startsWith("#!/usr/bin/env node\n")).toBe(true);
    expect(cli).not.toContain("srvx/static");
    expect(cli).not.toContain("clientDir");
  });
});

describe("build-time shape check probe", () => {
  it("never clobbers or leaks an environment named like the probe", async () => {
    // A user may legitimately define an environment with the probe's name.
    // The validation must pick an unused key instead of overwriting it, and
    // must remove its own key again even when the probe cannot run (there is
    // no real server here, so the check takes its documented skip path).
    const { logger, warnings } = makeLogger();

    const plugin = asTestPlugin({ entry: "./src/index.ts", serverType: "node" });

    const userProbeEnv = { build: { outDir: "dist/user-probe" } };

    const resolved = makeResolvedConfig(
      {
        server: { build: { outDir: "dist/server" } },
        __vite_plugin_node_env_probe: userProbeEnv,
      },
      logger,
    );

    plugin.configResolved(resolved);

    await plugin.buildStart();

    // The user's environment survived untouched.
    expect(resolved.environments.__vite_plugin_node_env_probe).toBe(userProbeEnv);

    // No probe key leaked behind it.
    expect(Object.keys(resolved.environments)).toEqual(["server", "__vite_plugin_node_env_probe"]);

    // And the skip path reported itself rather than throwing.
    expect(warnings.some((message) => /Skipped the build-time shape check/.test(message))).toBe(
      true,
    );
  });
});
