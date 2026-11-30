import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import type { Source } from './model.js';

export interface Feeding {
  id?: number; ts: number; feeder: string; portions: number; grams: number;
  source: Source; who: string | null; reason: string | null; planned: number | null;
}

export interface AppEvent { id?: number; ts: number; feeder: string | null; kind: string; message: string; who?: string | null }

export interface Refill { id?: number; ts: number; feeder: string; kind: 'pieno' | 'aggiunta' | 'livello'; grams: number; levelAfter: number; who: string | null }

export class Store {
  private db: DatabaseSync;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(`${dir}/nido-pappa.db`);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS feedings (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, feeder TEXT NOT NULL,
        portions INTEGER NOT NULL, grams REAL NOT NULL, source TEXT NOT NULL, who TEXT, reason TEXT, planned INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_feedings_ts ON feedings(ts);
      CREATE INDEX IF NOT EXISTS idx_feedings_feeder_ts ON feedings(feeder, ts);
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, feeder TEXT, kind TEXT NOT NULL, message TEXT NOT NULL, who TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
      CREATE TABLE IF NOT EXISTS refills (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, feeder TEXT NOT NULL, kind TEXT NOT NULL,
        grams REAL NOT NULL, level_after REAL NOT NULL, who TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_refills_feeder_ts ON refills(feeder, ts);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
  }

  insertFeeding(f: Feeding) {
    const r = this.db.prepare(`INSERT INTO feedings (ts, feeder, portions, grams, source, who, reason, planned) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(f.ts, f.feeder, f.portions, f.grams, f.source, f.who, f.reason, f.planned);
    return Number(r.lastInsertRowid);
  }

  feedings(since: number, until = Number.MAX_SAFE_INTEGER, feeder?: string): Feeding[] {
    const rows = (feeder
      ? this.db.prepare(`SELECT * FROM feedings WHERE feeder = ? AND ts >= ? AND ts < ? ORDER BY ts`).all(feeder, since, until)
      : this.db.prepare(`SELECT * FROM feedings WHERE ts >= ? AND ts < ? ORDER BY ts`).all(since, until)) as any[];
    return rows as Feeding[];
  }

  lastFeeding(feeder: string): Feeding | null {
    return (this.db.prepare(`SELECT * FROM feedings WHERE feeder = ? ORDER BY ts DESC, id DESC LIMIT 1`).get(feeder) as any) ?? null;
  }

  gramsSince(feeder: string, since: number): number {
    const r = this.db.prepare(`SELECT COALESCE(SUM(grams), 0) AS g FROM feedings WHERE feeder = ? AND ts > ?`).get(feeder, since) as any;
    return Number(r.g);
  }

  updateFeedingGrams(id: number, grams: number) { this.db.prepare(`UPDATE feedings SET grams = ? WHERE id = ?`).run(grams, id); }

  deleteFeeding(id: number) { this.db.prepare(`DELETE FROM feedings WHERE id = ?`).run(id); }

  insertEvent(e: AppEvent) {
    this.db.prepare(`INSERT INTO events (ts, feeder, kind, message, who) VALUES (?, ?, ?, ?, ?)`).run(e.ts, e.feeder, e.kind, e.message, e.who ?? null);
  }

  events(limit = 300, feeder?: string, kind?: string, since = 0): AppEvent[] {
    const where = ['ts >= ?']; const args: any[] = [since];
    if (feeder) { where.push('feeder = ?'); args.push(feeder); }
    if (kind) { where.push('kind = ?'); args.push(kind); }
    args.push(limit);
    return this.db.prepare(`SELECT * FROM events WHERE ${where.join(' AND ')} ORDER BY ts DESC, id DESC LIMIT ?`).all(...args) as unknown as AppEvent[];
  }

  insertRefill(r: Refill) {
    this.db.prepare(`INSERT INTO refills (ts, feeder, kind, grams, level_after, who) VALUES (?, ?, ?, ?, ?, ?)`).run(r.ts, r.feeder, r.kind, r.grams, r.levelAfter, r.who);
  }

  lastRefill(feeder: string): Refill | null {
    const r = this.db.prepare(`SELECT * FROM refills WHERE feeder = ? ORDER BY ts DESC, id DESC LIMIT 1`).get(feeder) as any;
    return r ? { ...r, levelAfter: r.level_after } : null;
  }

  refills(feeder: string, since: number): Refill[] {
    return (this.db.prepare(`SELECT * FROM refills WHERE feeder = ? AND ts >= ? ORDER BY ts DESC`).all(feeder, since) as any[]).map(r => ({ ...r, levelAfter: r.level_after }));
  }

  getSetting<T>(key: string): T | null {
    const r = this.db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as any;
    if (!r) return null;
    try { return JSON.parse(r.value) as T; } catch { return null; }
  }

  setSetting(key: string, value: unknown) {
    this.db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, JSON.stringify(value));
  }

  prune(days: number) {
    const limit = Date.now() - days * 86_400_000;
    this.db.prepare(`DELETE FROM feedings WHERE ts < ?`).run(limit);
    this.db.prepare(`DELETE FROM events WHERE ts < ?`).run(limit);
    // l'ultima ricarica di ogni distributore resta: serve per stimare le crocchette rimaste
    this.db.prepare(`DELETE FROM refills WHERE ts < ? AND id NOT IN (SELECT MAX(id) FROM refills GROUP BY feeder)`).run(limit);
  }

  counts() {
    const f = this.db.prepare(`SELECT COUNT(*) AS n, MIN(ts) AS first FROM feedings`).get() as any;
    const e = this.db.prepare(`SELECT COUNT(*) AS n FROM events`).get() as any;
    return { feedings: f.n as number, events: e.n as number, since: (f.first as number | null) ?? null };
  }

  reset() { this.db.exec(`DELETE FROM feedings; DELETE FROM events; DELETE FROM refills;`); this.db.exec('VACUUM'); }
}
