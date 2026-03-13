import Database from "better-sqlite3";

type Db = ReturnType<typeof Database>;

let _db: Db | null = null;

export function initDb(path = "rag_storage.db"): Db {
  if (_db) return _db;
  _db = new Database(path);
  console.log("[DB] SQLite initialized:", path);
  return _db;
}

export function getDb(): Db {
  if (!_db) throw new Error("[DB] Not initialized. Call initDb() first.");
  return _db;
}
