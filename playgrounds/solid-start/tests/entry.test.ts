import { describe, expect, it } from "vite-plus/test";
import entry from "../dist/server/entry-server.js";

/**
 * The built server entry is what the emitted CLI and any custom runner
 * drive with a web Request. The pristine artifact as a real process loads
 * it is covered by the CLI spawn test.
 */
describe("built fetch entrypoint", () => {
  it("serves SSR from dist/server/entry-server.js", async () => {
    expect(typeof entry.fetch).toBe("function");

    const home = await entry.fetch(new Request("http://localhost/"));

    expect(home.status).toBe(200);
    expect(home.headers.get("content-type")).toContain("text/html");

    const html = await home.text();

    expect(html).toContain("<!DOCTYPE html>");
  });
});
