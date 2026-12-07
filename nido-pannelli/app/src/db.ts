import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

/** Archivio: configurazione dei pannelli e diario. */
export class Store {
  private db: DatabaseSync;
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(`${dir}/nido-pannelli.db`);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL, user TEXT);
    `);
  }
  getSetting<T>(key: string): T | null {
    const r = this.db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as any;
    try { return r ? JSON.parse(r.value) : null; } catch { return null; }
  }
  setSetting(key: string, value: unknown) {
    this.db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, JSON.stringify(value));
  }
  keys(prefix: string): string[] {
    return (this.db.prepare(`SELECT key FROM settings WHERE key LIKE ?`).all(`${prefix}%`) as any[]).map(r => String(r.key));
  }
  log(kind: string, message: string, user: string | null = null) {
    this.db.prepare(`INSERT INTO log (ts, kind, message, user) VALUES (?, ?, ?, ?)`).run(Date.now(), kind, message, user);
    this.db.prepare(`DELETE FROM log WHERE ts < ?`).run(Date.now() - 60 * 86400_000);
  }
  logs(limit = 100) { return this.db.prepare(`SELECT * FROM log ORDER BY ts DESC LIMIT ?`).all(limit) as any[]; }
}
