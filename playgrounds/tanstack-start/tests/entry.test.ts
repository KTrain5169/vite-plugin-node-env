import { describe, expect, it } from "vite-plus/test";
// @ts-expect-error — generated build artifact has no type declarations
import handler from "../dist/server/server.js";

/**
 * The built server entry is what every consumer drives — TanStack's own
 * preview middleware, the emitted CLI, and any custom runner all call the
 * default export with a web Request. The pristine artifact as a real
 * process loads it is covered by the CLI spawn test.
 */
describe("built fetch entrypoint", () => {
  it("serves SSR and the API route from dist/server/server.js", async () => {
    expect(typeof handler.fetch).toBe("function");

    const home = await handler.fetch(new Request("http://localhost/"));

    expect(home.status).toBe(200);

    const html = await home.text();

    expect(html).toContain("TanStack Start");

    const api = await handler.fetch(new Request("http://localhost/api"));

    expect(api.status).toBe(200);
    expect(await api.text()).toContain("It works!");
  });
});
