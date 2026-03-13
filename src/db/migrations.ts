import { getDb } from "./sqlite";

function addColumnIfMissing(table: string, column: string, type: string): void {
  const db = getDb();
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    console.log(`[Migration] Adding column "${column}" to "${table}"...`);
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

export function runMigrations(): void {
  const db = getDb();

  // --- Create tables ---
  db.exec(`
    CREATE TABLE IF NOT EXISTS layouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_email TEXT,
      image_url TEXT,
      structure_json TEXT,
      confidence REAL,
      rating INTEGER,
      is_positive_strategy BOOLEAN,
      is_shared BOOLEAN DEFAULT 0,
      share_id TEXT UNIQUE,
      audit_log TEXT,
      input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0,
      cost_brl REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS design_patterns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pattern_name TEXT,
      structure_json TEXT,
      usage_count INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS ai_engines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      api_key TEXT,
      endpoint TEXT,
      timeout INTEGER DEFAULT 30000,
      is_active BOOLEAN DEFAULT 1,
      is_default BOOLEAN DEFAULT 0,
      priority INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_failures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      engine_id INTEGER,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(engine_id) REFERENCES ai_engines(id)
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_email TEXT UNIQUE,
      persistent_rules TEXT,
      skip_realistic_images INTEGER DEFAULT 0,
      gemini_api_key TEXT,
      pollinations_api_key TEXT,
      credit_balance REAL DEFAULT 30.00,
      role TEXT DEFAULT 'USER',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_email TEXT,
      amount_charged REAL,
      real_cost REAL,
      input_tokens INTEGER,
      output_tokens INTEGER,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // --- Column migrations ---
  addColumnIfMissing("layouts", "audit_log", "TEXT");
  addColumnIfMissing("layouts", "input_tokens", "INTEGER DEFAULT 0");
  addColumnIfMissing("layouts", "output_tokens", "INTEGER DEFAULT 0");
  addColumnIfMissing("layouts", "cost_brl", "REAL DEFAULT 0");
  addColumnIfMissing("layouts", "tokens_charged", "INTEGER DEFAULT 0");

  addColumnIfMissing("user_settings", "skip_realistic_images", "INTEGER DEFAULT 0");
  addColumnIfMissing("user_settings", "gemini_api_key", "TEXT");
  addColumnIfMissing("user_settings", "pollinations_api_key", "TEXT");
  addColumnIfMissing("user_settings", "credit_balance", "REAL DEFAULT 30.00");
  addColumnIfMissing("user_settings", "role", "TEXT DEFAULT 'USER'");

  console.log("[Migration] All migrations applied.");
}
