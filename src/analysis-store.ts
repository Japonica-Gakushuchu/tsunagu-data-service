import Database from "better-sqlite3";

import type { StoredAnalysisInput } from "./contracts.js";
import { buildPersistedConversationSummary } from "./persisted-conversation-summary.js";

type AnalysisRow = {
  call_id: string;
  family_id: string;
  person_id: string;
  transcript: string;
  analysis_json: string;
  analyzed_at: string;
};

export type StoredAnalysis = Omit<StoredAnalysisInput, "analysis"> & {
  analysis: Record<string, unknown>;
};

export class AnalysisStore {
  readonly #database: Database.Database;

  constructor(path: string) {
    this.#database = new Database(path);
    this.#database.pragma("journal_mode = WAL");
    this.#database.pragma("foreign_keys = ON");
    this.#database.exec(`
      CREATE TABLE IF NOT EXISTS families (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS persons (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS family_members (
        family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('senior', 'child')),
        PRIMARY KEY (family_id, person_id)
      );
      CREATE TABLE IF NOT EXISTS call_analyses (
        call_id TEXT PRIMARY KEY,
        family_id TEXT NOT NULL,
        person_id TEXT NOT NULL,
        transcript TEXT NOT NULL,
        analysis_json TEXT NOT NULL,
        analyzed_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (family_id, person_id)
          REFERENCES family_members(family_id, person_id)
      );
      CREATE INDEX IF NOT EXISTS idx_call_analyses_subject_time
        ON call_analyses(family_id, person_id, analyzed_at DESC);
    `);
  }

  save(input: StoredAnalysisInput): void {
    const persistedSummary = buildPersistedConversationSummary(input.analysis);
    this.#database.transaction(() => {
      this.#database.prepare("INSERT OR IGNORE INTO families(id) VALUES (?)")
        .run(input.family_id);
      this.#database.prepare("INSERT OR IGNORE INTO persons(id) VALUES (?)")
        .run(input.person_id);
      this.#database.prepare(`
        INSERT INTO family_members(family_id, person_id, role)
        VALUES (?, ?, 'senior')
        ON CONFLICT(family_id, person_id) DO UPDATE SET role='senior'
      `).run(input.family_id, input.person_id);
      this.#database.prepare(`
        INSERT INTO call_analyses(
          call_id, family_id, person_id, transcript, analysis_json, analyzed_at
        ) VALUES (
          @call_id, @family_id, @person_id, @transcript, @analysis_json, @analyzed_at
        )
        ON CONFLICT(call_id) DO UPDATE SET
          family_id=excluded.family_id,
          person_id=excluded.person_id,
          transcript=excluded.transcript,
          analysis_json=excluded.analysis_json,
          analyzed_at=excluded.analyzed_at,
          updated_at=CURRENT_TIMESTAMP
      `).run({ ...input, transcript: persistedSummary, analysis_json: JSON.stringify(input.analysis) });
    })();
  }

  history(input: {
    familyId: string;
    personId: string;
    before: string;
    maxAgeDays: number;
    limit: number;
    excludeCallId?: string;
  }): StoredAnalysis[] {
    const cutoff = new Date(
      new Date(input.before).getTime() - input.maxAgeDays * 86_400_000,
    ).toISOString();
    const rows = this.#database.prepare(`
      SELECT call_id, family_id, person_id, transcript, analysis_json, analyzed_at
      FROM call_analyses
      WHERE family_id=@familyId
        AND person_id=@personId
        AND analyzed_at>=@cutoff
        AND analyzed_at<@before
        AND call_id!=@excludeCallId
      ORDER BY analyzed_at DESC
      LIMIT @limit
    `).all({
      ...input,
      cutoff,
      excludeCallId: input.excludeCallId ?? "",
    }) as AnalysisRow[];
    return rows.map((row) => ({
      call_id: row.call_id,
      family_id: row.family_id,
      person_id: row.person_id,
      transcript: row.transcript,
      analysis: JSON.parse(row.analysis_json) as Record<string, unknown>,
      analyzed_at: row.analyzed_at,
    }));
  }

  close(): void {
    this.#database.close();
  }
}
