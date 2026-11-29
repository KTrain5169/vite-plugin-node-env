import { describe, expect, it } from "vite-plus/test";
import { freePort, spawnCli, waitForServer } from "./utils.ts";

describe("runnable CLI", () => {
  it("serves the built Hono backend", { timeout: 30_000 }, async () => {
    const port = await freePort();

    const child = spawnCli("dist/server/cli.js", port);

    try {
      const home = await waitForServer(`http://127.0.0.1:${port}/`, 20_000);

      expect(home.status).toBe(200);
      expect(await home.text()).toContain("It works!");
    } finally {
      child.kill();
    }
  });
});
