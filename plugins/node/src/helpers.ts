import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * A web fetch handler: the shape `serverType: "web"` serves.
 */
export interface FetchStandard {
  fetch(request: Request): Response | Promise<Response>;
}

/**
 * A Node request handler: the shape `serverType: "node"` adapts to fetch
 * through srvx. Handlers with additional *optional* parameters (Express's
 * `next`) still satisfy this shape.
 */
export type NodeHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => void | Promise<void>;

/**
 * Marks the entry's default export as a web fetch handler, so TypeScript
 * validates its shape at typecheck time. Identity at runtime.
 *
 * The build-time entry check recognizes calls to this helper (through any
 * import remapping Vite can resolve) and skips its static analysis on the
 * assumption that the typechecker has validated the shape.
 */
export function defineFetchHandler(handler: FetchStandard): FetchStandard {
  return handler;
}

/**
 * Marks the entry's default export as a Node request handler, so TypeScript
 * validates its shape at typecheck time. Identity at runtime.
 *
 * The build-time entry check recognizes calls to this helper (through any
 * import remapping Vite can resolve) and skips its static analysis on the
 * assumption that the typechecker has validated the shape.
 */
export function defineNodeHandler(handler: NodeHandler): NodeHandler {
  return handler;
}
