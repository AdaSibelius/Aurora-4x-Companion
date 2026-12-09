import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CampaignOverview, NarrativeRunResult, SyncResult } from "@aurora4x/shared";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { createSyntheticAuroraDb } from "./fixtures/synthetic-aurora-db.js";

describe("Layer 3 Hono API", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function setupApp() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurora4x-api-"));
    tempDirs.push(dir);
    const auroraDbPath = path.join(dir, "AuroraDB.db");
    const chronicleDbPath = path.join(dir, "chronicle.db");
    const assetsDir = path.join(dir, "assets");
    createSyntheticAuroraDb(auroraDbPath);

    return createApp({
      auroraDbPath,
      chronicleDbPath,
      assetsDir,
    });
  }

  it("handles health, sync, overview, narration, and safe asset serving", async () => {
    const app = setupApp();

    const healthRes = await app.request("/api/health");
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      ok: true,
      auroraDbExists: true,
      chronicleDbExists: false,
    });

    // Overview before sync returns 404
    const preSyncOverview = await app.request("/api/campaigns/161/909/overview");
    expect(preSyncOverview.status).toBe(404);

    // Sync campaign
    const syncRes = await app.request("/api/campaigns/161/909/sync", { method: "POST" });
    expect(syncRes.status).toBe(200);
    const syncBody = (await syncRes.json()) as SyncResult;
    expect(syncBody.gameId).toBe(161);
    expect(syncBody.totals.colonyCount).toBe(1);

    // List campaigns
    const listRes = await app.request("/api/campaigns");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { campaigns: Array<{ gameId: number; raceId: number }> };
    expect(listBody.campaigns.map((c) => `${c.gameId}:${c.raceId}`)).toEqual(["161:909"]);

    // Narrate
    const narrateRes = await app.request("/api/campaigns/161/909/narrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "mock", illustrations: "mock", limit: 2 }),
    });
    expect(narrateRes.status).toBe(200);
    const narrateBody = (await narrateRes.json()) as NarrativeRunResult;
    expect(narrateBody.generatedCount).toBe(2);
    const firstSvg = narrateBody.dispatches[0]?.illustrationPath;
    expect(firstSvg).toBeTruthy();

    // Overview after sync & narrate
    const overviewRes = await app.request("/api/campaigns/161/909/overview");
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as CampaignOverview;
    expect(overview.snapshot.surveyedMineralBodies.map((b) => b.systemBodyId)).toEqual([10]);
    expect(overview.dispatches).toHaveLength(2);
    expect(overview.wealthHistory.map((w) => w.wealthAmount)).toEqual([12000, 15000]);

    // Serve generated SVG asset
    const assetRes = await app.request(`/api/assets/${firstSvg}`);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(await assetRes.text()).toContain("<svg");

    // Reject path traversal
    const traversalEncoded = await app.request("/api/assets/..%2Fpackage.json");
    expect(traversalEncoded.status).toBe(400);
    const traversalDotDot = await app.request("/api/assets/..secret.svg");
    expect(traversalDotDot.status).toBe(400);
  });
});
