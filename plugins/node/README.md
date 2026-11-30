# `@ktrain5369/vite-plugin-node-env`

Vite plugin to run backend servers in a Node worker thread environment.

## Usage

Install both this plugin and `srvx`, as `srvx` is a required peer dependency.

```ts
import { defineConfig } from "vite";
import { node } from "vite-plugin-node-env";

export default defineConfig({
  plugins: [
    node({
      entry: "src/server.ts",
    }),
  ],
});
```

where `src/server.ts` follows the `export default { fetch }` handler pattern:

```ts
export default {
  fetch(req: Request) {
    return new Response();
  },
};
```

Note that by default this configures the `server` environment in Vite, not `ssr`. This is because usually, most standalone Node.js backend servers aren't usually written with SSR in mind, so to prevent conflicts with other possible plugins, the default configured environment is changed.
You can configure it to target `ssr` (or any other environment) with `node({ environment: 'ssr' })`

## Using with Node servers

Through `srvx`, the plugin supports using Node servers via a conversion helper that turns Node request-response handlers into web fetch handlers.

To use it, configure the plugin like so:

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { node } from "vite-plugin-node-env";

export default defineConfig({
  plugins: [
    node({
      entry: "src/server.ts",
      serverType: "node",
    }),
  ],
});
```

And then point it to a server entry that looks like this:

```ts
export default (req, res) => res.end();

// Also supports server frameworks
import express from "express";

const app = express();

export default app;

import Fastify from "fastify";

const app = new Fastify();

export default app.routing;
```

## Options

All options are optional.

- `entry` - module that default-exports your server handler. Omit it for framework mode.
- `environment` - the Vite environment to configure. Defaults to `"server"`.
- `serverType` - `"web"` (default) expects `{ fetch }` handlers, `"node"` expects Node `(req, res)` handlers.
- `external` - extra module ids to mark external in the build.
- `outputRunnableCli` - emit a runnable CLI next to the build output (`dist/server/cli.js`) that serves it. In framework mode, pass a module id as a string to serve that module's default export instead, for adapters around builds that do not default-export a fetch handler (like React Router's).
- `devOnly` - skip all build and preview configuration; the environment's build is owned by something else, usually a framework plugin. Requires `entry`.
- `devRuntime: false` - do not provide the dev runtime, for frameworks that drive their dev handler in-process (e.g. React Router). Only meaningful without `entry`.

## Performance tip: FastResponse for Node servers

Since you've already installed `srvx`, you can import `FastResponse` from `srvx` and use the following code to create a side-effect that replaces the global `Response` with a faster, compatible version.

```ts
import { FastResponse } from "srvx";

globalThis.Response = FastResponse;
```

This will improve your response times by ~10%.
