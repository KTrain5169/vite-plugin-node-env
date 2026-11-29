import { describe, expect, it } from "vite-plus/test";
// @ts-expect-error — generated build artifact has no type declarations
import app from "../dist/server/index.js";

/**
 * The generated build entry re-exports the app itself, so the contract is
 * Hono's fetch: the same interface the CLI and any custom runner use.
 */
describe("built fetch entrypoint", () => {
  it("serves routes through the exported Hono app from dist/server/index.js", async () => {
    expect(typeof app.fetch).toBe("function");

    const home = await app.fetch(new Request("http://localhost/"));

    expect(home.status).toBe(200);
    expect(await home.text()).toContain("It works!");
  });
});
