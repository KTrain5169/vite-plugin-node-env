import { describe, expect, it } from "vite-plus/test";
// @ts-expect-error — generated build artifact has no type declarations
import handler from "../dist/server/index.js";

/**
 * The generated build entry is a fetch handler wrapping the Express app
 * (srvx's toFetchHandler over the Node handler). Vitest's own module runner
 * handles the CommonJS dependency chain here — the ERR_AMBIGUOUS crash seen
 * during this suite's development belonged to the plugin's dev worker,
 * which evaluates through Vite's bare module-runner instead. The pristine
 * artifact as a real process loads it is covered by the CLI spawn test.
 */
describe("built fetch entrypoint", () => {
  it("serves routes and 404s unmatched ones from dist/server/index.js", async () => {
    expect(typeof handler).toBe("function");

    const home = await handler(new Request("http://localhost/"));

    expect(home.status).toBe(200);
    expect(await home.text()).toContain("It works!");

    const nope = await handler(new Request("http://localhost/nope"));

    // Express's own finalhandler must stay in charge: the two-argument
    // wrapper around the Node handler exists for exactly this.
    expect(nope.status).toBe(404);
    expect(await nope.text()).toContain("Cannot GET /nope");
  });
});
