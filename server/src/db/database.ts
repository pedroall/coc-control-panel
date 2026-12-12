import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ClashAccount } from '@coc-panel/shared';
import { DbCipher } from './crypto.js';

export class EncryptedAccountStore {
  private readonly db: DatabaseSync;
  private readonly cipher: DbCipher;

  constructor(dbPath: string, cipher: DbCipher) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.cipher = cipher;
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        encrypted_payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        encrypted_detail TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  listAccounts(): ClashAccount[] {
    const rows = this.db
      .prepare('SELECT encrypted_payload FROM accounts ORDER BY created_at ASC')
      .all() as { encrypted_payload: string }[];

    return rows.map((r) => this.cipher.decryptJson<ClashAccount>(r.encrypted_payload));
  }

  getAccount(id: string): ClashAccount | null {
    const row = this.db
      .prepare('SELECT encrypted_payload FROM accounts WHERE id = ?')
      .get(id) as { encrypted_payload: string } | undefined;
    if (!row) return null;
    return this.cipher.decryptJson<ClashAccount>(row.encrypted_payload);
  }

  saveAccount(account: ClashAccount): ClashAccount {
    const now = new Date().toISOString();
    const toStore: ClashAccount = {
      ...account,
      createdAt: account.createdAt || now,
      updatedAt: now
    };
    const encrypted = this.cipher.encryptJson(toStore);

    this.db
      .prepare(
        `INSERT INTO accounts (id, encrypted_payload, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           encrypted_payload = excluded.encrypted_payload,
           updated_at = excluded.updated_at`
      )
      .run(toStore.id, encrypted, toStore.createdAt, toStore.updatedAt);

    return toStore;
  }

  deleteAccount(id: string): boolean {
    const res = this.db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  logAudit(eventType: string, detail: Record<string, unknown>): void {
    const encrypted = this.cipher.encryptJson(detail);
    this.db
      .prepare('INSERT INTO audit_logs (event_type, encrypted_detail, created_at) VALUES (?, ?, ?)')
      .run(eventType, encrypted, new Date().toISOString());
  }

  close(): void {
    this.db.close();
  }
}
