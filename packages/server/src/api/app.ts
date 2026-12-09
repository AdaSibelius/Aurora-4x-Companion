import fs from "node:fs";
import path from "node:path";
import {
  CampaignOverviewSchema,
  DispatchStatusSchema,
  MilestoneCategorySchema,
  NarrateRequestSchema,
} from "@aurora4x/shared";
import { Hono } from "hono";
import { generateDispatches } from "../narrative/pipeline.js";
import {
  MockIllustrationProvider,
  MockNarrativeProvider,
  NoneIllustrationProvider,
  OllamaNarrativeProvider,
  OpenAICompatibleNarrativeProvider,
  OpenAIImageProvider,
  type IllustrationProvider,
  type NarrativeProvider,
} from "../narrative/providers.js";
import { ChronicleStore } from "../sync/chronicle-store.js";
import { syncCampaign } from "../sync/sync-engine.js";

export interface ApiConfig {
  auroraDbPath: string;
  chronicleDbPath: string;
  assetsDir: string;
  loreFilePath?: string;
  webDistDir?: string;
}

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

const ASSET_MIME_TYPES: Readonly<Record<string, string>> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const STATIC_MIME_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function buildNarrativeProvider(
  kind: "mock" | "ollama" | "openai",
  model?: string,
): NarrativeProvider {
  if (kind === "ollama") {
    return new OllamaNarrativeProvider({
      model: model ?? process.env.OLLAMA_MODEL ?? "llama3.1:8b",
      ...(process.env.OLLAMA_BASE_URL ? { baseUrl: process.env.OLLAMA_BASE_URL } : {}),
    });
  }
  if (kind === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is required when provider='openai'.");
    }
    return new OpenAICompatibleNarrativeProvider({
      apiKey,
      model: model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      ...(process.env.OPENAI_BASE_URL ? { baseUrl: process.env.OPENAI_BASE_URL } : {}),
    });
  }
  return new MockNarrativeProvider();
}

function buildIllustrationProvider(
  kind: "mock" | "openai" | "none",
): IllustrationProvider {
  if (kind === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is required when illustrations='openai'.");
    }
    return new OpenAIImageProvider({
      apiKey,
      ...(process.env.OPENAI_IMAGE_MODEL ? { model: process.env.OPENAI_IMAGE_MODEL } : {}),
      ...(process.env.OPENAI_BASE_URL ? { baseUrl: process.env.OPENAI_BASE_URL } : {}),
    });
  }
  if (kind === "none") {
    return new NoneIllustrationProvider();
  }
  return new MockIllustrationProvider();
}

export function createApp(config: ApiConfig): Hono {
  const app = new Hono();

  app.get("/api/health", (c) => {
    return c.json({
      ok: true,
      auroraDbExists: fs.existsSync(config.auroraDbPath),
      chronicleDbExists: fs.existsSync(config.chronicleDbPath),
    });
  });

  app.get("/api/campaigns", (c) => {
    const store = new ChronicleStore(config.chronicleDbPath);
    try {
      return c.json({ campaigns: store.listCampaigns() });
    } finally {
      store.close();
    }
  });

  app.get("/api/campaigns/:gameId/:raceId/overview", (c) => {
    const gameId = parsePositiveInt(c.req.param("gameId"));
    const raceId = parsePositiveInt(c.req.param("raceId"));
    if (gameId === null || raceId === null) {
      return c.json({ error: "Invalid gameId or raceId." }, 400);
    }

    const store = new ChronicleStore(config.chronicleDbPath);
    try {
      const snapshot = store.getLatestSnapshot(gameId, raceId);
      if (!snapshot) {
        return c.json(
          { error: `No synced snapshot found for gameId=${gameId}, raceId=${raceId}.` },
          404,
        );
      }

      const payload = CampaignOverviewSchema.parse({
        snapshot,
        timeline: store.listSnapshotTimeline(gameId, raceId),
        wealthHistory: store.getWealthHistory(gameId, raceId),
        milestones: store.listMilestones(gameId, raceId, { limit: 500 }),
        dispatches: store.listDispatches(gameId, raceId, { limit: 200 }),
      });

      return c.json(payload);
    } finally {
      store.close();
    }
  });

  app.get("/api/campaigns/:gameId/:raceId/milestones", (c) => {
    const gameId = parsePositiveInt(c.req.param("gameId"));
    const raceId = parsePositiveInt(c.req.param("raceId"));
    if (gameId === null || raceId === null) {
      return c.json({ error: "Invalid gameId or raceId." }, 400);
    }

    const minScoreRaw = c.req.query("minScore");
    const limitRaw = c.req.query("limit");
    const minSignalScore = minScoreRaw ? Number.parseInt(minScoreRaw, 10) : 0;
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 200;

    const store = new ChronicleStore(config.chronicleDbPath);
    try {
      return c.json({
        milestones: store.listMilestones(gameId, raceId, {
          minSignalScore: Number.isFinite(minSignalScore) ? minSignalScore : 0,
          limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 1000) : 200,
        }),
      });
    } finally {
      store.close();
    }
  });

  app.get("/api/campaigns/:gameId/:raceId/dispatches", (c) => {
    const gameId = parsePositiveInt(c.req.param("gameId"));
    const raceId = parsePositiveInt(c.req.param("raceId"));
    if (gameId === null || raceId === null) {
      return c.json({ error: "Invalid gameId or raceId." }, 400);
    }

    const categoryRaw = c.req.query("category");
    const statusRaw = c.req.query("status");
    const limitRaw = c.req.query("limit");

    const category = categoryRaw ? MilestoneCategorySchema.safeParse(categoryRaw) : null;
    if (category && !category.success) {
      return c.json({ error: "Invalid category filter." }, 400);
    }
    const status = statusRaw ? DispatchStatusSchema.safeParse(statusRaw) : null;
    if (status && !status.success) {
      return c.json({ error: "Invalid status filter." }, 400);
    }
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 200;

    const store = new ChronicleStore(config.chronicleDbPath);
    try {
      return c.json({
        dispatches: store.listDispatches(gameId, raceId, {
          ...(category?.success ? { category: category.data } : {}),
          ...(status?.success ? { status: status.data } : {}),
          limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 500) : 200,
        }),
      });
    } finally {
      store.close();
    }
  });

  app.post("/api/campaigns/:gameId/:raceId/sync", (c) => {
    const gameId = parsePositiveInt(c.req.param("gameId"));
    const raceId = parsePositiveInt(c.req.param("raceId"));
    if (gameId === null || raceId === null) {
      return c.json({ error: "Invalid gameId or raceId." }, 400);
    }

    if (!fs.existsSync(config.auroraDbPath)) {
      return c.json({ error: `AuroraDB file not found at ${config.auroraDbPath}.` }, 404);
    }

    try {
      const result = syncCampaign({
        auroraDbPath: config.auroraDbPath,
        chronicleDbPath: config.chronicleDbPath,
        gameId,
        raceId,
      });
      return c.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return c.json({ error: message }, 400);
    }
  });

  app.post("/api/campaigns/:gameId/:raceId/narrate", async (c) => {
    const gameId = parsePositiveInt(c.req.param("gameId"));
    const raceId = parsePositiveInt(c.req.param("raceId"));
    if (gameId === null || raceId === null) {
      return c.json({ error: "Invalid gameId or raceId." }, 400);
    }

    let rawBody: unknown = {};
    const text = await c.req.text();
    if (text.trim()) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        return c.json({ error: "Request body must be valid JSON." }, 400);
      }
    }

    const parsed = NarrateRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: parsed.error.message }, 400);
    }

    try {
      const narrativeProvider = buildNarrativeProvider(
        parsed.data.provider ?? "mock",
        parsed.data.model,
      );
      const illustrationProvider = buildIllustrationProvider(
        parsed.data.illustrations ?? "mock",
      );

      const result = await generateDispatches({
        chronicleDbPath: config.chronicleDbPath,
        assetsDir: config.assetsDir,
        gameId,
        raceId,
        narrativeProvider,
        illustrationProvider,
        ...(config.loreFilePath ? { loreFilePath: config.loreFilePath } : {}),
        ...(parsed.data.limit !== undefined ? { maxDispatches: parsed.data.limit } : {}),
        ...(parsed.data.minSignalScore !== undefined
          ? { minSignalScore: parsed.data.minSignalScore }
          : {}),
        ...(parsed.data.onlyUncovered !== undefined
          ? { onlyUncovered: parsed.data.onlyUncovered }
          : {}),
      });

      return c.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return c.json({ error: message }, 400);
    }
  });

  app.get("/api/assets/:filename", (c) => {
    const filename = c.req.param("filename");
    if (!SAFE_FILENAME_RE.test(filename) || filename.includes("..")) {
      return c.json({ error: "Invalid asset filename." }, 400);
    }

    const rootDir = path.resolve(config.assetsDir);
    const resolved = path.resolve(rootDir, filename);
    if (!resolved.startsWith(`${rootDir}${path.sep}`)) {
      return c.json({ error: "Invalid asset path." }, 400);
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return c.json({ error: "Asset not found." }, 404);
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = ASSET_MIME_TYPES[ext] ?? "application/octet-stream";
    const buffer = fs.readFileSync(resolved);

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  });

  if (config.webDistDir) {
    const webRoot = path.resolve(config.webDistDir);
    app.get("*", (c) => {
      if (c.req.path.startsWith("/api/")) {
        return c.json({ error: "Not found." }, 404);
      }
      if (!fs.existsSync(webRoot)) {
        return c.text("Web UI bundle not built. Run `pnpm build`.", 404);
      }

      const rel = c.req.path === "/" ? "index.html" : c.req.path.replace(/^\/+/, "");
      const candidate = path.resolve(webRoot, rel);
      let targetFile = path.join(webRoot, "index.html");
      if (
        candidate.startsWith(`${webRoot}${path.sep}`) &&
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        targetFile = candidate;
      }

      if (!fs.existsSync(targetFile)) {
        return c.text("index.html not found.", 404);
      }

      const ext = path.extname(targetFile).toLowerCase();
      const contentType = STATIC_MIME_TYPES[ext] ?? "application/octet-stream";
      return new Response(fs.readFileSync(targetFile), {
        status: 200,
        headers: { "Content-Type": contentType },
      });
    });
  }

  return app;
}
