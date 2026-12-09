import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  EmpireSnapshotSchema,
  EmpireTotalsSchema,
  GroundedNarrativeFactsSchema,
  MilestoneEventSchema,
  StoredDispatchSchema,
  WealthHistoryPointSchema,
  type DispatchStatus,
  type EmpireSnapshot,
  type EmpireTotals,
  type MilestoneCategory,
  type MilestoneEvent,
  type StoredDispatch,
  type WealthHistoryPoint,
} from "@aurora4x/shared";

export interface StoredCampaignRecord {
  gameId: number;
  raceId: number;
  gameName: string;
  raceName: string;
  raceTitle: string;
  startYear: number;
  lastGameTime: number;
  lastSyncedAtIso: string;
}

export interface SnapshotTimelinePoint {
  id: number;
  gameId: number;
  raceId: number;
  gameTime: number;
  gameDateIso: string;
  capturedAtIso: string;
  totals: EmpireTotals;
}

type SqlRow = Record<string, unknown>;

export class ChronicleStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS campaigns (
        game_id INTEGER NOT NULL,
        race_id INTEGER NOT NULL,
        game_name TEXT NOT NULL,
        race_name TEXT NOT NULL,
        race_title TEXT NOT NULL,
        start_year INTEGER NOT NULL,
        last_game_time REAL NOT NULL,
        last_synced_at_iso TEXT NOT NULL,
        PRIMARY KEY (game_id, race_id)
      );

      CREATE TABLE IF NOT EXISTS snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id INTEGER NOT NULL,
        race_id INTEGER NOT NULL,
        game_time REAL NOT NULL,
        game_date_iso TEXT NOT NULL,
        captured_at_iso TEXT NOT NULL,
        totals_json TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        UNIQUE (game_id, race_id, game_time),
        FOREIGN KEY (game_id, race_id) REFERENCES campaigns (game_id, race_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_snapshots_campaign_time
        ON snapshots (game_id, race_id, game_time);

      CREATE TABLE IF NOT EXISTS milestones (
        event_key TEXT PRIMARY KEY,
        game_id INTEGER NOT NULL,
        race_id INTEGER NOT NULL,
        increment_id INTEGER NOT NULL,
        game_time REAL NOT NULL,
        game_date_iso TEXT NOT NULL,
        event_type_id INTEGER NOT NULL,
        event_type_name TEXT NOT NULL,
        category TEXT NOT NULL,
        signal_score INTEGER NOT NULL,
        system_id INTEGER,
        system_name TEXT,
        population_id INTEGER,
        message_text TEXT NOT NULL,
        fact_payload_json TEXT NOT NULL,
        FOREIGN KEY (game_id, race_id) REFERENCES campaigns (game_id, race_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_milestones_campaign_time
        ON milestones (game_id, race_id, game_time DESC, signal_score DESC);

      CREATE TABLE IF NOT EXISTS wealth_history (
        game_id INTEGER NOT NULL,
        race_id INTEGER NOT NULL,
        increment_time REAL NOT NULL,
        game_date_iso TEXT NOT NULL,
        wealth_amount REAL NOT NULL,
        PRIMARY KEY (game_id, race_id, increment_time),
        FOREIGN KEY (game_id, race_id) REFERENCES campaigns (game_id, race_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS dispatches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dispatch_key TEXT UNIQUE NOT NULL,
        game_id INTEGER NOT NULL,
        race_id INTEGER NOT NULL,
        primary_event_key TEXT NOT NULL,
        related_event_keys_json TEXT NOT NULL,
        game_time REAL NOT NULL,
        game_date_iso TEXT NOT NULL,
        category TEXT NOT NULL,
        signal_score INTEGER NOT NULL,
        outlet_name TEXT NOT NULL,
        headline TEXT NOT NULL,
        subheadline TEXT NOT NULL,
        dateline TEXT NOT NULL,
        body_markdown TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        facts_json TEXT NOT NULL,
        provider_name TEXT NOT NULL,
        model_name TEXT NOT NULL,
        illustration_prompt TEXT NOT NULL,
        illustration_path TEXT,
        illustration_provider TEXT,
        status TEXT NOT NULL,
        error_message TEXT,
        created_at_iso TEXT NOT NULL,
        FOREIGN KEY (game_id, race_id) REFERENCES campaigns (game_id, race_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_dispatches_campaign_time
        ON dispatches (game_id, race_id, game_time DESC, signal_score DESC);
    `);
  }

  runInTransaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  upsertCampaign(snapshot: EmpireSnapshot): void {
    const { anchor, capturedAtIso } = snapshot;
    this.db
      .prepare(
        `
        INSERT INTO campaigns (
          game_id, race_id, game_name, race_name, race_title,
          start_year, last_game_time, last_synced_at_iso
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (game_id, race_id) DO UPDATE SET
          game_name = excluded.game_name,
          race_name = excluded.race_name,
          race_title = excluded.race_title,
          start_year = excluded.start_year,
          last_game_time = excluded.last_game_time,
          last_synced_at_iso = excluded.last_synced_at_iso
      `,
      )
      .run(
        anchor.gameId,
        anchor.raceId,
        anchor.gameName,
        anchor.raceName,
        anchor.raceTitle,
        anchor.startYear,
        anchor.gameTime,
        capturedAtIso,
      );
  }

  saveSnapshot(snapshot: EmpireSnapshot): { snapshotId: number; isDuplicateTurn: boolean } {
    const { anchor, capturedAtIso, totals } = snapshot;
    const existing = this.db
      .prepare(
        `
        SELECT id
        FROM snapshots
        WHERE game_id = ? AND race_id = ? AND game_time = ?
      `,
      )
      .get(anchor.gameId, anchor.raceId, anchor.gameTime) as SqlRow | undefined;

    if (existing && typeof existing.id === "number") {
      this.db
        .prepare(
          `
          UPDATE snapshots
          SET captured_at_iso = ?, totals_json = ?, snapshot_json = ?
          WHERE id = ?
        `,
        )
        .run(capturedAtIso, JSON.stringify(totals), JSON.stringify(snapshot), existing.id);
      return { snapshotId: existing.id, isDuplicateTurn: true };
    }

    const result = this.db
      .prepare(
        `
        INSERT INTO snapshots (
          game_id, race_id, game_time, game_date_iso,
          captured_at_iso, totals_json, snapshot_json
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        anchor.gameId,
        anchor.raceId,
        anchor.gameTime,
        anchor.gameDateIso,
        capturedAtIso,
        JSON.stringify(totals),
        JSON.stringify(snapshot),
      );

    return {
      snapshotId: Number(result.lastInsertRowid),
      isDuplicateTurn: false,
    };
  }

  insertMilestones(events: MilestoneEvent[]): number {
    if (events.length === 0) {
      return 0;
    }
    const stmt = this.db.prepare(
      `
      INSERT OR IGNORE INTO milestones (
        event_key, game_id, race_id, increment_id, game_time, game_date_iso,
        event_type_id, event_type_name, category, signal_score,
        system_id, system_name, population_id, message_text, fact_payload_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    );

    let inserted = 0;
    for (const ev of events) {
      const info = stmt.run(
        ev.eventKey,
        ev.gameId,
        ev.raceId,
        ev.incrementId,
        ev.gameTime,
        ev.gameDateIso,
        ev.eventTypeId,
        ev.eventTypeName,
        ev.category,
        ev.signalScore,
        ev.systemId,
        ev.systemName,
        ev.populationId,
        ev.messageText,
        JSON.stringify(ev.factPayload),
      );
      inserted += Number(info.changes);
    }
    return inserted;
  }

  upsertWealthHistory(
    gameId: number,
    raceId: number,
    points: WealthHistoryPoint[],
  ): number {
    if (points.length === 0) {
      return 0;
    }
    const stmt = this.db.prepare(
      `
      INSERT INTO wealth_history (
        game_id, race_id, increment_time, game_date_iso, wealth_amount
      )
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (game_id, race_id, increment_time) DO UPDATE SET
        game_date_iso = excluded.game_date_iso,
        wealth_amount = excluded.wealth_amount
    `,
    );
    for (const pt of points) {
      stmt.run(gameId, raceId, pt.incrementTime, pt.gameDateIso, pt.wealthAmount);
    }
    return points.length;
  }

  getLatestSnapshot(gameId: number, raceId: number): EmpireSnapshot | null {
    const row = this.db
      .prepare(
        `
        SELECT snapshot_json
        FROM snapshots
        WHERE game_id = ? AND race_id = ?
        ORDER BY game_time DESC, id DESC
        LIMIT 1
      `,
      )
      .get(gameId, raceId) as SqlRow | undefined;

    if (!row || typeof row.snapshot_json !== "string") {
      return null;
    }
    return EmpireSnapshotSchema.parse(JSON.parse(row.snapshot_json));
  }

  listSnapshotTimeline(gameId: number, raceId: number): SnapshotTimelinePoint[] {
    const rows = this.db
      .prepare(
        `
        SELECT id, game_id, race_id, game_time, game_date_iso, captured_at_iso, totals_json
        FROM snapshots
        WHERE game_id = ? AND race_id = ?
        ORDER BY game_time ASC, id ASC
      `,
      )
      .all(gameId, raceId) as SqlRow[];

    return rows.map((row) => ({
      id: Number(row.id),
      gameId: Number(row.game_id),
      raceId: Number(row.race_id),
      gameTime: Number(row.game_time),
      gameDateIso: String(row.game_date_iso),
      capturedAtIso: String(row.captured_at_iso),
      totals: EmpireTotalsSchema.parse(JSON.parse(String(row.totals_json))),
    }));
  }

  listMilestones(
    gameId: number,
    raceId: number,
    options: { minSignalScore?: number; limit?: number } = {},
  ): MilestoneEvent[] {
    const minScore = options.minSignalScore ?? 0;
    const limit = options.limit ?? 500;
    const rows = this.db
      .prepare(
        `
        SELECT
          event_key, game_id, race_id, increment_id, game_time, game_date_iso,
          event_type_id, event_type_name, category, signal_score,
          system_id, system_name, population_id, message_text, fact_payload_json
        FROM milestones
        WHERE game_id = ? AND race_id = ? AND signal_score >= ?
        ORDER BY game_time DESC, signal_score DESC
        LIMIT ?
      `,
      )
      .all(gameId, raceId, minScore, limit) as SqlRow[];

    return rows.map((row) =>
      MilestoneEventSchema.parse({
        eventKey: String(row.event_key),
        gameId: Number(row.game_id),
        raceId: Number(row.race_id),
        incrementId: Number(row.increment_id),
        gameTime: Number(row.game_time),
        gameDateIso: String(row.game_date_iso),
        eventTypeId: Number(row.event_type_id),
        eventTypeName: String(row.event_type_name),
        category: String(row.category),
        signalScore: Number(row.signal_score),
        systemId: typeof row.system_id === "number" ? row.system_id : null,
        systemName: typeof row.system_name === "string" ? row.system_name : null,
        populationId: typeof row.population_id === "number" ? row.population_id : null,
        messageText: String(row.message_text),
        factPayload: JSON.parse(String(row.fact_payload_json)) as Record<string, unknown>,
      }),
    );
  }

  countMilestones(gameId: number, raceId: number): number {
    const row = this.db
      .prepare(
        `
        SELECT COUNT(*) AS cnt
        FROM milestones
        WHERE game_id = ? AND race_id = ?
      `,
      )
      .get(gameId, raceId) as SqlRow | undefined;
    return typeof row?.cnt === "number" ? row.cnt : 0;
  }

  getWealthHistory(gameId: number, raceId: number): WealthHistoryPoint[] {
    const rows = this.db
      .prepare(
        `
        SELECT increment_time, game_date_iso, wealth_amount
        FROM wealth_history
        WHERE game_id = ? AND race_id = ?
        ORDER BY increment_time ASC
      `,
      )
      .all(gameId, raceId) as SqlRow[];

    return rows.map((row) =>
      WealthHistoryPointSchema.parse({
        incrementTime: Number(row.increment_time),
        gameDateIso: String(row.game_date_iso),
        wealthAmount: Number(row.wealth_amount),
      }),
    );
  }

  listCampaigns(): StoredCampaignRecord[] {
    const rows = this.db
      .prepare(
        `
        SELECT
          game_id, race_id, game_name, race_name, race_title,
          start_year, last_game_time, last_synced_at_iso
        FROM campaigns
        ORDER BY last_synced_at_iso DESC
      `,
      )
      .all() as SqlRow[];

    return rows.map((row) => ({
      gameId: Number(row.game_id),
      raceId: Number(row.race_id),
      gameName: String(row.game_name),
      raceName: String(row.race_name),
      raceTitle: String(row.race_title),
      startYear: Number(row.start_year),
      lastGameTime: Number(row.last_game_time),
      lastSyncedAtIso: String(row.last_synced_at_iso),
    }));
  }

  private mapDispatchRow(row: SqlRow): StoredDispatch {
    return StoredDispatchSchema.parse({
      id: Number(row.id),
      dispatchKey: String(row.dispatch_key),
      gameId: Number(row.game_id),
      raceId: Number(row.race_id),
      primaryEventKey: String(row.primary_event_key),
      relatedEventKeys: JSON.parse(String(row.related_event_keys_json)) as string[],
      gameTime: Number(row.game_time),
      gameDateIso: String(row.game_date_iso),
      category: String(row.category),
      signalScore: Number(row.signal_score),
      outletName: String(row.outlet_name),
      headline: String(row.headline),
      subheadline: String(row.subheadline),
      dateline: String(row.dateline),
      bodyMarkdown: String(row.body_markdown),
      tags: JSON.parse(String(row.tags_json)) as string[],
      facts: GroundedNarrativeFactsSchema.parse(JSON.parse(String(row.facts_json))),
      providerName: String(row.provider_name),
      modelName: String(row.model_name),
      illustrationPrompt: String(row.illustration_prompt),
      illustrationPath:
        typeof row.illustration_path === "string" ? row.illustration_path : null,
      illustrationProvider:
        typeof row.illustration_provider === "string" ? row.illustration_provider : null,
      status: String(row.status),
      errorMessage: typeof row.error_message === "string" ? row.error_message : null,
      createdAtIso: String(row.created_at_iso),
    });
  }

  getDispatchByKey(dispatchKey: string): StoredDispatch | null {
    const row = this.db
      .prepare(
        `
        SELECT *
        FROM dispatches
        WHERE dispatch_key = ?
      `,
      )
      .get(dispatchKey) as SqlRow | undefined;

    return row ? this.mapDispatchRow(row) : null;
  }

  saveDispatch(dispatch: Omit<StoredDispatch, "id">): StoredDispatch {
    this.db
      .prepare(
        `
        INSERT INTO dispatches (
          dispatch_key, game_id, race_id, primary_event_key, related_event_keys_json,
          game_time, game_date_iso, category, signal_score, outlet_name,
          headline, subheadline, dateline, body_markdown, tags_json, facts_json,
          provider_name, model_name, illustration_prompt, illustration_path,
          illustration_provider, status, error_message, created_at_iso
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (dispatch_key) DO UPDATE SET
          related_event_keys_json = excluded.related_event_keys_json,
          outlet_name = excluded.outlet_name,
          headline = excluded.headline,
          subheadline = excluded.subheadline,
          dateline = excluded.dateline,
          body_markdown = excluded.body_markdown,
          tags_json = excluded.tags_json,
          facts_json = excluded.facts_json,
          provider_name = excluded.provider_name,
          model_name = excluded.model_name,
          illustration_prompt = excluded.illustration_prompt,
          illustration_path = excluded.illustration_path,
          illustration_provider = excluded.illustration_provider,
          status = excluded.status,
          error_message = excluded.error_message,
          created_at_iso = excluded.created_at_iso
      `,
      )
      .run(
        dispatch.dispatchKey,
        dispatch.gameId,
        dispatch.raceId,
        dispatch.primaryEventKey,
        JSON.stringify(dispatch.relatedEventKeys),
        dispatch.gameTime,
        dispatch.gameDateIso,
        dispatch.category,
        dispatch.signalScore,
        dispatch.outletName,
        dispatch.headline,
        dispatch.subheadline,
        dispatch.dateline,
        dispatch.bodyMarkdown,
        JSON.stringify(dispatch.tags),
        JSON.stringify(dispatch.facts),
        dispatch.providerName,
        dispatch.modelName,
        dispatch.illustrationPrompt,
        dispatch.illustrationPath,
        dispatch.illustrationProvider,
        dispatch.status,
        dispatch.errorMessage,
        dispatch.createdAtIso,
      );

    const saved = this.getDispatchByKey(dispatch.dispatchKey);
    if (!saved) {
      throw new Error(`Failed to retrieve saved dispatch: ${dispatch.dispatchKey}`);
    }
    return saved;
  }

  listDispatches(
    gameId: number,
    raceId: number,
    options: { category?: MilestoneCategory; status?: DispatchStatus; limit?: number } = {},
  ): StoredDispatch[] {
    const clauses = ["game_id = ?", "race_id = ?"];
    const params: Array<string | number> = [gameId, raceId];

    if (options.category !== undefined) {
      clauses.push("category = ?");
      params.push(options.category);
    }
    if (options.status !== undefined) {
      clauses.push("status = ?");
      params.push(options.status);
    }

    const limit = options.limit ?? 200;
    params.push(limit);

    const rows = this.db
      .prepare(
        `
        SELECT *
        FROM dispatches
        WHERE ${clauses.join(" AND ")}
        ORDER BY game_time DESC, signal_score DESC, id DESC
        LIMIT ?
      `,
      )
      .all(...params) as SqlRow[];

    return rows.map((row) => this.mapDispatchRow(row));
  }

  listDispatchedEventKeys(gameId: number, raceId: number): Set<string> {
    const rows = this.db
      .prepare(
        `
        SELECT primary_event_key, related_event_keys_json
        FROM dispatches
        WHERE game_id = ? AND race_id = ? AND status = 'completed'
      `,
      )
      .all(gameId, raceId) as SqlRow[];

    const keys = new Set<string>();
    for (const row of rows) {
      if (typeof row.primary_event_key === "string") {
        keys.add(row.primary_event_key);
      }
      if (typeof row.related_event_keys_json === "string") {
        const related = JSON.parse(row.related_event_keys_json) as unknown[];
        for (const item of related) {
          if (typeof item === "string") {
            keys.add(item);
          }
        }
      }
    }
    return keys;
  }

  close(): void {
    this.db.close();
  }
}
