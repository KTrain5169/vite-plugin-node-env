import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { firstAsset, freePort, packageRoot, spawnCli, waitForServer } from "./utils.ts";

describe("emitted CLI structure", () => {
  it("keeps the shebang at byte zero and points at the adapter module", () => {
    const cli = readFileSync(join(packageRoot, "build/server/cli.js"), "utf8");

    expect(cli.startsWith("#!/usr/bin/env node\n")).toBe(true);
    // The adapter is a plain-Node runtime module, so the import is relative
    // from the CLI to the project source.
    expect(cli).toContain('import entry from "../../app/cli-entry.ts"');
    expect(cli).toContain('new URL("../client", import.meta.url)');
  });
});

describe("runnable CLI", () => {
  it("serves SSR and client assets", { timeout: 60_000 }, async () => {
    const port = await freePort();

    const child = spawnCli("build/server/cli.js", port);

    try {
      const home = await waitForServer(`http://127.0.0.1:${port}/`, 40_000);
      const html = await home.text();

      expect(home.status).toBe(200);
      expect(home.headers.get("content-type")).toContain("text/html");

      const asset = firstAsset(html);
      expect(asset).toBeDefined();

      const assetResponse = await fetch(`http://127.0.0.1:${port}${asset}`);

      expect(assetResponse.status).toBe(200);
    } finally {
      child.kill();
    }
  });
});
