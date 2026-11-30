import type { MessagePort, Transferable } from "node:worker_threads";
import { EvaluatedModules, type ModuleRunner } from "vite/module-runner";

/**
 * RPC protocol between the Vite main process and the Node worker.
 *
 * The worker owns the {@link ModuleRunner} that evaluates modules. The
 * main process (usually a framework plugin's dev middleware) drives it via
 * `environment.runner.import()`, which proxies through this protocol:
 * module imports are performed by the worker and their exports are
 * described back to the main process, where exported functions become
 * callable stubs and calls are dispatched back into the worker.
 *
 * Values crossing the boundary are deep-walked: functions become callable
 * references (in both directions), `Request`/`Response` objects are
 * serialized with buffered bodies, symbols are converted into markers
 * (registered symbols keep their identity), plain objects/arrays are
 * walked, and everything else must be structured-cloneable.
 *
 * The protocol runs on a dedicated `MessagePort`, separate from the hot
 * channel (module fetching/HMR) and the backend request channel.
 */

export type RpcSide = "main" | "worker";

const FN_KIND = "__vite-plugin-node-env:fn";
const REQUEST_KIND = "__vite-plugin-node-env:request";
const RESPONSE_KIND = "__vite-plugin-node-env:response";
const SYMBOL_KIND = "__vite-plugin-node-env:symbol";
const HEADERS_KIND = "__vite-plugin-node-env:headers";

const CIRCULAR_ERROR =
  "vite-plugin-node-env: circular value cannot cross the worker boundary (wrap it in a function export instead)";

export interface RpcSerializedError {
  name: string;
  message: string;
  stack?: string;
}

interface RpcReadyMessage {
  type: "ready";
}

interface RpcImportMessage {
  type: "import";
  /** The side that initiated the request. */
  from: RpcSide;
  id: number;
  moduleId: string;
}

interface RpcCallMessage {
  type: "call";
  from: RpcSide;
  id: number;
  /** Reference to a function provided by the receiving side. */
  ref: number;
  args: unknown[];
}

interface RpcResultMessage {
  type: "result";
  from: RpcSide;
  id: number;
  value: unknown;
}

interface RpcErrorMessage {
  type: "error";
  from: RpcSide;
  id: number;
  error: RpcSerializedError;
}

export type RpcMessage =
  | RpcReadyMessage
  | RpcImportMessage
  | RpcCallMessage
  | RpcResultMessage
  | RpcErrorMessage;

interface FnMarker {
  kind: typeof FN_KIND;
  ref: number;
}

interface RequestMarker {
  kind: typeof REQUEST_KIND;
  method: string;
  url: string;
  headers: [string, string][];
  body?: ArrayBuffer;
}

interface ResponseMarker {
  kind: typeof RESPONSE_KIND;
  status: number;
  statusText: string;
  headers: [string, string][];
  body?: ArrayBuffer;
}

interface SymbolMarker {
  kind: typeof SYMBOL_KIND;
  /** The symbol's description (for registered symbols, also its registry key). */
  description?: string;
  /** Set when the symbol came from the cross-realm symbol registry. */
  registered: boolean;
}

interface HeadersMarker {
  kind: typeof HEADERS_KIND;
  headers: [string, string][];
}

type RpcMarker = FnMarker | RequestMarker | ResponseMarker | SymbolMarker | HeadersMarker;

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

export function serializeError(error: unknown): RpcSerializedError {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return {
    name: "Error",
    message: String(error),
  };
}

export function reconstructError(error: RpcSerializedError): Error {
  const result = new Error(error.message);

  result.name = error.name;

  if (error.stack) {
    result.stack = error.stack;
  }

  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/**
 * Builtins the structured clone algorithm handles natively.
 *
 * These must be passed through untouched: walking them as plain objects would
 * destroy them (a `Date` would arrive as `{}`, a `Map` as `{}`, and so on).
 * Every other object is walked, so functions nested inside it are converted to
 * callable references instead of reaching `postMessage` and raising
 * `DataCloneError`.
 *
 * `Headers` is deliberately absent: Node's structured clone rejects it, so it
 * is serialized as a marker instead. `ReadableStream` is also absent — it is
 * transferred via the postMessage transfer list rather than cloned.
 *
 * A function held inside a `Map`/`Set` still cannot cross the boundary; that
 * is a known limitation rather than a silent failure.
 */
function isNativeCloneable(value: object): boolean {
  return (
    value instanceof Date ||
    value instanceof RegExp ||
    value instanceof URL ||
    value instanceof URLSearchParams ||
    value instanceof Map ||
    value instanceof Set ||
    value instanceof ArrayBuffer ||
    value instanceof DataView ||
    ArrayBuffer.isView(value) ||
    value instanceof Error ||
    (typeof Blob !== "undefined" && value instanceof Blob)
  );
}

export class RpcPeer {
  readonly port: MessagePort;
  readonly side: RpcSide;

  /**
   * Set by the worker side to handle `import` requests coming from the main
   * process. Points at the worker's `ModuleRunner.import`.
   */
  onImport?: (moduleId: string) => Promise<unknown>;

  private provided = new Map<number, Function>();
  private pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
    }
  >();
  private preparingCalls = new Set<(error: Error) => void>();

  private nextRefId = 0;
  private nextRequestId = 0;

  private resolveReady!: () => void;
  private rejectReady!: (error: Error) => void;

  readonly ready: Promise<void> = new Promise<void>((resolve, reject) => {
    this.resolveReady = resolve;
    this.rejectReady = reject;
  });

  private closed = false;

  constructor(port: MessagePort, side: RpcSide) {
    this.port = port;
    this.side = side;

    port.on("message", (message: RpcMessage) => {
      this.handle(message);
    });

    // The other side closing the channel (worker exit, dev server shutdown)
    // settles everything still in flight here. No-op after this side's own
    // close()/destroy(): those set `closed` before calling `port.close()`,
    // so the event they trigger cannot double-settle.
    port.on("close", () => {
      if (this.closed) {
        return;
      }

      this.closed = true;

      const error = new Error(
        "vite-plugin-node-env: the worker RPC channel was closed by the other side",
      );

      this.rejectReady(error);
      this.settlePending(error);
    });
  }

  /**
   * Start receiving messages and (on the worker side) announce readiness.
   *
   * The worker is ready as soon as it starts listening, so it resolves its own
   * `ready` promise locally. The main side resolves it when the worker's
   * announcement arrives.
   */
  start(): void {
    this.port.start();

    if (this.side === "worker") {
      this.resolveReady();
      this.port.postMessage({ type: "ready" } satisfies RpcReadyMessage);
    }
  }

  isClosed(): boolean {
    return this.closed;
  }

  /**
   * Reject everything in-flight. Used when the worker dies or the dev
   * server shuts down.
   */
  destroy(error: Error): void {
    if (this.closed) {
      return;
    }

    this.closed = true;

    this.rejectReady(error);
    this.settlePending(error);

    this.port.close();
  }

  close(): void {
    if (this.closed) {
      return;
    }

    this.closed = true;

    this.resolveReady();

    // The peer will never answer what is still in flight, and a later
    // destroy() cannot settle it: `closed` is already set. Settle it here.
    this.settlePending(
      new Error(
        "vite-plugin-node-env: the worker RPC channel was closed while a request was in flight",
      ),
    );

    this.port.close();
  }

  private settlePending(error: Error): void {
    for (const reject of this.preparingCalls) {
      reject(this.closedChannelError("call"));
    }

    this.preparingCalls.clear();

    for (const { reject } of this.pending.values()) {
      reject(error);
    }

    this.pending.clear();
  }

  /**
   * Import a module in the worker and get back its (proxied) exports.
   */
  async importModule<T = unknown>(moduleId: string): Promise<T> {
    await this.ready;

    const value = await this.send({ type: "import", moduleId });

    return this.hydrate(value) as T;
  }

  /**
   * Call a function provided by the other side.
   */
  async call(ref: number, args: unknown[]): Promise<unknown> {
    await this.ready;

    if (this.closed) {
      throw this.closedChannelError("call");
    }

    let rejectOnClose!: (error: Error) => void;
    const closed = new Promise<never>((_, reject) => {
      rejectOnClose = reject;
      this.preparingCalls.add(reject);
    });
    const operation = (async () => {
      const serializedArgs: unknown[] = [];
      const transfer: Transferable[] = [];

      try {
        for (const arg of args) {
          serializedArgs.push(await this.serialize(arg, new Set(), transfer));

          if (this.closed) {
            throw this.closedChannelError("call");
          }
        }
      } finally {
        // Once sent, the pending request owns settlement and its close error.
        this.preparingCalls.delete(rejectOnClose);
      }

      const value = await this.send({ type: "call", ref, args: serializedArgs }, transfer);

      return this.hydrate(value);
    })();

    return Promise.race([operation, closed]);
  }

  private closedChannelError(type: RpcImportMessage["type"] | RpcCallMessage["type"]): TypeError {
    return new TypeError(
      `vite-plugin-node-env: could not send a ${type} request, the RPC channel is closed`,
    );
  }

  private send(
    message: DistributiveOmit<RpcImportMessage | RpcCallMessage, "from" | "id">,
    transfer: Transferable[] = [],
  ): Promise<unknown> {
    const id = ++this.nextRequestId;

    return new Promise<unknown>((resolve, reject) => {
      // Reject before registering: after a close()/destroy() no new request
      // may park itself in `pending`, where nothing would ever settle it.
      if (this.closed) {
        reject(this.closedChannelError(message.type));

        return;
      }

      this.pending.set(id, { resolve, reject });

      const payload = { ...message, from: this.side, id } as RpcMessage;

      try {
        this.port.postMessage(payload, transfer);
      } catch (error) {
        this.pending.delete(id);

        reject(
          new TypeError(
            `vite-plugin-node-env: could not send a ${message.type} request across the worker boundary: ` +
              `${(error as Error).message}. ` +
              `Functions are passed as callable references, but values the structured clone algorithm cannot ` +
              `handle (for example a function stored inside a Map, Set, or typed array) cannot cross.`,
            { cause: error },
          ),
        );
      }
    });
  }

  private handle(message: RpcMessage): void {
    if (typeof message !== "object" || message === null) {
      return;
    }

    switch (message.type) {
      case "ready": {
        this.resolveReady();
        return;
      }

      case "result":
      case "error": {
        // Only results for requests initiated by this side.
        if (message.from !== this.side) {
          return;
        }

        const pending = this.pending.get(message.id);

        if (!pending) {
          return;
        }

        this.pending.delete(message.id);

        if (message.type === "error") {
          pending.reject(reconstructError(message.error));
        } else {
          pending.resolve(message.value);
        }

        return;
      }

      case "call": {
        if (message.from === this.side) {
          return;
        }

        void this.handleCall(message);
        return;
      }

      case "import": {
        if (this.onImport) {
          void this.handleImport(message);
        }

        return;
      }
    }
  }

  private async handleCall(message: RpcCallMessage): Promise<void> {
    const fn = this.provided.get(message.ref);

    if (!fn) {
      this.respondError(message, new TypeError(`Unknown function reference ${message.ref}`));
      return;
    }

    try {
      const args = message.args.map((arg) => this.hydrate(arg));

      const result = await fn(...args);

      const transfer: Transferable[] = [];
      const value = await this.serialize(result, new Set(), transfer);

      this.port.postMessage(
        {
          type: "result",
          from: message.from,
          id: message.id,
          value,
        } satisfies RpcResultMessage,
        transfer,
      );
    } catch (error) {
      this.respondError(message, error);
    }
  }

  private async handleImport(message: RpcImportMessage): Promise<void> {
    try {
      const module = await this.onImport!(message.moduleId);

      const transfer: Transferable[] = [];
      const value = await this.serialize(module, new Set(), transfer);

      this.port.postMessage(
        {
          type: "result",
          from: message.from,
          id: message.id,
          value,
        } satisfies RpcResultMessage,
        transfer,
      );
    } catch (error) {
      this.respondError(message, error);
    }
  }

  private respondError(message: RpcImportMessage | RpcCallMessage, error: unknown): void {
    this.port.postMessage({
      type: "error",
      from: message.from,
      id: message.id,
      error: serializeError(error),
    } satisfies RpcErrorMessage);
  }

  private async serialize(
    value: unknown,
    seen: Set<object> = new Set(),
    transfer: Transferable[] = [],
  ): Promise<unknown> {
    if (typeof value === "function") {
      const ref = ++this.nextRefId;

      this.provided.set(ref, value);

      return { kind: FN_KIND, ref } satisfies FnMarker;
    }

    // Symbols cannot cross via the structured clone algorithm, so they are
    // converted into markers. Registered symbols (created with `Symbol.for`)
    // keep their identity on the other side; plain symbols are recreated from
    // their description and are therefore equal only by description. React's
    // element `$$typeof`, the main consumer here, is a registered symbol.
    if (typeof value === "symbol") {
      const registeredKey = Symbol.keyFor(value);

      return {
        kind: SYMBOL_KIND,
        description: value.description ?? undefined,
        registered: registeredKey !== undefined,
      } satisfies SymbolMarker;
    }

    if (typeof value !== "object" || value === null) {
      return value;
    }

    if (value instanceof Request) {
      return {
        kind: REQUEST_KIND,
        method: value.method,
        url: value.url,
        headers: [...value.headers] as [string, string][],
        body: value.body !== null ? await value.arrayBuffer() : undefined,
      } satisfies RequestMarker;
    }

    if (value instanceof Response) {
      return {
        kind: RESPONSE_KIND,
        status: value.status,
        statusText: value.statusText,
        headers: [...value.headers] as [string, string][],
        body: value.body !== null ? await value.arrayBuffer() : undefined,
      } satisfies ResponseMarker;
    }

    // Node's structured clone algorithm rejects `Headers` (unlike browsers),
    // so they are converted into plain entries and rebuilt on the other side.
    if (value instanceof Headers) {
      return {
        kind: HEADERS_KIND,
        headers: [...value] as [string, string][],
      } satisfies HeadersMarker;
    }

    // Streams cannot be cloned, only transferred. They are kept in the payload
    // as-is and listed for transfer, so the other side receives a live stream
    // rather than a drained shell. Everything else must be serializable.
    if (typeof ReadableStream !== "undefined" && value instanceof ReadableStream) {
      transfer.push(value);

      return value;
    }

    if (Array.isArray(value)) {
      if (seen.has(value)) {
        throw new Error(CIRCULAR_ERROR);
      }

      // Each branch tracks its own ancestor path so shared (non-circular)
      // references are still serialized.
      const tracked = new Set(seen);

      tracked.add(value);

      const out: unknown[] = [];

      for (const item of value) {
        out.push(await this.serialize(item, tracked, transfer));
      }

      return out;
    }

    if (isNativeCloneable(value)) {
      return value;
    }

    if (isPlainObject(value) || typeof value === "object") {
      if (seen.has(value as object)) {
        throw new Error(CIRCULAR_ERROR);
      }

      const tracked = new Set(seen);

      tracked.add(value);

      // Class instances are walked too and rebuilt as plain objects. The
      // structured clone algorithm would drop the prototype anyway, so this
      // matches existing behaviour while additionally converting any nested
      // functions into callable references.
      const out: Record<string, unknown> = {};

      for (const [key, item] of Object.entries(value)) {
        out[key] = await this.serialize(item, tracked, transfer);
      }

      return out;
    }

    return value;
  }

  private hydrate(value: unknown): unknown {
    if (typeof value !== "object" || value === null) {
      return value;
    }

    const marker = this.hydrateMarker(value);

    if (marker !== undefined) {
      return marker;
    }

    // A stream that was transferred arrives as a live `ReadableStream`; walk
    // the object would drain it into an empty shell.
    if (typeof ReadableStream !== "undefined" && value instanceof ReadableStream) {
      return value;
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.hydrate(item));
    }

    if (isPlainObject(value) || typeof value === "object") {
      const out: Record<string, unknown> = {};

      for (const [key, item] of Object.entries(value)) {
        out[key] = this.hydrate(item);
      }

      return out;
    }

    return value;
  }

  /**
   * Reconstructs a marker (function stub, `Request`, `Response`) or returns
   * `undefined` when the value is not a marker.
   */
  private hydrateMarker(value: object): unknown {
    const marker = value as RpcMarker;

    switch (marker.kind) {
      case FN_KIND: {
        if (typeof marker.ref !== "number") {
          return undefined;
        }

        const { ref } = marker;

        return (...args: unknown[]) => this.call(ref, args);
      }

      case REQUEST_KIND: {
        const { method, url, headers, body } = marker;

        return new Request(url, {
          method,
          headers: new Headers(headers),
          ...(body !== undefined ? { body, duplex: "half" } : {}),
        });
      }

      case RESPONSE_KIND: {
        const { status, statusText, headers, body } = marker;

        return new Response(body, {
          status,
          statusText,
          headers: new Headers(headers),
        });
      }

      case SYMBOL_KIND: {
        const { description, registered } = marker as SymbolMarker;

        return registered ? Symbol.for(description ?? "") : Symbol(description);
      }

      case HEADERS_KIND: {
        const { headers } = marker as HeadersMarker;

        return new Headers(headers);
      }
    }

    return undefined;
  }
}

/**
 * A `ModuleRunner` whose module evaluation happens inside the Node worker.
 * Used by the runtime-provider mode so framework dev middleware can drive
 * server-side rendering through `environment.runner.import()`.
 */
export class WorkerProxyModuleRunner {
  readonly evaluatedModules: EvaluatedModules = new EvaluatedModules();

  private readonly peer: RpcPeer;

  constructor(peer: RpcPeer) {
    this.peer = peer;
  }

  import<T = unknown>(url: string): Promise<T> {
    return this.peer.importModule<T>(url);
  }

  // The evaluated module cache lives inside the worker's own ModuleRunner.
  clearCache(): void {}

  async close(): Promise<void> {
    this.peer.close();
  }

  isClosed(): boolean {
    return this.peer.isClosed();
  }
}

export function createWorkerProxyModuleRunner(peer: RpcPeer): ModuleRunner {
  return new WorkerProxyModuleRunner(peer) as unknown as ModuleRunner;
}
