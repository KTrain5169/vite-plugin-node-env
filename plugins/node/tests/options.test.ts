import { describe, expect, it } from "vite-plus/test";
import { node } from "../src/index.ts";

describe("option validation", () => {
  it("rejects the client environment", () => {
    expect(() => node({ environment: "client" })).toThrow(/must not be set to client/);
  });

  it("rejects devOnly without an entry", () => {
    expect(() => node({ devOnly: true })).toThrow(/devOnly requires opts.entry/);
  });

  it("rejects devRuntime: false in backend mode", () => {
    expect(() => node({ entry: "./src/index.ts", devRuntime: false })).toThrow(
      /devRuntime cannot be false in backend mode/,
    );
  });

  it("rejects a module id for outputRunnableCli in backend mode", () => {
    expect(() => node({ entry: "./src/index.ts", outputRunnableCli: "./adapter.ts" })).toThrow(
      /outputRunnableCli does not take a module id in backend mode/,
    );
  });
});
