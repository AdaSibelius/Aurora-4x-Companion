import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  EmpireSnapshotSchema,
  EmpireTotalsSchema,
  MilestoneEventSchema,
  WealthHistoryPointSchema,
  type EmpireSnapshot,
  type EmpireTotals,
  type MilestoneEvent,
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

  close(): void {
    this.db.close();
  }
}
