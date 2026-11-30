import express from "express";
import { defineNodeHandler } from "@ktrain5369/vite-plugin-node-env/helpers";

const app = express();

app.get("/", (_req, res) => {
  res.status(200);
  res.end("It works!");
});

export default defineNodeHandler(app);
