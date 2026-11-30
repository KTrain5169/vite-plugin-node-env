import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MessageChannel } from "node:worker_threads";
import type { Logger } from "vite";
import { node } from "../src/index.ts";
import { RpcPeer } from "../src/node-rpc.ts";

export interface PeerPair {
  main: RpcPeer;
  worker: RpcPeer;
}

/**
 * A main-side and a worker-side RPC peer wired together in-process, for
 * suites that exercise the worker-boundary protocol directly.
 */
export function makePeers(): PeerPair {
  const { port1, port2 } = new MessageChannel();

  const main = new RpcPeer(port1, "main");
  const worker = new RpcPeer(port2, "worker");

  main.start();
  worker.start();

  return { main, worker };
}

/**
 * Tracks the peers created during a suite so they can all be closed in one
 * `afterEach`; keeps the lifecycle in the test file, the mechanics here.
 */
export function createPeerPool(): {
  create: () => PeerPair;
  disposeAll: () => void;
} {
  const pairs: PeerPair[] = [];

  return {
    create: (): PeerPair => {
      const pair = makePeers();

      pairs.push(pair);

      return pair;
    },
    disposeAll: (): void => {
      for (const { main, worker } of pairs.splice(0)) {
        main.close();
        worker.close();
      }
    },
  };
}

/**
 * A Vite logger that records warnings, for asserting what the plugin
 * reports in shapes where reporting is the behavior. Implements the real
 * interface structurally.
 */
export function makeLogger(): { logger: Logger; warnings: string[] } {
  const warnings: string[] = [];

  const logger: Logger = {
    info: () => {},
    warn: (message: string) => {
      warnings.push(message);
    },
    warnOnce: (message: string) => {
      warnings.push(message);
    },
    error: () => {},
    clearScreen: () => {},
    hasErrorLogged: () => false,
    hasWarned: false,
  };

  return { logger, warnings };
}

/**
 * Vite's per-environment resolved options, named as in its sources. Vite
 * resolves this shape but does not export it, so the slots the hooks under
 * test actually read are mirrored here; the real type additionally requires
 * consumer, resolve, dev, and plugins, which the stubs never provide.
 */
export interface ResolvedEnvironmentOptions {
  build?: {
    outDir?: string;
    rolldownOptions?: { input?: unknown };
  };
}

/**
 * The subset of Vite's ResolvedConfig the hooks under test read. The full
 * type requires dozens of fields and Vite doesn't export the exact type,
 * so here we are.
 */
export interface ResolvedConfigStub {
  root: string;
  command: "build" | "serve" | "preview";
  base: string;
  logger: Logger;
  environments: Record<string, ResolvedEnvironmentOptions>;
}

/**
 * A resolved config shaped for the hooks under test. `root` must contain a
 * `node_modules/srvx`, because configResolved asserts srvx is installable.
 */
export function makeResolvedConfig(
  environments: Record<string, ResolvedEnvironmentOptions>,
  logger?: Logger,
): ResolvedConfigStub {
  return {
    root: join(import.meta.dirname, ".."),
    command: "build",
    base: "/",
    logger: logger ?? makeLogger().logger,
    environments,
  };
}

/**
 * The hooks the suites drive, narrowed from the plugin's ObjectHook unions to
 * directly callable shapes.
 */
export interface TestPlugin {
  config: (
    userConfig: Record<string, unknown>,
    env: Record<string, unknown>,
  ) => Record<string, any>;
  configResolved: (resolved: ResolvedConfigStub) => void;
  buildStart: () => Promise<void>;
  writeBundle: {
    handler: (
      this: { environment?: { name?: string } },
      options: { dir?: string },
      bundle: Record<string, unknown>,
    ) => Promise<void>;
  };
  load: { handler: (this: unknown, id: string) => Promise<string> };
}

export function asTestPlugin(options: Parameters<typeof node>[0]): TestPlugin {
  // The one narrowing that cannot be structural: Vite's Plugin declares its
  // hooks as ObjectHook unions (function | { handler } | arrays), and the
  // suites call them directly. This view is the contract that the driven
  // hooks are plain functions with these signatures.
  return node(options) as unknown as TestPlugin;
}

/** A unique directory the suite is responsible for removing afterwards. */
export function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "vpne-cli-"));
}
