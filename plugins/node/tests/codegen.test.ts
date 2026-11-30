import { describe, expect, it } from "vite-plus/test";
import { join, resolve } from "node:path";
import {
  findFrameworkServerBuild,
  getBuildCode,
  getDevCode,
  normalizeServerBuildId,
  serverCliCode,
} from "../src/index.ts";

describe("serverCliCode", () => {
  it("puts the shebang at byte zero", () => {
    const code = serverCliCode("web", "./server.js");

    expect(code.startsWith("#!/usr/bin/env node\n")).toBe(true);
    expect(code.charCodeAt(0)).toBe("#".charCodeAt(0));
  });

  it("imports the given entry source", () => {
    const code = serverCliCode("web", "./server.js");

    expect(code).toContain('import entry from "./server.js"');
  });

  it("serves entry.fetch for web handlers and the entry itself for node handlers", () => {
    // The web form calls through the entry object so method-style adapters
    // keep their receiver (`this`): a detached `entry.fetch` would lose it.
    expect(serverCliCode("web", "./s.js")).toContain(
      "const fetch = (request) => entry.fetch(request)",
    );
    expect(serverCliCode("node", "./s.js")).toContain("const fetch = entry");
  });

  it("emits the static section only when client options are given", () => {
    const without = serverCliCode("web", "./s.js");

    expect(without).not.toContain("srvx/static");
    expect(without).toContain("const middleware = [loggerMiddleware()]");

    const withStatic = serverCliCode("web", "./s.js", { clientDir: "../client", base: "/" });

    expect(withStatic).toContain('import { staticMiddleware } from "srvx/static"');
    expect(withStatic).toContain('new URL("../client", import.meta.url)');
    expect(withStatic).toContain("const middleware = [loggerMiddleware()]");
  });

  it("wraps the static middleware with a base stripper for non-root bases", () => {
    const code = serverCliCode("web", "./s.js", { clientDir: "../client", base: "/app/" });

    expect(code).toContain("url.pathname.startsWith(");
    expect(code).toContain(".slice(");
  });
});

describe("getBuildCode", () => {
  it("wraps node handlers with a two-argument function so finalhandlers stay in charge", () => {
    // Regression: srvx treats a third "next" argument as Connect middleware
    // and ends the response itself, turning Express's 404 into an empty 200.
    // The two-argument wrapper matches http.createServer(handler).
    const code = getBuildCode("./entry.ts", "node");

    expect(code).toContain("toFetchHandler((req, res) => handler(req, res))");
    expect(code).not.toMatch(/toFetchHandler\(handler\)/);
  });

  it("re-exports web handlers untouched", () => {
    const code = getBuildCode("./entry.ts", "web");

    expect(code).toContain('export { default } from "./entry.ts"');
    expect(code).not.toContain("srvx");
  });
});

describe("getDevCode", () => {
  it("uses the same two-argument wrapper for node handlers in dev", () => {
    const code = getDevCode("./entry.ts", "/src/entry.ts", "node", { entry: "./entry.ts" });

    expect(code).toContain("fetchNodeHandler((req, res) => current(req, res), request)");
  });

  it("calls fetch directly for web handlers", () => {
    const code = getDevCode("./entry.ts", "/src/entry.ts", "web", { entry: "./entry.ts" });

    expect(code).toContain("return current.fetch(request)");
    expect(code).not.toContain("fetchNodeHandler");
  });
});

describe("normalizeServerBuildId", () => {
  it("keeps virtual ids untouched", () => {
    expect(normalizeServerBuildId("virtual:react-router/server-build", "/root")).toBe(
      "virtual:react-router/server-build",
    );
  });

  it("keeps absolute paths as-is", () => {
    const absolute = resolve("test-root", "app", "entry.ts");

    expect(normalizeServerBuildId(absolute, resolve("root"))).toBe(absolute);
  });

  it("resolves relative ids against the root", () => {
    const root = resolve("test-root");

    expect(normalizeServerBuildId("app/entry.ts", root)).toBe(join(root, "app", "entry.ts"));
  });
});

describe("findFrameworkServerBuild", () => {
  it("returns the sole string input", () => {
    expect(findFrameworkServerBuild("virtual:server", "/root")).toBe("virtual:server");
  });

  it("skips the plugin's own cli key and takes the first other entry", () => {
    expect(findFrameworkServerBuild({ cli: "ours", index: "virtual:server" }, "/root")).toBe(
      "virtual:server",
    );
  });

  it("returns undefined for missing or array inputs", () => {
    expect(findFrameworkServerBuild(undefined, "/root")).toBeUndefined();
    expect(findFrameworkServerBuild(["a", "b"], "/root")).toBeUndefined();
  });
});
