import { describe, expect, it } from "vite-plus/test";
import adapter from "../app/cli-entry.ts";

/**
 * React Router's server build does not default-export a fetch handler, so
 * the emitted CLI serves the adapter module instead. This exercises the
 * adapter (and through it, the built server build) directly with a web
 * Request — the same contract `react-router-serve` and the CLI rely on. The
 * pristine artifact as a real process loads it is covered by the CLI spawn
 * test.
 */
describe("built fetch entrypoint", () => {
  it("serves SSR through the adapter over build/server/index.js", async () => {
    expect(typeof adapter.fetch).toBe("function");

    const home = await adapter.fetch(new Request("http://localhost/"));

    expect(home.status).toBe(200);
    expect(home.headers.get("content-type")).toContain("text/html");
  });
});
