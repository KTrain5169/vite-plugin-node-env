import { afterEach, describe, expect, it } from "vite-plus/test";
import { createPeerPool } from "./utils.ts";

const pool = createPeerPool();

afterEach(() => {
  pool.disposeAll();
});

describe("RpcPeer", () => {
  it("runs module imports and function calls across the boundary", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      add: (a: number, b: number) => a + b,
    });

    // Hydrated stubs always resolve through the RPC round trip, so their
    // observable type is a Promise even when the worker-side function runs
    // synchronously.
    const mod = await main.importModule<{
      add: (a: number, b: number) => Promise<number>;
    }>("virtual:mod");

    expect(await mod.add(20, 22)).toBe(42);
  });

  it("passes functions from this side to callable references on the other side", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      apply: (fn: (n: number) => number) => fn(41),
    });

    const mod = await main.importModule<{
      apply: (fn: (n: number) => number) => Promise<number>;
    }>("m");

    // `apply` runs in the worker peer's context; the argument crosses back
    // here as a callable reference.
    expect(await mod.apply((n) => n + 1)).toBe(42);
  });

  it("keeps registered symbol identity across the boundary", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      reactElement: Symbol.for("react.transitional.element"),
    });

    const mod = await main.importModule<{ reactElement: symbol }>("m");

    expect(mod.reactElement).toBe(Symbol.for("react.transitional.element"));
  });

  it("round-trips anonymous symbols by description", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      marker: Symbol("test-marker"),
    });

    const mod = await main.importModule<{ marker: symbol }>("m");

    expect(typeof mod.marker).toBe("symbol");
    expect(mod.marker.description).toBe("test-marker");
  });

  it("crosses Headers as a marker and rebuilds them (Node's clone rejects Headers)", async () => {
    expect(() => structuredClone(new Headers({ a: "1" }))).toThrow();

    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      headers: new Headers([
        ["a", "1"],
        ["b", "2"],
      ]),
    });

    const mod = await main.importModule<{ headers: Headers }>("m");

    expect(mod.headers).toBeInstanceOf(Headers);
    expect(mod.headers.get("a")).toBe("1");
    expect(mod.headers.get("b")).toBe("2");
  });

  it("transfers streams in both directions instead of draining them", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      read: async (stream: ReadableStream) => {
        const reader = stream.getReader();
        const first = await reader.read();

        return first.value !== undefined ? new TextDecoder().decode(first.value) : null;
      },
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("from-worker"));
          controller.close();
        },
      }),
    });

    const mod = await main.importModule<{
      read: (stream: ReadableStream) => Promise<string | null>;
      stream: ReadableStream;
    }>("m");

    // main -> worker
    const outgoing = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("from-main"));
        controller.close();
      },
    });

    expect(await mod.read(outgoing)).toBe("from-main");

    // worker -> main
    const reader = mod.stream.getReader();
    const chunk = await reader.read();

    expect(chunk.value && new TextDecoder().decode(chunk.value)).toBe("from-worker");
  });

  it("serializes requests and responses with buffered bodies", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      echo: async (request: Request) => new Response(await request.text(), { status: 201 }),
    });

    const mod = await main.importModule<{ echo: (request: Request) => Promise<Response> }>("m");

    const res = await mod.echo(
      new Request("http://localhost/echo", { method: "POST", body: "ping" }),
    );

    expect(res.status).toBe(201);
    expect(await res.text()).toBe("ping");
  });

  it("rejects circular values with the plugin's explanation", async () => {
    const { main, worker } = pool.create();

    const circular: Record<string, unknown> = {};
    circular.self = circular;

    worker.onImport = async () => ({
      circular,
    });

    const mod = main.importModule<Record<string, unknown>>("m");

    await expect(mod).rejects.toThrow(/circular value cannot cross the worker boundary/);
  });

  it("wraps uncloneable payloads in an actionable TypeError", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      // A function held inside a Map is the documented limitation: the Map is
      // passed through raw and postMessage rejects it.
      roundTrip: (value: unknown) => value,
    });

    const mod = await main.importModule<{ roundTrip: (value: unknown) => unknown }>("m");

    const fnInMap = new Map([["cb", () => {}]]);

    await expect(mod.roundTrip(fnInMap)).rejects.toThrow(
      /could not send a call request across the worker boundary/,
    );
  });

  it("rejects in-flight requests when destroyed", async () => {
    const { main, worker } = pool.create();

    // Signal when the import request has actually reached the worker.
    // Destroying before that would race the ready handshake and reject via
    // `ready` instead of exercising the pending-request rejection path.
    let importArrived!: () => void;
    const arrived = new Promise<void>((resolve) => {
      importArrived = resolve;
    });

    worker.onImport = async () => {
      importArrived();

      await new Promise(() => {});

      return {};
    };

    const pending = main.importModule("m");

    await arrived;

    main.destroy(new Error("worker died"));

    await expect(pending).rejects.toThrow(/worker died/);
  });

  it("settles in-flight requests on a graceful close", async () => {
    const { main, worker } = pool.create();

    let importArrived!: () => void;
    const arrived = new Promise<void>((resolve) => {
      importArrived = resolve;
    });

    worker.onImport = async () => {
      importArrived();

      await new Promise(() => {});

      return {};
    };

    const pending = main.importModule("m");

    await arrived;

    // The graceful close must settle what is in flight itself: a later
    // destroy() cannot, because `closed` is already set.
    main.close();

    await expect(pending).rejects.toThrow(/channel was closed while a request was in flight/);
  });

  it("settles in-flight requests when the other side closes the channel", async () => {
    const { main, worker } = pool.create();

    let importArrived!: () => void;
    const arrived = new Promise<void>((resolve) => {
      importArrived = resolve;
    });

    worker.onImport = async () => {
      importArrived();

      await new Promise(() => {});

      return {};
    };

    const pending = main.importModule("m");

    await arrived;

    // The worker side vanishing surfaces as this port's close event.
    worker.close();

    await expect(pending).rejects.toThrow(/channel was closed by the other side/);
  });

  it("keeps the first settlement when destroy follows a close", async () => {
    const { main, worker } = pool.create();

    let importArrived!: () => void;
    const arrived = new Promise<void>((resolve) => {
      importArrived = resolve;
    });

    worker.onImport = async () => {
      importArrived();

      await new Promise(() => {});

      return {};
    };

    const pending = main.importModule("m");

    await arrived;

    main.close();
    main.destroy(new Error("worker died"));

    // Settled once, by the close: the rejection carries the close's error,
    // not the destroy's.
    await expect(pending).rejects.toThrow(/channel was closed while a request was in flight/);
  });

  it.each(["close", "destroy", "remote close"] as const)(
    "rejects a call still buffering its arguments on %s",
    async (shutdown) => {
      const { main, worker } = pool.create();

      worker.onImport = async () => ({ echo: (response: Response) => response });
      const mod = await main.importModule<{ echo: (response: Response) => Promise<Response> }>("m");

      let startReading!: () => void;
      const reading = new Promise<void>((resolve) => {
        startReading = resolve;
      });
      let body!: ReadableStreamDefaultController<Uint8Array>;
      const response = new Response(
        new ReadableStream<Uint8Array>(
          {
            start(controller) {
              body = controller;
            },
            pull() {
              startReading();
            },
          },
          { highWaterMark: 0 },
        ),
      );

      const rejected = expect(mod.echo(response)).rejects.toThrow(
        new TypeError(
          "vite-plugin-node-env: could not send a call request, the RPC channel is closed",
        ),
      );

      // Wait for serialization to start and keep the body open until the call rejects.
      await reading;
      try {
        if (shutdown === "close") {
          main.close();
        } else if (shutdown === "destroy") {
          main.destroy(new Error("worker died"));
        } else {
          worker.close();
        }

        await rejected;
      } finally {
        body.close();
      }
    },
  );

  it("rejects calls made after the peer is closed", async () => {
    const { main, worker } = pool.create();

    worker.onImport = async () => ({
      ping: () => "pong",
    });

    const mod = await main.importModule<{ ping: () => Promise<string> }>("m");

    main.close();

    // A stub captured before closing must not park an unsettled request in
    // `pending`: the channel guard rejects it outright.
    await expect(mod.ping()).rejects.toThrow(/RPC channel is closed/);
  });
});
