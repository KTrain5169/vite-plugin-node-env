/**
 * Runnable-CLI entry for the React Router playground.
 *
 * The CLI imports this module at runtime under plain Node (no Vite), so it
 * adapts the *built* server output rather than build-time virtual modules.
 * `build/server/index.js` is the server build `react-router build` emits —
 * the same module `react-router-serve` runs.
 */
import { createRequestHandler } from "react-router";

// @ts-expect-error — generated build artifact has no type declarations
import * as serverBuild from "../build/server/index.js";

export default { fetch: createRequestHandler(serverBuild) };
