import path from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

const port = Number.parseInt(process.env.PORT ?? "4310", 10);
const host = process.env.HOST ?? "127.0.0.1";

const app = createApp({
  auroraDbPath: path.resolve(process.env.AURORA_DB_PATH ?? "data/AuroraDB.db"),
  chronicleDbPath: path.resolve(process.env.CHRONICLE_DB_PATH ?? "data/chronicle.db"),
  assetsDir: path.resolve(process.env.ASSETS_DIR ?? "assets/generated"),
  loreFilePath: path.resolve(process.env.LORE_STYLE_PATH ?? "LORE_STYLE.md"),
  webDistDir: path.resolve(process.env.WEB_DIST_DIR ?? "packages/web/dist"),
});

serve({ fetch: app.fetch, port, hostname: host }, (info) => {
  process.stdout.write(
    `Aurora 4X Companion API listening on http://${host}:${info.port}\n`,
  );
});
