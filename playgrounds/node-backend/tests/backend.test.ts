import { describe, expect, it } from "vite-plus/test";
import { freePort, spawnCli, waitForServer } from "./utils.ts";

/**
 * The built entry is exercised through the CLI child process rather than an
 * in-process import: vitest's module runner would evaluate the bundle (and
 * its CJS dependencies, e.g. Express) through its own transform pipeline.
 * The spawn is the real user path anyway.
 */
describe("runnable CLI", () => {
  it("serves the built Express backend", { timeout: 30_000 }, async () => {
    const port = await freePort();

    const child = spawnCli("dist/server/cli.js", port);

    try {
      const home = await waitForServer(`http://127.0.0.1:${port}/`, 20_000);

      expect(home.status).toBe(200);
      expect(await home.text()).toContain("It works!");

      const nope = await fetch(`http://127.0.0.1:${port}/nope`);

      // Express's own finalhandler must stay in charge: the two-argument
      // wrapper around the Node handler exists for exactly this.
      expect(nope.status).toBe(404);
      expect(await nope.text()).toContain("Cannot GET /nope");
    } finally {
      child.kill();
    }
  });
});
