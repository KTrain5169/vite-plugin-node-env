import type { WebSocketServer } from "vite";

export type ServerType = "web" | "node";

export interface PluginOptions {
  /**
   * Entry module for the backend. Must default-export a fetch-style handler
   * (see `serverType`).
   *
   * When omitted, the plugin does not run an entry of its own and instead
   * only provides the dev runtime for the configured environment. This is
   * useful with frameworks: assign the plugin to the framework's `ssr`
   * environment and the framework's dev middleware drives server-side
   * rendering through `environment.runner.import()`, with module evaluation
   * happening inside the plugin's Node worker.
   */
  entry?: string;
  environment?: string;
  serverType?: ServerType;
  external?: string[];
  /**
   * Emit a runnable Node CLI next to the environment's build output that
   * serves it (`srvx` over the built server entry).
   *
   * In framework mode (no `entry`) the CLI imports the framework's server
   * build, which is auto-discovered from the environment's build input.
   * Frameworks whose server build does not default-export a fetch-style
   * handler can instead pass a module id as a string: the module's default
   * export is what the CLI serves, which allows writing an adapter such as
   * `export default { fetch: createRequestHandler(build) }` around the
   * framework's server build.
   */
  outputRunnableCli?: boolean | string;
  /**
   * Skip all build and preview configuration for the target environment
   * (no injected build entries, no outDir, no CLI output, no preview
   * middleware). The environment's build is owned by something else, usually
   * a framework plugin (e.g. TanStack Start, SolidStart v2). The plugin
   * still provides the dev runtime and its request-handling middleware.
   *
   * Requires `entry`.
   */
  devOnly?: boolean;
  /**
   * Do not provide the dev runtime for the environment (default: provide
   * it), leaving `dev.createEnvironment` to whoever owns the environment,
   * usually the framework's own in-process dev runtime.
   *
   * Only meaningful without `entry`: some frameworks' dev middleware require
   * the environment's modules to be evaluated in the same process that drives
   * SSR (they import the server build through the environment's runner and
   * run the request handler and the render pipeline themselves), which a
   * worker-isolated runner cannot satisfy — hooks in route components would
   * run in a React instance with no active render. The plugin still
   * contributes its build-time outputs (opt-in runnable CLI via
   * `outputRunnableCli`).
   */
  devRuntime?: boolean;
}

export interface RequestMessage {
  type: "request";
  id: number;
  method: string;
  url: string;
  headers: [string, string][];
  body?: ArrayBuffer;
}

export interface ResponseMessage {
  type: "response";
  id: number;
  status: number;
  statusText: string;
  headers: [string, string][];
  body?: ArrayBuffer;
}

export interface ErrorMessage {
  type: "error";
  id: number;
  error: {
    name: string;
    message: string;
    stack?: string;
  };
}

export interface ReadyMessage {
  type: "ready";
}

export type WorkerResponse = ResponseMessage | ErrorMessage;

// Matches Vite's internal (non-exported) CreateDevEnvironmentContext shape.
export interface CreateDevEnvironmentContext {
  ws: WebSocketServer;
}

export const virtualServerId = "virtual:vite-plugin-node-env/server";
export const resolvedVirtualServerId: string = `\0${virtualServerId}`;

export const virtualModuleId = "virtual:vite-plugin-node-env/module";
export const resolvedVirtualModuleId: string = `\0${virtualModuleId}`;

export interface NodeRuntime {
  request(message: Omit<RequestMessage, "id" | "type">): Promise<ResponseMessage>;

  close(): Promise<void>;
}
