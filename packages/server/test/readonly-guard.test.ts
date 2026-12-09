import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

describe("read-only SQLite URI guard", () => {
  it("reads rows and rejects writes when opened with ?mode=ro and readOnly: true", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aurora4x-ro-"));
    const dbPath = path.join(tmpDir, "synthetic.db");

    try {
      const seed = new DatabaseSync(dbPath);
      seed.exec("CREATE TABLE synthetic_check (id INTEGER PRIMARY KEY, label TEXT NOT NULL);");
      seed.prepare("INSERT INTO synthetic_check (id, label) VALUES (?, ?)").run(1, "ok");
      seed.close();

      const uri = `file:${encodeURI(dbPath)}?mode=ro`;
      const ro = new DatabaseSync(uri, { readOnly: true });
      try {
        const row = ro.prepare("SELECT id, label FROM synthetic_check WHERE id = ?").get(1) as
          | { id: number; label: string }
          | undefined;
        expect(row).toEqual({ id: 1, label: "ok" });

        expect(() => {
          ro.exec("INSERT INTO synthetic_check (id, label) VALUES (2, 'blocked')");
        }).toThrow(/readonly/i);
      } finally {
        ro.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
