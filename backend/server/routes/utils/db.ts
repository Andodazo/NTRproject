import Database from "better-sqlite3";

const dbPath = process.env.DB_PATH || "../db/ntr.sqlite";

// Nitroは開発中ホットリロードで複数回読み込まれることがあるので
// グローバルに保持して二重生成を防ぐ
const g = globalThis as unknown as { __db?: Database.Database };

export function getDb() {
  if (!g.__db) {
    g.__db = new Database(dbPath);
    g.__db.pragma("journal_mode = WAL");
  }
  return g.__db;
}
