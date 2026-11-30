import { Hono } from "hono";
import { defineFetchHandler } from "@ktrain5369/vite-plugin-node-env/helpers";

const server = new Hono();

server.get("/", (c) => {
  return c.text("It works!");
});

export default defineFetchHandler(server);
