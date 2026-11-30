import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";

/**
 * The playground root, anchored to this file so suites do not depend on the
 * process cwd (the root test workspace runs workers from the repo root).
 */
export const packageRoot: string = join(import.meta.dirname, "..");

/**
 * Reserves an arbitrary free port so spawned servers never fight over one.
 */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();

      if (address === null || typeof address === "string") {
        reject(new Error("expected an address info from a TCP listener"));

        return;
      }

      const { port } = address;

      server.close(() => resolve(port));
    });

    server.on("error", reject);
  });
}

/**
 * Polls until a spawned server answers, so suites do not depend on
 * boot timing.
 */
export async function waitForServer(url: string, timeoutMs: number): Promise<Response> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    // Bound each attempt by the remaining deadline: a connection that
    // accepts but stalls before headers must not outlive it. The timer is
    // cleared once headers arrive, so it cannot abort the caller's body
    // read after a successful response.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(250, deadline - Date.now()));

    try {
      const response = await fetch(url, { signal: controller.signal });

      if (response.status > 0) {
        return response;
      }
    } catch {
      // Not listening yet.
    } finally {
      clearTimeout(timer);
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`server at ${url} did not respond within ${timeoutMs}ms`);
}

/**
 * Spawns the emitted CLI the way a user would (`node dist/server/cli.js`).
 * The caller owns the child and must kill it.
 */
export function spawnCli(cliPath: string, port: number) {
  return spawn(process.execPath, [cliPath, "--port", String(port), "--host", "127.0.0.1"], {
    cwd: packageRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/**
 * The first client asset the SSR page references, to assert the baked-in
 * static middleware serves the client build.
 */
export function firstAsset(html: string): string | undefined {
  return /(?:src|href)="(\/[^"]+\.(?:js|css))"/.exec(html)?.[1];
}
