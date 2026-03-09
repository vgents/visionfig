console.log("[Server] Script starting...");
import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import dotenv from "dotenv";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import sessionFileStore from "session-file-store";
import cors from "cors";
import fs from "fs";
import os from "os";
import { createClient } from "@supabase/supabase-js";

function getLocalNetworkIP(): string | null {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const iface = nets[name];
    if (!iface) continue;
    for (const n of iface) {
      if (n.family === "IPv4" && !n.internal) return n.address;
    }
  }
  return null;
}

const FileStore = sessionFileStore(session);

dotenv.config();

/** Chaves que NUNCA vêm do Supabase - apenas do .env (OAuth, etc.) */
const SECRETS_EXCLUDED_FROM_SUPABASE = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];

/** Load API keys from Supabase app_secrets into process.env (only if not already set) */
async function loadSecretsFromSupabase(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    console.log("[Secrets] Supabase not configured. Using env vars only.");
    return;
  }
  try {
    const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("app_secrets").select("key, value");
    if (error) {
      console.warn("[Secrets] Failed to fetch from Supabase:", error.message);
      return;
    }
    if (!data?.length) {
      console.log("[Secrets] No secrets found in Supabase app_secrets.");
      return;
    }
    let loaded = 0;
    for (const row of data) {
      if (SECRETS_EXCLUDED_FROM_SUPABASE.includes(row.key)) {
        continue; // OAuth: usar apenas .env
      }
      if (row.key && row.value && !process.env[row.key]) {
        process.env[row.key] = row.value;
        loaded++;
        console.log(`[Secrets] Loaded ${row.key} from Supabase.`);
      }
    }
    if (loaded > 0) {
      console.log(`[Secrets] Loaded ${loaded} secret(s) from Supabase.`);
    }
  } catch (err) {
    console.warn("[Secrets] Error loading from Supabase:", err);
  }
}

// Initial placeholder, will be updated from DB or Env
let SESSION_SECRET = process.env.SESSION_SECRET || "";

/** Modelo de cobrança por token: 500 base + (input+output)*20/300 por design. */
const TOKEN_BASE_PER_DESIGN = 500;
const TOKEN_RATE_PER_API_TOKEN = 20 / 300; // 300 API tokens = 20 unidades cliente
/** Taxa fixa de serviço por tela (R$) */
const SERVICE_FEE_BRL = 6.0;
/** Preço Gemini 1.5 Pro: $3.50/1M input, $10.50/1M output. USD→BRL ~5.80 */
const GEMINI_INPUT_USD_PER_TOKEN = 3.5 / 1_000_000;
const GEMINI_OUTPUT_USD_PER_TOKEN = 10.5 / 1_000_000;
const USD_TO_BRL = 5.8;

function tokensChargedForDesign(inputTokens: number, outputTokens: number): number {
  const apiTokens = (inputTokens || 0) + (outputTokens || 0);
  return Math.ceil(TOKEN_BASE_PER_DESIGN + apiTokens * TOKEN_RATE_PER_API_TOKEN);
}

/** Custo estimado em BRL dos tokens consumidos (Gemini 1.5 Pro) */
function tokenCostBrl(inputTokens: number, outputTokens: number): number {
  const costUsd = (inputTokens || 0) * GEMINI_INPUT_USD_PER_TOKEN + (outputTokens || 0) * GEMINI_OUTPUT_USD_PER_TOKEN;
  return costUsd * USD_TO_BRL;
}

/** Valor total a debitar: custo dos tokens + taxa de serviço R$ 6 */
function amountToDebitBrl(inputTokens: number, outputTokens: number): number {
  const cost = tokenCostBrl(inputTokens, outputTokens);
  return Math.round((cost + SERVICE_FEE_BRL) * 100) / 100;
}

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
// Normalize APP_URL: trim, remove trailing slash
const APP_URL = (process.env.APP_URL || "http://localhost:3000").trim().replace(/\/$/, "");

console.log("--- [Auth Setup] Configuração OAuth (início) ---");
console.log("[Auth Setup] APP_URL:", JSON.stringify(APP_URL), "(comprimento:", APP_URL.length, ")");
console.log("[Auth Setup] redirect_uri completo:", `${APP_URL}/api/auth/google/callback`);
console.log("[Auth Setup] GOOGLE_CLIENT_ID:", GOOGLE_CLIENT_ID ? `${GOOGLE_CLIENT_ID.slice(0, 15)}...` : "VAZIO");
console.log("[Auth Setup] GOOGLE_CLIENT_SECRET:", GOOGLE_CLIENT_SECRET ? "***configurado***" : "VAZIO");
if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
  console.error("[Auth Setup] ERRO: GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET faltando no .env");
} else {
  console.log("[Auth Setup] OK: Credenciais Google detectadas.");
}
console.log("--- [Auth Setup] Fim ---");

const oauth2Client = new OAuth2Client(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  `${APP_URL}/api/auth/google/callback`
);

let db: any;

/** Gera UUID determinístico a partir do Google sub (id único do usuário no Google) */
function googleSubToUuid(sub: string): string {
  const hash = crypto.createHash('sha256').update('google-oauth:' + sub).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** Supabase client para admin_users/users (usa service_role) */
function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Valida se email é admin: 1) Supabase admin_users 2) user_settings.role (fallback) */
async function isUserAdmin(email: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data } = await supabase.from("admin_users").select("email").eq("email", email).maybeSingle();
      if (data) return true;
    } catch (e) {
      console.warn("[Admin] Supabase admin_users check failed:", e);
    }
  }
  if (db) {
    const row = db.prepare("SELECT role FROM user_settings WHERE user_email = ?").get(email);
    return row?.role === "ADMIN";
  }
  return false;
}

/** Middleware: bloqueia se não for admin (validação dupla) */
async function requireAdmin(req: any, res: any, next: any) {
  const user = (req.session as any)?.user;
  if (!user?.email) {
    return res.status(401).json({ error: "Não autenticado" });
  }
  const admin = await isUserAdmin(user.email);
  if (!admin) {
    return res.status(403).json({ error: "Acesso negado. Apenas administradores." });
  }
  (req as any).isAdmin = true;
  next();
}

async function startServer() {
  console.log("[Server] Starting initialization...");

  await loadSecretsFromSupabase();
  
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (key && (key.includes("placeholder") || key.includes("sua_") || key.length < 50)) {
    console.warn("[Server] SUPABASE_SERVICE_ROLE_KEY parece placeholder. Usuários Google não serão gravados em public.users. Obtenha a chave em: Supabase Dashboard > Settings > API > service_role");
  }
  
  try {
    console.log("[Server] Opening database...");
    db = new Database("rag_storage.db");
    
    // Initialize RAG storage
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
        audit_log TEXT, -- JSON string of AI attempts and results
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
        type TEXT NOT NULL, -- 'realistic', 'illustration', 'mockup', etc.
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
        amount_charged REAL, -- R$ 6.00
        real_cost REAL,      -- Cost in BRL based on tokens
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

    // Handle SESSION_SECRET persistence
    if (!process.env.SESSION_SECRET) {
      const row = db.prepare("SELECT value FROM app_config WHERE key = ?").get("session_secret");
      if (row) {
        SESSION_SECRET = row.value;
        console.log("[Server] SESSION_SECRET loaded from database.");
      } else {
        SESSION_SECRET = crypto.randomBytes(32).toString('hex');
        db.prepare("INSERT INTO app_config (key, value) VALUES (?, ?)").run("session_secret", SESSION_SECRET);
        console.log("[Server] New SESSION_SECRET generated and saved to database.");
      }
    } else {
      SESSION_SECRET = process.env.SESSION_SECRET;
      console.log("[Server] SESSION_SECRET loaded from environment.");
    }

    console.log("[Server] Database initialized.");
    
    // Migration: Add audit_log column to layouts if it doesn't exist
    try {
      const tableInfo = db.prepare("PRAGMA table_info(layouts)").all();
      const columnExists = tableInfo.some((col: any) => col.name === 'audit_log');
      if (!columnExists) {
        console.log("[Server] Migration: Adding audit_log column to layouts table...");
        db.exec("ALTER TABLE layouts ADD COLUMN audit_log TEXT;");
        console.log("[Server] Migration: audit_log column added successfully.");
      }
    } catch (migrationError) {
      console.error("[Server] Migration failed:", migrationError);
    }

    // Migration: Add skip_realistic_images column to user_settings if it doesn't exist
    try {
      const tableInfo = db.prepare("PRAGMA table_info(user_settings)").all();
      const columnExists = tableInfo.some((col: any) => col.name === 'skip_realistic_images');
      if (!columnExists) {
        console.log("[Server] Migration: Adding skip_realistic_images column to user_settings table...");
        db.exec("ALTER TABLE user_settings ADD COLUMN skip_realistic_images INTEGER DEFAULT 0;");
        console.log("[Server] Migration: skip_realistic_images column added successfully.");
      }
    } catch (migrationError) {
      console.error("[Server] Migration failed (skip_realistic_images):", migrationError);
    }

    // Migration: Add token and cost columns to layouts if they don't exist
    try {
      const tableInfo = db.prepare("PRAGMA table_info(layouts)").all();
      const columnsToAdd = [
        { name: 'input_tokens', type: 'INTEGER DEFAULT 0' },
        { name: 'output_tokens', type: 'INTEGER DEFAULT 0' },
        { name: 'cost_brl', type: 'REAL DEFAULT 0' },
        { name: 'tokens_charged', type: 'INTEGER DEFAULT 0' }
      ];
      
      for (const col of columnsToAdd) {
        if (!tableInfo.some((c: any) => c.name === col.name)) {
          console.log(`[Server] Migration: Adding ${col.name} column to layouts table...`);
          db.exec(`ALTER TABLE layouts ADD COLUMN ${col.name} ${col.type};`);
        }
      }
    } catch (migrationError) {
      console.error("[Server] Migration failed (layouts tokens):", migrationError);
    }

    // Migration: Add gemini_api_key column to user_settings if it doesn't exist
    try {
      const tableInfo = db.prepare("PRAGMA table_info(user_settings)").all();
      const columnExists = tableInfo.some((col: any) => col.name === 'gemini_api_key');
      if (!columnExists) {
        console.log("[Server] Migration: Adding gemini_api_key column to user_settings table...");
        db.exec("ALTER TABLE user_settings ADD COLUMN gemini_api_key TEXT;");
        console.log("[Server] Migration: gemini_api_key column added successfully.");
      }
      
      // Add credit_balance and role
      if (!tableInfo.some((col: any) => col.name === 'credit_balance')) {
        console.log("[Server] Migration: Adding credit_balance column...");
        db.exec("ALTER TABLE user_settings ADD COLUMN credit_balance REAL DEFAULT 30.00;");
      }
      if (!tableInfo.some((col: any) => col.name === 'role')) {
        console.log("[Server] Migration: Adding role column...");
        db.exec("ALTER TABLE user_settings ADD COLUMN role TEXT DEFAULT 'USER';");
        db.prepare("UPDATE user_settings SET role = 'ADMIN' WHERE user_email = ?").run('vieirajjr@gmail.com');
      }
    } catch (migrationError) {
      console.error("[Server] Migration failed (gemini_api_key/credits):", migrationError);
    }
    // Migration: Add pollinations_api_key column to user_settings if it doesn't exist
    try {
      const tableInfo = db.prepare("PRAGMA table_info(user_settings)").all();
      const columnExists = tableInfo.some((col: any) => col.name === 'pollinations_api_key');
      if (!columnExists) {
        console.log("[Server] Migration: Adding pollinations_api_key column to user_settings table...");
        db.exec("ALTER TABLE user_settings ADD COLUMN pollinations_api_key TEXT;");
        console.log("[Server] Migration: pollinations_api_key column added successfully.");
      }
    } catch (migrationError) {
      console.error("[Server] Migration failed (pollinations_api_key):", migrationError);
    }
  } catch (dbInitError) {
    console.error("[Server] Database initialization failed:", dbInitError);
  }

  // Ensure sessions directory exists
  if (!fs.existsSync('./sessions')) {
    console.log("[Server] Creating sessions directory...");
    fs.mkdirSync('./sessions', { recursive: true });
  }

  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1); // Trust first proxy (Cloud Run/Nginx)
  
  // Seed default AI engines
  if (db) {
    try {
      console.log("[Server] Seeding AI engines...");
      
      // Fetch global keys: app_config (SQLite) > process.env (from .env or Supabase)
      let globalGemini = db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key");
      const globalPollinations = db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_pollinations_api_key");

      const engines = [
        { 
          name: 'Nano Bananas Gemini', 
          type: 'realistic', 
          endpoint: 'gemini', 
          api_key: globalGemini?.value || process.env.GEMINI_API_KEY || '',
          is_default: 1, 
          is_active: 1,
          priority: 10 
        },
        { 
          name: 'Pollinations.ai', 
          type: 'all', 
          endpoint: 'https://image.pollinations.ai/prompt/{prompt}', 
          api_key: globalPollinations?.value || process.env.POLLINATIONS_API_KEY || '', 
          is_default: 0, 
          is_active: 1,
          priority: 100 
        },
        { 
          name: 'Pollinations.ai (Turbo)', 
          type: 'all', 
          endpoint: 'https://image.pollinations.ai/prompt/{prompt}?model=turbo', 
          api_key: globalPollinations?.value || process.env.POLLINATIONS_API_KEY || '', 
          is_default: 0, 
          is_active: 1,
          priority: 90 
        }
      ];

      // Clear existing and re-seed to ensure only requested engines exist
      db.prepare("DELETE FROM ai_engines").run();
      const insert = db.prepare("INSERT INTO ai_engines (name, type, endpoint, api_key, is_default, is_active, priority) VALUES (?, ?, ?, ?, ?, ?, ?)");
      engines.forEach(e => {
        insert.run(e.name, e.type, e.endpoint, e.api_key || '', e.is_default, e.is_active, e.priority);
        console.log(`[Server] Seeded engine: ${e.name} (Key: ${e.api_key ? e.api_key.substring(0, 6) + '...' : 'NONE'})`);
      });
      console.log("[Server] AI engines seeded successfully with preserved keys.");
    } catch (dbError) {
      console.error("[Server] Database seeding failed:", dbError);
    }
  }

  app.use(express.json({ limit: '50mb' }));
  app.use(cookieParser());
  
  // CORS: localhost, .run.app, supabase.co (app hospedado)
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (origin.includes('localhost') || origin.endsWith('.run.app') || origin.includes('supabase.co')) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true
  }));

  const sessionStore = new FileStore({
    path: './sessions',
    ttl: 24 * 60 * 60,
    retries: 0, // Disable retries to avoid "will retry" log noise for expired sessions
    reapInterval: 600, 
    logFn: (msg: string) => {
      // Suppress ENOENT logs as they are expected for expired/invalid sessions
      if (msg.includes('ENOENT')) return;
      console.log(`[Session Store] ${msg}`);
    }
  });

  const isLocalhost = !process.env.APP_URL || process.env.APP_URL.includes('localhost');
  app.use(session({
    store: sessionStore,
    secret: SESSION_SECRET,
    resave: true,
    saveUninitialized: true,
    proxy: true,
    cookie: {
      secure: !isLocalhost,
      sameSite: isLocalhost ? 'lax' : 'none',
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000
    }
  }));

  // Supabase Auth bridge - registrar cedo para garantir que a rota exista
  app.post("/api/auth/supabase-session", async (req, res) => {
    const { access_token } = req.body || {};
    if (!access_token) return res.status(400).json({ error: "access_token obrigatório" });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

    try {
      const { data: { user: supabaseUser }, error } = await supabase.auth.getUser(access_token);
      if (error || !supabaseUser) return res.status(401).json({ error: "Token inválido ou expirado" });

      const userData = {
        id: supabaseUser.id,
        name: supabaseUser.user_metadata?.full_name || supabaseUser.email?.split("@")[0],
        email: supabaseUser.email!,
        picture: supabaseUser.user_metadata?.avatar_url || null,
      };
      (req.session as any).user = userData;

      await new Promise<void>((resolve, reject) => {
        req.session.save((err: any) => err ? reject(err) : resolve());
      });

      res.json({ success: true, sessionId: req.sessionID });
    } catch (e) {
      console.error("[Auth Supabase] Session bridge error:", e);
      res.status(500).json({ error: "Falha ao criar sessão" });
    }
  });

  // Log all requests for debugging (placed AFTER session)
  app.use((req, res, next) => {
    console.log(`[Request] ${req.method} ${req.path} - SessionID: ${req.sessionID}`);
    next();
  });

  // Session Bridge Middleware: If cookie is blocked by browser (third-party context),
  // try to restore session from X-Session-ID header.
  app.use((req, res, next) => {
    const headerSessionId = req.headers['x-session-id'] as string;
    const hasUser = !!(req.session as any).user;
    
    if (headerSessionId && !hasUser) {
      console.log(`[Session Bridge] Attempting restoration for ID: ${headerSessionId}`);
      sessionStore.get(headerSessionId, (err, sessionData) => {
        if (!err && sessionData && (sessionData as any).user) {
          (req.session as any).user = (sessionData as any).user;
          // Force save to ensure the new session (the one with the cookie) gets the user data
          req.session.save((saveErr) => {
            if (saveErr) console.error("[Session Bridge] Save error:", saveErr);
            console.log(`[Session Bridge] SUCCESS: Restored user ${sessionData.user.email}`);
            next();
          });
        } else {
          // If the session file is missing (ENOENT), it's just an expired or invalid session
          const isMissing = err && (err as any).code === 'ENOENT';
          if (isMissing) {
            console.log(`[Session Bridge] Session ${headerSessionId} not found or expired.`);
          } else {
            console.log(`[Session Bridge] FAILED: ${err || 'Session not found in store'}`);
          }
          next();
        }
      });
    } else {
      next();
    }
  });

  // Debug middleware to check session
  app.use((req, res, next) => {
    console.log(`[Session Debug] Path: ${req.path}, HasUser: ${!!(req.session as any).user}`);
    next();
  });

  // --- Auth Routes ---

  app.get("/api/auth/google/url", (req, res) => {
    const redirectUri = `${APP_URL}/api/auth/google/callback`;
    const client = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirectUri);
    const state = Buffer.from(JSON.stringify({ redirectUri })).toString('base64');

    const url = client.generateAuthUrl({
      access_type: "offline",
      scope: [
        "https://www.googleapis.com/auth/userinfo.profile",
        "https://www.googleapis.com/auth/userinfo.email",
        "openid"
      ],
      prompt: "consent",
      state: state,
      redirect_uri: redirectUri
    });

    // --- DEBUG: Log para encontrar erro OAuth 400 ---
    const urlObj = new URL(url);
    const urlRedirectUri = urlObj.searchParams.get("redirect_uri");
    const urlClientId = urlObj.searchParams.get("client_id");
    console.log("--- [Auth DEBUG] Valores que serão enviados ao Google ---");
    console.log("[Auth DEBUG] client_id:", urlClientId ? "OK (" + String(urlClientId).slice(0, 25) + "...)" : "VAZIO - Google retorna 400!");
    console.log("[Auth DEBUG] redirect_uri:", urlRedirectUri || "VAZIO - Google retorna 400!");
    console.log("[Auth DEBUG] Copie o redirect_uri acima e confira no Google Console > Credentials > URIs de redirecionamento");
    console.log("[Auth DEBUG] Deve ser EXATAMENTE igual (sem aspas, sem espaço, sem barra no final)");
    if (!urlRedirectUri || !urlClientId) {
      console.log("[Auth DEBUG] PROBLEMA: Algum parâmetro está vazio. Verifique .env");
    }
    console.log("--- [Auth DEBUG] Fim ---");

    res.json({ url });
  });

  app.get("/api/auth/google/callback", async (req, res) => {
    const { code, state, error: oauthError } = req.query;

    console.log("--- [Auth Callback DEBUG] Google redirecionou para cá ---");
    console.log("[Auth Callback] code:", code ? "recebido" : "ausente");
    console.log("[Auth Callback] error (do Google):", oauthError || "nenhum");
    console.log("[Auth Callback] URL completa recebida:", req.originalUrl?.slice(0, 80) + "...");
    if (oauthError) {
      console.log("[Auth Callback] Se error=access_denied, o usuário cancelou. Se redirect_uri, verifique o Google Console.");
    }
    console.log("--- [Auth Callback DEBUG] Fim ---");

    // Recover the exact redirectUri used to start the flow
    let redirectUri = `${APP_URL}/api/auth/google/callback`;
    if (state) {
      try {
        const decoded = JSON.parse(Buffer.from(state as string, 'base64').toString());
        if (decoded.redirectUri) redirectUri = decoded.redirectUri;
      } catch (e) {
        console.error("[Auth] Failed to decode state:", e);
      }
    }

    try {
      const client = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirectUri);
      const { tokens } = await client.getToken(code as string);
      client.setCredentials(tokens);

      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token!,
        audience: GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();

      if (payload) {
        const googleId = googleSubToUuid(String(payload.sub ?? payload.email ?? crypto.randomUUID()));
        const userData = {
          id: googleId,
          name: payload.name,
          email: payload.email,
          picture: payload.picture,
          tokens: tokens
        };
        (req.session as any).user = userData;
        
        console.log(`[Auth Callback] SessionID: ${req.sessionID}, User: ${payload.email}, ID: ${googleId}`);
        
        // Gravar usuário Google em public.users ANTES do save (para garantir execução)
        const supabase = getSupabaseAdmin();
        if (!supabase) {
          console.warn("[Auth Callback] Supabase não configurado (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env)");
        } else if (payload.email) {
          try {
            const role = await isUserAdmin(payload.email) ? "ADMIN" : "USER";
            const { data: existing, error: selectErr } = await supabase.from("users").select("id").eq("email", payload.email).maybeSingle();
            if (selectErr) {
              console.error("[Auth Callback] Supabase select error:", selectErr.message, selectErr);
            } else {
              const row = { email: payload.email, name: payload.name ?? null, picture: payload.picture ?? null, role, last_login_at: new Date().toISOString() };
              const userId = existing?.id ?? googleId;
              if (existing) {
                const { error: updateErr } = await supabase.from("users").update(row).eq("email", payload.email);
                if (updateErr) console.error("[Auth Callback] Supabase update error:", updateErr.message, updateErr);
                else console.log(`[Auth Callback] User updated in Supabase: ${payload.email}`);
              } else {
                const { error: insertErr } = await supabase.from("users").insert({ ...row, id: googleId });
                if (insertErr) console.error("[Auth Callback] Supabase insert error:", insertErr.message, insertErr);
                else console.log(`[Auth Callback] User inserted in Supabase: ${payload.email}`);
              }
              // Criar carteira e uso (user_usage, wallets) para usuário Google
              const { error: usageInsertErr } = await supabase.from("user_usage").upsert({ user_id: userId }, { onConflict: "user_id" });
              if (usageInsertErr) console.error("[Auth Callback] user_usage insert:", usageInsertErr.message);
              const { error: walletInsertErr } = await supabase.from("wallets").upsert({ user_id: userId }, { onConflict: "user_id" });
              if (walletInsertErr) console.error("[Auth Callback] wallets insert:", walletInsertErr.message);
            }
          } catch (e) {
            console.error("[Auth Callback] Supabase sync failed:", e);
          }
        }
        
        req.session.save((err) => {
          if (err) console.error("Session save error:", err);
          
          const sid = req.sessionID || (req.session as any).id;
          const authMessage = JSON.stringify({ 
            type: 'OAUTH_AUTH_SUCCESS', 
            sessionId: sid 
          });
          
          console.log(`[Auth Callback] Sending SessionID to popup: ${sid}`);
          
          res.send(`
            <html>
              <head>
                <title>Autenticando...</title>
                <style>
                  body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #050505; color: white; margin: 0; }
                  .loader { border: 3px solid rgba(255,255,255,0.1); border-top: 3px solid #8b5cf6; border-radius: 50%; width: 30px; height: 30px; animation: spin 1s linear infinite; }
                  @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                </style>
              </head>
              <body>
                <div class="loader"></div>
                <script>
                  (function() {
                    if (window.opener) {
                      const msg = ${authMessage};
                      window.opener.postMessage(msg, '*');
                      // Wait a bit to ensure message is sent
                      setTimeout(() => window.close(), 500);
                    } else {
                      window.location.href = '/';
                    }
                  })();
                </script>
              </body>
            </html>
          `);
        });
      } else {
        res.status(400).send("Invalid payload from Google");
      }
    } catch (error) {
      console.error("Google Auth Error:", error);
      res.status(500).send("Authentication failed");
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    const user = (req.session as any).user;
    if (!user) return res.json(null);

    try {
      // 1. Validar role: Supabase admin_users (fonte) + user_settings (fallback)
      const isAdmin = await isUserAdmin(user.email);
      user.role = isAdmin ? "ADMIN" : "USER";

      // 2. Sync user no Supabase public.users + garantir usage/wallet (user_usage, wallets)
      const supabase = getSupabaseAdmin();
      let userId = user.id;
      if (supabase) {
        const { data: existing, error: selectErr } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
        const payload = { email: user.email, name: user.name, picture: user.picture, role: user.role, last_login_at: new Date().toISOString() };
        if (selectErr) console.error("[Auth /me] Supabase select error:", selectErr.message);
        else if (existing) {
          userId = existing.id;
          const { error: updateErr } = await supabase.from("users").update(payload).eq("email", user.email);
          if (updateErr) console.error("[Auth /me] Supabase update error:", updateErr.message);
        } else {
          userId = user.id || crypto.randomUUID();
          const { error: insertErr } = await supabase.from("users").insert({ ...payload, id: userId });
          if (insertErr) console.error("[Auth /me] Supabase insert error:", insertErr.message);
        }
        // Usuário Google: não existe em profiles (auth.users). Backend serve usage/wallet de user_usage, wallets.
        // Usuário Supabase Auth: existe em profiles. Frontend busca de user_usage/wallets via RLS.
        if (userId) {
          const { error: uErr } = await supabase.from("user_usage").upsert({ user_id: userId }, { onConflict: "user_id" });
          if (uErr) console.error("[Auth /me] user_usage upsert:", uErr.message);
          const { data: existingWallet } = await supabase.from("wallets").select("user_id").eq("user_id", userId).maybeSingle();
          if (!existingWallet) {
            const { error: insErr } = await supabase.from("wallets").insert({ user_id: userId, tokens_balance: 600, tokens_used: 0 });
            if (insErr) {
              const fallback = await supabase.from("wallets").insert({ user_id: userId });
              if (fallback.error) console.error("[Auth /me] wallets insert:", fallback.error.message);
            }
          } else {
            const { error: wErr } = await supabase.from("wallets").update({ updated_at: new Date().toISOString() }).eq("user_id", userId);
            if (wErr) console.error("[Auth /me] wallets update:", wErr.message);
          }
          const { data: usageRow } = await supabase.from("user_usage").select("*").eq("user_id", userId).maybeSingle();
          const { data: walletRow } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
          if (usageRow) (user as any).usage = usageRow;
          if (walletRow) (user as any).wallet = walletRow;
          (user as any).profile = { id: userId, full_name: user.name, avatar_url: user.picture, email: user.email, updated_at: new Date().toISOString() };
        }
      }

      // 3. Sync user_settings (SQLite) - créditos e role
      if (db) {
        const settings = db.prepare("SELECT credit_balance, role FROM user_settings WHERE user_email = ?").get(user.email);
        if (settings) {
          user.credit_balance = settings.credit_balance;
          db.prepare("UPDATE user_settings SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE user_email = ?").run(user.role, user.email);
        } else {
          db.prepare("INSERT INTO user_settings (user_email, credit_balance, role) VALUES (?, 0, ?)").run(user.email, user.role);
          user.credit_balance = 0;
        }

        if (user.role === "ADMIN") {
          const profitData = db.prepare(`SELECT SUM(amount_charged) as total_charged, SUM(real_cost) as total_cost FROM transactions`).get();
          user.total_profit = ((profitData as any)?.total_charged || 0) - ((profitData as any)?.total_cost || 0);
        }
      }
    } catch (e) {
      console.error("Failed to sync user", e);
    }
    res.json(user);
  });

  // Atualizar uso (user_usage - Google e Supabase Auth)
  app.post("/api/user/usage", async (req, res) => {
    const user = (req.session as any).user;
    if (!user?.email) return res.status(401).json({ error: "Não autenticado" });
    const { designs_generated, total_credits, increment } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    const { data: u } = await supabase.from("users").select("id").eq("email", user.email).single();
    if (!u) return res.status(404).json({ error: "Usuário não encontrado" });
    const { data: cur } = await supabase.from("user_usage").select("*").eq("user_id", u.id).single();
    if (!cur) return res.status(404).json({ error: "Usage não encontrado" });
    const newGenerated = designs_generated ?? (increment ? cur.designs_generated + increment : cur.designs_generated);
    const newCredits = total_credits ?? cur.total_credits;
    const { data: updated, error } = await supabase.from("user_usage").update({ designs_generated: newGenerated, total_credits: newCredits }).eq("user_id", u.id).select().single();
    if (error) return res.status(500).json({ error: error.message });
    res.json(updated);
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) return res.status(500).json({ error: "Logout failed" });
      res.clearCookie('connect.sid');
      res.json({ success: true });
    });
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Wallet: GET - retorna carteira do usuário (cria se não existir)
  app.get("/api/wallet", async (req, res) => {
    const user = (req.session as any).user;
    if (!user?.email) return res.status(401).json({ error: "Não autenticado" });
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
      if (!u) return res.status(404).json({ error: "Usuário não encontrado" });
      let { data: w } = await supabase.from("wallets").select("*").eq("user_id", u.id).maybeSingle();
      if (!w) {
        const { error: insErr } = await supabase.from("wallets").insert({ user_id: u.id, tokens_balance: 600, tokens_used: 0 });
        if (insErr) return res.status(500).json({ error: "Falha ao criar carteira" });
        const { data: created } = await supabase.from("wallets").select("*").eq("user_id", u.id).maybeSingle();
        w = created;
      }
      res.json(w || { balance: 0, tokens_balance: 600, tokens_used: 0, currency: "BRL" });
    } catch (e) {
      console.error("[Wallet GET]", e);
      res.status(500).json({ error: "Falha ao buscar carteira" });
    }
  });

  // Packages: listar pacotes à venda (Supabase ou fallback)
  app.get("/api/packages", async (_req, res) => {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { data, error } = await supabase.from("packages").select("*").eq("is_active", true).order("sort_order");
        if (!error && data?.length) return res.json(data);
      } catch (e) {
        console.warn("[Packages] Supabase error:", e);
      }
    }
    const fallback = [
      { id: "1", name: "Standard", slug: "standard", price_brl: 29.9, tokens_included: 3000, balance_brl: 29.9, features: ["3.000 tokens", "~6 designs"], is_popular: false, sort_order: 1 },
      { id: "2", name: "Premium", slug: "premium", price_brl: 59.9, tokens_included: 8000, balance_brl: 59.9, features: ["8.000 tokens", "~16 designs", "Melhor custo/token"], is_popular: true, sort_order: 2 },
      { id: "3", name: "Ultimate", slug: "ultimate", price_brl: 99.9, tokens_included: 15000, balance_brl: 99.9, features: ["15.000 tokens", "~30 designs"], is_popular: false, sort_order: 3 },
    ];
    res.json(fallback);
  });

  // Payment: retornar Public Key para o frontend (MercadoPago.js)
  app.get("/api/payment/public-key", async (_req, res) => {
    const key = process.env.MERCADOPAGO_PUBLIC_KEY || "";
    res.json({ publicKey: key || null });
  });

  // Payment: criar pagamento Mercado Pago (Pix ou Cartão)
  app.post("/api/payment/create", async (req, res) => {
    const user = (req.session as any).user;
    if (!user?.email) return res.status(401).json({ error: "Não autenticado" });
    const { package_id, payment_method, card_token, package_slug, payment_method_id, issuer_id, installments, payer_identification_type, payer_identification_number } = req.body || {};
    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (!accessToken) return res.status(500).json({ error: "Mercado Pago não configurado" });

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

    let pkg: { id: string; name: string; price_brl: number; tokens_included: number; balance_brl: number } | null = null;
    if (package_id || package_slug) {
      const { data } = package_id
        ? await supabase.from("packages").select("id, name, price_brl, tokens_included, balance_brl").eq("id", package_id).single()
        : await supabase.from("packages").select("id, name, price_brl, tokens_included, balance_brl").eq("slug", package_slug).single();
      pkg = data;
    }
    if (!pkg) return res.status(400).json({ error: "Pacote não encontrado" });

    const amount = Number(pkg.price_brl ?? pkg.balance_brl ?? 0);
    if (amount <= 0) return res.status(400).json({ error: "Valor inválido" });

    const { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
    if (!u) return res.status(404).json({ error: "Usuário não encontrado" });

    const externalRef = `pkg_${pkg.id}_${u.id}_${Date.now()}`;

    const body: Record<string, unknown> = {
      transaction_amount: amount,
      description: `Pacote ${pkg.name} - ${pkg.tokens_included} tokens`,
      external_reference: externalRef,
      payer: { email: user.email },
    };

    if (payment_method === "pix") {
      body.payment_method_id = "pix";
    } else if (payment_method === "card" && card_token) {
      body.payment_method_id = payment_method_id || "visa";
      body.token = card_token;
      body.installments = installments || 1;
      if (issuer_id) body.issuer_id = Number(issuer_id);
      if (payer_identification_type && payer_identification_number) {
        (body.payer as any).identification = { type: payer_identification_type, number: payer_identification_number };
      }
    } else {
      return res.status(400).json({ error: "Meio de pagamento inválido" });
    }

    try {
      const idempotencyKey = crypto.randomUUID();
      const mpRes = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          "X-Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      let mpData: any = {};
      try {
        const text = await mpRes.text();
        mpData = text ? JSON.parse(text) : {};
      } catch (parseErr) {
        console.error("[Payment] MP response parse error:", parseErr);
        return res.status(500).json({ error: "Resposta inválida do Mercado Pago" });
      }

      if (!mpRes.ok) {
        console.error("[Payment] MP error:", mpRes.status, mpData);
        const msg = mpData.message || mpData.error || mpData.cause || "Falha ao criar pagamento";
        const detail = mpData.status_detail ? ` (${mpData.status_detail})` : "";
        return res.status(400).json({ error: msg + detail });
      }

      try {
        const txDataFull = {
          user_id: u.id,
          amount,
          status: mpData.status || "pending",
          payment_method: payment_method,
          mercado_pago_id: String(mpData.id || ""),
          external_reference: externalRef,
          description: `Pacote ${pkg.name}`,
          package_id: pkg.id,
          tokens_included: pkg.tokens_included ?? 0,
          package_name: pkg.name,
        };
        const txRes = await supabase.from("transactions").insert(txDataFull as any);
        if (txRes.error) {
          const txDataBasic = { user_id: u.id, amount, status: mpData.status || "pending", payment_method, mercado_pago_id: String(mpData.id || ""), external_reference: externalRef, description: `Pacote ${pkg.name}` };
          const txRes2 = await supabase.from("transactions").insert(txDataBasic as any);
          if (txRes2.error) console.warn("[Payment] transactions insert:", txRes2.error.message);
        }
      } catch (txErr: any) {
        console.warn("[Payment] transactions insert error:", txErr?.message || txErr);
      }

      if (mpData.status === "approved") {
        await applyPaymentToWallet(supabase, u.id, amount, pkg.tokens_included);
        return res.json({ success: true, status: "approved", payment_id: mpData.id, wallet_updated: true });
      }

      if (payment_method === "pix" && mpData.point_of_interaction) {
        return res.json({
          success: true,
          status: "pending",
          payment_id: mpData.id,
          qr_code: mpData.point_of_interaction?.transaction_data?.qr_code,
          qr_code_base64: mpData.point_of_interaction?.transaction_data?.qr_code_base64,
          ticket_url: mpData.point_of_interaction?.transaction_data?.ticket_url,
        });
      }

      res.json({ success: true, status: mpData.status || "pending", payment_id: mpData.id });
    } catch (e: any) {
      console.error("[Payment] Create error:", e);
      const msg = e?.message || (typeof e === "string" ? e : "Falha ao processar pagamento");
      res.status(500).json({ error: msg });
    }
  });

  // Webhook Mercado Pago (notificações de pagamento)
  app.post("/api/payment/webhook", async (req, res) => {
    res.status(200).send("OK");
    const data = req.body;
    if (data?.type === "payment" && data?.data?.id) {
      const paymentId = data.data.id;
      try {
        const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
        if (!accessToken) return;
        const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const payment = await mpRes.json();
        if (payment.status === "approved" && payment.external_reference) {
          const match = payment.external_reference.match(/^pkg_(.+)_(.+)_(\d+)$/);
          if (match) {
            const [, pkgId, userId] = match;
            const supabase = getSupabaseAdmin();
            if (supabase) {
              const { data: pkg } = await supabase.from("packages").select("tokens_included, price_brl").eq("id", pkgId).single();
              if (pkg) {
                await applyPaymentToWallet(supabase, userId, Number(payment.transaction_amount), pkg.tokens_included);
                await supabase.from("transactions").update({ status: "approved" }).eq("mercado_pago_id", String(paymentId));
              }
            }
          }
        }
      } catch (e) {
        console.error("[Payment Webhook]", e);
      }
    }
  });

  async function applyPaymentToWallet(
    supabase: ReturnType<typeof createClient>,
    userId: string,
    amountBRL: number,
    tokensToAdd: number
  ) {
    const { data: w } = await supabase.from("wallets").select("balance, tokens_balance").eq("user_id", userId).maybeSingle();
    const curBal = Number(w?.balance ?? 0);
    const curTokens = Math.floor(Number((w as any)?.tokens_balance ?? 0));
    await supabase.from("wallets").update({
      balance: curBal + amountBRL,
      tokens_balance: curTokens + tokensToAdd,
      updated_at: new Date().toISOString(),
    }).eq("user_id", userId);
  }

  // Wallet: Recarga (BRL + tokens). balance = reais, tokens_balance = tokens.
  app.post("/api/wallet/topup", async (req, res) => {
    const user = (req.session as any).user;
    if (!user?.email) return res.status(401).json({ error: "Não autenticado" });
    const { tokens, amount } = req.body || {};
    const amtBRL = Math.max(0, Number(amount) ?? 0);
    const tokensToAdd = Math.max(0, Math.floor(Number(tokens) ?? 0));
    if (amtBRL <= 0 && tokensToAdd <= 0) return res.status(400).json({ error: "Valor inválido" });
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
      if (!u) return res.status(404).json({ error: "Usuário não encontrado" });
      const { data: w } = await supabase.from("wallets").select("balance, tokens_balance, tokens_used").eq("user_id", u.id).maybeSingle();
      const curBal = Number(w?.balance ?? 0);
      const curTokens = Math.floor(Number((w as any)?.tokens_balance ?? 0));
      const newBal = curBal + amtBRL;
      const newTokens = curTokens + tokensToAdd;
      const updatePayload: Record<string, unknown> = {
        balance: newBal,
        updated_at: new Date().toISOString()
      };
      if (tokensToAdd > 0) (updatePayload as any).tokens_balance = newTokens;
      const { error } = await supabase.from("wallets").update(updatePayload).eq("user_id", u.id);
      if (error) return res.status(500).json({ error: error.message });
      if (db && amtBRL > 0) {
        db.prepare("INSERT OR IGNORE INTO user_settings (user_email, credit_balance, role) VALUES (?, 0, 'USER')").run(user.email);
        db.prepare("UPDATE user_settings SET credit_balance = credit_balance + ? WHERE user_email = ?").run(amtBRL, user.email);
      }
      res.json({ success: true, balance: newBal, tokens_balance: newTokens });
    } catch (e) {
      console.error("[Wallet TopUp]", e);
      res.status(500).json({ error: "Falha ao processar recarga" });
    }
  });

  // Usage: Débito de tokens ao concluir análise (chamado pelo frontend)
  app.post("/api/usage/debit", async (req, res) => {
    const user = (req.session as any).user;
    if (!user?.email) return res.status(401).json({ error: "Não autenticado" });
    const { input_tokens, output_tokens, cost_brl, idempotency_key } = req.body || {};
    const inputTokens = Math.max(0, Math.floor(Number(input_tokens) ?? 0));
    const outputTokens = Math.max(0, Math.floor(Number(output_tokens) ?? 0));
    const costBRL = Number(cost_brl ?? 0);
    const tokensToCharge = tokensChargedForDesign(inputTokens, outputTokens);

    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

    try {
      const isAdmin = await isUserAdmin(user.email);
      if (isAdmin) {
        return res.json({ success: true, tokens_charged: 0, skipped: "admin" });
      }

      let { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
      if (!u) {
        const userId = user.id || crypto.randomUUID();
        const { error: insErr } = await supabase.from("users").upsert(
          { id: userId, email: user.email, name: user.name, picture: user.picture, role: "USER", last_login_at: new Date().toISOString() },
          { onConflict: "email" }
        );
        if (insErr) return res.status(500).json({ error: "Usuário não encontrado. Faça logout e login novamente." });
        u = { id: userId };
        const { error: wErr } = await supabase.from("wallets").upsert(
          { user_id: userId, tokens_balance: 600, tokens_used: 0 },
          { onConflict: "user_id", ignoreDuplicates: true }
        );
        if (wErr) console.warn("[Usage Debit] wallets upsert:", wErr.message);
      }

      if (idempotency_key) {
        const { data: existing, error: logErr } = await supabase.from("usage_log").select("id, tokens_charged").eq("idempotency_key", idempotency_key).maybeSingle();
        if (!logErr && existing) return res.json({ success: true, tokens_charged: (existing as any).tokens_charged, idempotent: true });
      }

      const amountBRL = amountToDebitBrl(inputTokens, outputTokens);

      const { data: w } = await supabase.from("wallets").select("balance, tokens_balance, tokens_used").eq("user_id", u.id).maybeSingle();
      const balanceBRL = Number((w as any)?.balance ?? 0);
      const tokensBal = Math.floor(Number((w as any)?.tokens_balance ?? 0));
      const tokensUsed = Math.floor(Number((w as any)?.tokens_used ?? 0));

      if (balanceBRL < amountBRL) {
        return res.status(402).json({ error: "Saldo insuficiente. Recarregue para continuar.", amount_required: amountBRL });
      }
      if (tokensBal < tokensToCharge) {
        return res.status(402).json({ error: "Tokens insuficientes. Recarregue para continuar.", tokens_required: tokensToCharge });
      }

      const newBalance = Math.max(0, balanceBRL - amountBRL);
      const { error: updateErr } = await supabase.from("wallets").update({
        balance: newBalance,
        tokens_balance: Math.max(0, tokensBal - tokensToCharge),
        tokens_used: tokensUsed + tokensToCharge,
        updated_at: new Date().toISOString()
      }).eq("user_id", u.id);

      if (updateErr) return res.status(500).json({ error: "Falha ao debitar tokens" });

      const { error: insertErr } = await supabase.from("usage_log").insert({
        user_id: u.id,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        tokens_charged: tokensToCharge,
        cost_brl: costBRL,
        idempotency_key: idempotency_key || null
      });

      if (insertErr) {
        if (insertErr.code === "23505") return res.json({ success: true, tokens_charged: tokensToCharge, idempotent: true });
        if (insertErr.code === "42P01") console.warn("[Usage Debit] Tabela usage_log não existe. Execute supabase_usage_log.sql no Supabase.");
        else console.error("[Usage Debit] usage_log insert:", insertErr);
      }

      if (db) {
        db.prepare(`
          INSERT INTO transactions (user_email, amount_charged, real_cost, input_tokens, output_tokens, description)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(user.email, amountBRL, costBRL, inputTokens, outputTokens, `Análise de design (${tokensToCharge} tokens)`);
      }

      res.json({
        success: true,
        tokens_charged: tokensToCharge,
        tokens_balance: Math.max(0, tokensBal - tokensToCharge),
        balance: newBalance
      });
    } catch (e) {
      console.error("[Usage Debit]", e);
      res.status(500).json({ error: "Falha ao processar débito" });
    }
  });

  // RAG: Save layout
  app.post("/api/rag/save", async (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { id, user_email, image_url, structure_json, confidence, rating, is_positive_strategy, audit_log, input_tokens, output_tokens, cost_brl } = req.body;
    try {
      if (id) {
        // Update existing layout (flexible update)
        const existing = db.prepare("SELECT * FROM layouts WHERE id = ? AND user_email = ?").get(id, user_email);
        if (!existing) return res.status(404).json({ error: "Layout not found" });

        const stmt = db.prepare(`
          UPDATE layouts 
          SET rating = ?, is_positive_strategy = ?, audit_log = ?, structure_json = ?, image_url = ?, 
              input_tokens = ?, output_tokens = ?, cost_brl = ?
          WHERE id = ? AND user_email = ?
        `);
        
        stmt.run(
          rating !== undefined ? rating : existing.rating,
          is_positive_strategy !== undefined ? (is_positive_strategy ? 1 : 0) : existing.is_positive_strategy,
          audit_log !== undefined ? JSON.stringify(audit_log) : existing.audit_log,
          structure_json !== undefined ? structure_json : existing.structure_json,
          image_url !== undefined ? image_url : existing.image_url,
          input_tokens !== undefined ? input_tokens : existing.input_tokens,
          output_tokens !== undefined ? output_tokens : existing.output_tokens,
          cost_brl !== undefined ? cost_brl : existing.cost_brl,
          id,
          user_email
        );
        res.json({ success: true, id });
      } else {
        // Create new layout (débito já foi feito em /api/usage/debit ao concluir a análise)
        try {
          const tokensToCharge = tokensChargedForDesign(input_tokens || 0, output_tokens || 0);
          db.transaction(() => {
            const cols = "user_email, image_url, structure_json, confidence, rating, is_positive_strategy, audit_log, input_tokens, output_tokens, cost_brl, tokens_charged";
            const stmt = db.prepare(`
              INSERT INTO layouts (${cols}) 
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            const result = stmt.run(
              user_email, 
              image_url, 
              structure_json, 
              confidence, 
              rating, 
              is_positive_strategy ? 1 : 0, 
              JSON.stringify(audit_log || []),
              input_tokens || 0,
              output_tokens || 0,
              cost_brl || 0,
              tokensToCharge
            );
            res.json({ success: true, id: result.lastInsertRowid });
          })();
        } catch (innerError: any) {
          if (innerError.message === "INSUFFICIENT_FUNDS") {
            return res.status(402).json({ error: "Saldo insuficiente. Recarregue para continuar." });
          }
          throw innerError;
        }
      }
    } catch (error) {
      console.error("RAG Save Error:", error);
      res.status(500).json({ error: "Failed to save to RAG" });
    }
  });

  // Library: Get all layouts for a user
  app.get("/api/library", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { email } = req.query;
    try {
      const layouts = db.prepare("SELECT * FROM layouts WHERE user_email = ? ORDER BY created_at DESC").all(email);
      res.json(layouts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch library" });
    }
  });

  // Library: Delete a layout
  app.delete("/api/library/:id", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const stmt = db.prepare("DELETE FROM layouts WHERE id = ?");
      stmt.run(req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete layout" });
    }
  });

  // Library: Share a layout
  app.post("/api/library/share/:id", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const share_id = Math.random().toString(36).substring(2, 15);
    try {
      const stmt = db.prepare("UPDATE layouts SET is_shared = 1, share_id = ? WHERE id = ?");
      stmt.run(share_id, req.params.id);
      res.json({ success: true, share_id });
    } catch (error) {
      res.status(500).json({ error: "Failed to share layout" });
    }
  });

  // Public: View shared layout
  app.get("/api/shared/:share_id", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const layout = db.prepare("SELECT * FROM layouts WHERE share_id = ? AND is_shared = 1").get(req.params.share_id);
      if (!layout) return res.status(404).json({ error: "Layout not found" });
      res.json(layout);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch shared layout" });
    }
  });

  // RAG: Get examples for context
  app.get("/api/rag/examples", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const excellent = db.prepare("SELECT structure_json FROM layouts WHERE rating = 5 ORDER BY created_at DESC LIMIT 2").all();
      const acceptable = db.prepare("SELECT structure_json FROM layouts WHERE rating = 4 ORDER BY created_at DESC LIMIT 2").all();
      const bad = db.prepare("SELECT structure_json FROM layouts WHERE rating <= 3 ORDER BY created_at DESC LIMIT 2").all();
      
      res.json({ excellent, acceptable, bad });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch examples" });
    }
  });

  // RAG: Get patterns
  app.get("/api/rag/patterns", (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const patterns = db.prepare("SELECT * FROM design_patterns ORDER BY usage_count DESC LIMIT 10").all();
      res.json(patterns);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch patterns" });
    }
  });

  // AI Engines: Get all (todos podem listar; criar/editar/deletar é admin)
  app.get("/api/ai-engines", async (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const engines = db.prepare("SELECT * FROM ai_engines ORDER BY priority DESC").all() as any[];
      // Garantir que Gemini tenha a chave global (app_config ou Supabase) quando vazia
      let globalGemini = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key") as any)?.value;
      if (!globalGemini?.trim()) {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const { data: row } = await supabase.from("app_secrets").select("value").eq("key", "GEMINI_API_KEY").maybeSingle();
          globalGemini = row?.value;
        }
      }
      if (globalGemini?.trim()) {
        for (const e of engines) {
          if (e.name === 'Nano Bananas Gemini' && (!e.api_key || !String(e.api_key).trim())) {
            e.api_key = globalGemini;
          }
        }
      }
      res.json(engines);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch AI engines" });
    }
  });

  // AI Engines: Update/Create (apenas admin)
  app.post("/api/ai-engines", requireAdmin, (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { id, name, type, api_key, endpoint, timeout, is_active, is_default, priority } = req.body;
    try {
      if (id) {
        const stmt = db.prepare(`
          UPDATE ai_engines 
          SET name=?, type=?, api_key=?, endpoint=?, timeout=?, is_active=?, is_default=?, priority=? 
          WHERE id=?
        `);
        stmt.run(name, type, api_key, endpoint, timeout, is_active ? 1 : 0, is_default ? 1 : 0, priority, id);
      } else {
        const stmt = db.prepare(`
          INSERT INTO ai_engines (name, type, api_key, endpoint, timeout, is_active, is_default, priority) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        stmt.run(name, type, api_key, endpoint, timeout, is_active ? 1 : 0, is_default ? 1 : 0, priority);
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to save AI engine" });
    }
  });

  // AI Engines: Delete (apenas admin)
  app.delete("/api/ai-engines/:id", requireAdmin, (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      db.prepare("DELETE FROM ai_engines WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete AI engine" });
    }
  });

  // AI Engines: Get failures (apenas admin - dados sensíveis)
  app.get("/api/ai-failures", requireAdmin, (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      const failures = db.prepare(`
        SELECT f.*, e.name as engine_name 
        FROM ai_failures f 
        JOIN ai_engines e ON f.engine_id = e.id 
        ORDER BY f.created_at DESC LIMIT 20
      `).all();
      res.json(failures);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch failures" });
    }
  });

  // Admin Stats (validação dupla: admin_users + role)
  app.get("/api/admin/stats", requireAdmin, (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    try {
      let stats: any = db.prepare(`
        SELECT 
          COUNT(*) as total_screens,
          SUM(input_tokens) as total_input_tokens,
          SUM(output_tokens) as total_output_tokens,
          SUM(cost_brl) as total_cost_brl
        FROM layouts
      `).get();
      try {
        const tc = db.prepare("SELECT COALESCE(SUM(tokens_charged), 0) as c FROM layouts").get() as any;
        if (tc) stats.total_tokens_charged = Math.floor(Number(tc.c ?? 0));
      } catch (_) { stats.total_tokens_charged = 0; }

      let recent_activity: any[] = [];
      try {
        recent_activity = db.prepare(`
          SELECT id, user_email, cost_brl, created_at, input_tokens, output_tokens, tokens_charged
          FROM layouts
          ORDER BY created_at DESC
          LIMIT 50
        `).all();
      } catch (_) {
        recent_activity = db.prepare(`
          SELECT id, user_email, cost_brl, created_at, input_tokens, output_tokens
          FROM layouts
          ORDER BY created_at DESC
          LIMIT 50
        `).all();
      }

      res.json({ stats, recent_activity });
    } catch (error) {
      console.error("[Admin Stats] Error:", error);
      res.status(500).json({ error: "Failed to fetch admin stats" });
    }
  });

  // Admin Dashboard Estratégico - métricas agregadas
  app.get("/api/admin/dashboard", requireAdmin, async (req, res) => {
    const { month, year, dateFrom, dateTo } = req.query;
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    if (!db) return res.status(500).json({ error: "Database not initialized" });

    try {
      // Build date range for filters
      let sqliteDateFilter = "";
      let sqliteDateParams: any[] = [];
      let supabaseFrom: string | null = null;
      let supabaseTo: string | null = null;

      if (dateFrom && dateTo) {
        sqliteDateFilter = " AND date(created_at) >= date(?) AND date(created_at) <= date(?)";
        sqliteDateParams = [dateFrom, dateTo];
        supabaseFrom = String(dateFrom);
        supabaseTo = String(dateTo);
      } else if (month && year) {
        const m = String(month).padStart(2, "0");
        const y = String(year);
        const start = `${y}-${m}-01`;
        const end = `${y}-${m}-31`;
        sqliteDateFilter = " AND date(created_at) >= date(?) AND date(created_at) <= date(?)";
        sqliteDateParams = [start, end];
        supabaseFrom = start;
        supabaseTo = end;
      }

      // 1. Usuários (Supabase)
      const { data: allUsers } = await supabase.from("users").select("id, email, created_at, last_login_at");
      const usersList = allUsers || [];
      const totalUsers = usersList.length;
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const activeUsers = usersList.filter((u: any) => u.last_login_at && new Date(u.last_login_at) >= thirtyDaysAgo).length;

      let newUsersInPeriod = totalUsers;
      if (supabaseFrom && supabaseTo) {
        newUsersInPeriod = usersList.filter((u: any) => {
          const d = u.created_at ? new Date(u.created_at) : null;
          return d && d >= new Date(supabaseFrom!) && d <= new Date(supabaseTo!);
        }).length;
      }

      // 2. Análise Financeira (SQLite)
      const apiCostRow = db.prepare(`
        SELECT COALESCE(SUM(cost_brl), 0) as total
        FROM layouts
        WHERE 1=1 ${sqliteDateFilter}
      `).get(...sqliteDateParams) as { total: number };
      const apiCost = Number(apiCostRow?.total ?? 0);

      const revenueQuery = sqliteDateFilter
        ? "SELECT COALESCE(SUM(amount_charged), 0) as total FROM transactions WHERE amount_charged > 0 AND date(created_at) >= date(?) AND date(created_at) <= date(?)"
        : "SELECT COALESCE(SUM(amount_charged), 0) as total FROM transactions WHERE amount_charged > 0";
      const revenue = Number((db.prepare(revenueQuery).get(...(sqliteDateFilter ? sqliteDateParams : [])) as any)?.total ?? 0);

      const profit = revenue - apiCost;

      // 3. Total investido em APIs (todos os tempos - usage/layouts)
      const totalApiInvestment = Number((db.prepare("SELECT COALESCE(SUM(cost_brl), 0) as total FROM layouts").get() as any)?.total ?? 0);

      // 4. Tendência de uso (por mês)
      const trendData = db.prepare(`
        SELECT 
          strftime('%Y-%m', created_at) as month,
          COUNT(DISTINCT user_email) as active_users,
          SUM(cost_brl) as api_cost,
          COUNT(*) as designs_count
        FROM layouts
        WHERE user_email IS NOT NULL AND user_email != ''
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month DESC
        LIMIT 12
      `).all() as { month: string; active_users: number; api_cost: number; designs_count: number }[];

      // Avg wallet (BRL) e avg tokens - Supabase wallets
      const { data: wallets } = await supabase.from("wallets").select("balance, tokens_balance");
      const avgBalance = wallets?.length
        ? wallets.reduce((a: number, w: any) => a + Number(w.balance ?? 0), 0) / wallets.length
        : 0;
      const avgTokensBalance = wallets?.length
        ? Math.round(wallets.reduce((a: number, w: any) => a + Number(w.tokens_balance ?? 0), 0) / wallets.length)
        : 0;

      // 4b. Tokens médio por design (no período)
      const tokensAvgRow = db.prepare(`
        SELECT 
          COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens,
          COUNT(*) as cnt
        FROM layouts
        WHERE 1=1 ${sqliteDateFilter}
      `).get(...(sqliteDateFilter ? sqliteDateParams : [])) as { total_tokens: number; cnt: number };
      const avgTokensPerDesign = tokensAvgRow?.cnt > 0
        ? Math.round((tokensAvgRow.total_tokens || 0) / tokensAvgRow.cnt)
        : 0;

      // 5. Funil de usuários
      const registeredInPeriod = supabaseFrom && supabaseTo ? newUsersInPeriod : totalUsers;
      const utilizedEmails = (db.prepare("SELECT DISTINCT user_email FROM layouts WHERE user_email IS NOT NULL AND user_email != ''").all() as { user_email: string }[]).map(r => r.user_email);
      const utilizedCount = utilizedEmails.length;
      const rechargedEmails = (db.prepare("SELECT DISTINCT user_email FROM transactions WHERE amount_charged > 0 AND user_email IS NOT NULL").all() as { user_email: string }[]).map(r => r.user_email);
      const rechargedCount = rechargedEmails.length;

      // In period: filter by date
      let utilizedInPeriod = utilizedCount;
      let rechargedInPeriod = rechargedCount;
      if (sqliteDateFilter && sqliteDateParams.length) {
        utilizedInPeriod = (db.prepare(`
          SELECT COUNT(DISTINCT user_email) as c FROM layouts
          WHERE user_email IS NOT NULL AND user_email != '' AND date(created_at) >= date(?) AND date(created_at) <= date(?)
        `).get(...sqliteDateParams) as any)?.c ?? 0;
        rechargedInPeriod = (db.prepare(`
          SELECT COUNT(DISTINCT user_email) as c FROM transactions
          WHERE amount_charged > 0 AND user_email IS NOT NULL AND date(created_at) >= date(?) AND date(created_at) <= date(?)
        `).get(...sqliteDateParams) as any)?.c ?? 0;
      }

      res.json({
        users: { total: totalUsers, active: activeUsers, newInPeriod: newUsersInPeriod, avgTokensPerDesign },
        financial: { apiCost, revenue, profit, totalApiInvestment },
        trend: trendData.reverse(),
        funnel: {
          registered: registeredInPeriod,
          utilized: utilizedInPeriod,
          recharged: rechargedInPeriod,
        },
        avgWalletBalance: avgBalance,
        avgTokensBalance,
      });
    } catch (err) {
      console.error("[Admin Dashboard] Error:", err);
      res.status(500).json({ error: "Failed to fetch dashboard data" });
    }
  });

  // Admin: Salvar GEMINI_API_KEY no Supabase app_secrets (consumido por todos os usuários)
  app.post("/api/admin/global-key", requireAdmin, async (req, res) => {
    const { gemini_api_key } = req.body || {};
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const key = String(gemini_api_key || "").trim();
      const { error } = await supabase.from("app_secrets").upsert(
        { key: "GEMINI_API_KEY", value: key, updated_at: new Date().toISOString() },
        { onConflict: "key" }
      );
      if (error) {
        console.error("[Admin global-key] Supabase error:", error);
        const msg = error.code === "42P01" || error.message?.includes("does not exist")
          ? "Tabela app_secrets não existe. Execute supabase_app_secrets.sql no SQL Editor do Supabase."
          : error.message;
        return res.status(500).json({ error: msg });
      }
      process.env.GEMINI_API_KEY = key;
      if (db) {
        db.prepare("INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run("global_gemini_api_key", key);
        db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Nano Bananas Gemini'").run(key);
      }
      res.json({ success: true });
    } catch (e) {
      console.error("[Admin global-key]", e);
      res.status(500).json({ error: "Falha ao salvar chave" });
    }
  });

  // Admin: Status da chave global (nunca retorna o valor) + teste de limite
  app.get("/api/admin/global-key-status", requireAdmin, async (req, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: row } = await supabase.from("app_secrets").select("value").eq("key", "GEMINI_API_KEY").maybeSingle();
      const key = row?.value?.trim();
      const configured = !!key;
      let keyLimitStatus: "unlimited" | "limited" | "not_configured" | "error" = configured ? "unlimited" : "not_configured";
      if (configured) {
        try {
          const apiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contents: [{ parts: [{ text: "Hi" }] }], generationConfig: { maxOutputTokens: 2 } }),
            }
          );
          const body = await apiRes.text();
          const isQuotaError = /quota|RESOURCE_EXHAUSTED|rate|RATE_LIMIT|429/i.test(body);
          if (apiRes.status === 429 || apiRes.status === 503 || (apiRes.status >= 400 && isQuotaError)) {
            keyLimitStatus = "limited";
          } else if (apiRes.ok && !body.includes('"error"')) {
            keyLimitStatus = "unlimited";
          } else if (apiRes.ok && body.includes('"error"')) {
            keyLimitStatus = isQuotaError ? "limited" : "error";
          } else {
            keyLimitStatus = isQuotaError ? "limited" : "error";
          }
        } catch (_) {
          keyLimitStatus = "error";
        }
      }
      res.json({ configured, keyLimitStatus });
    } catch (e) {
      console.error("[Admin global-key-status]", e);
      res.status(500).json({ error: "Falha ao verificar status" });
    }
  });

  // Admin: Conceder tokens iniciais a todos os usuários com 0 tokens
  app.post("/api/admin/users/grant-initial-tokens", requireAdmin, async (req, res) => {
    const { tokens: amt } = req.body || {};
    const tokensToAdd = Math.max(0, Math.floor(Number(amt) ?? 600));
    if (tokensToAdd <= 0) return res.status(400).json({ error: "Quantidade inválida" });
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: wallets } = await supabase.from("wallets").select("user_id, tokens_balance");
      let updated = 0;
      for (const w of wallets || []) {
        const cur = Math.floor(Number((w as any)?.tokens_balance ?? 0));
        if (cur === 0) {
          await supabase.from("wallets").update({
            tokens_balance: tokensToAdd,
            updated_at: new Date().toISOString()
          }).eq("user_id", w.user_id);
          updated++;
        }
      }
      res.json({ success: true, updated, tokens: tokensToAdd });
    } catch (e) {
      console.error("[Admin grant tokens]", e);
      res.status(500).json({ error: "Falha ao conceder tokens" });
    }
  });

  // Admin: Adicionar tokens a um usuário (para testes)
  app.post("/api/admin/users/:email/tokens", requireAdmin, async (req, res) => {
    const email = decodeURIComponent(req.params.email || "");
    const { tokens } = req.body || {};
    const amt = Math.max(0, Math.floor(Number(tokens) ?? 0));
    if (!email || amt <= 0) return res.status(400).json({ error: "Email e tokens inválidos" });
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: u } = await supabase.from("users").select("id").eq("email", email).maybeSingle();
      if (!u) return res.status(404).json({ error: "Usuário não encontrado" });
      const { data: w } = await supabase.from("wallets").select("tokens_balance").eq("user_id", u.id).maybeSingle();
      const cur = Math.floor(Number((w as any)?.tokens_balance ?? 0));
      const newBal = cur + amt;
      const { error } = await supabase.from("wallets").update({
        tokens_balance: newBal,
        updated_at: new Date().toISOString()
      }).eq("user_id", u.id);
      if (error) return res.status(500).json({ error: error.message });
      res.json({ success: true, tokens_balance: newBal });
    } catch (e) {
      console.error("[Admin add tokens]", e);
      res.status(500).json({ error: "Falha ao adicionar tokens" });
    }
  });

  // Admin: Get all users (Supabase users + wallets + usage, merge com SQLite layouts)
  app.get("/api/admin/users", requireAdmin, async (req, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });
    try {
      const { data: rows } = await supabase
        .from("users")
        .select(`
          id, email, name, role, last_login_at,
          wallets(balance, tokens_balance, tokens_used),
          user_usage(designs_generated, monthly_limit, total_credits)
        `)
        .order("last_login_at", { ascending: false });
      const users = (rows || []).map((r: any) => {
        const w = r.wallets?.[0];
        const balance = Number(w?.balance ?? 0);
        const tokensBalance = Math.floor(Number(w?.tokens_balance ?? 0));
        const tokensUsed = Math.floor(Number(w?.tokens_used ?? 0));
        const usage = r.user_usage?.[0];
        const designCount = db ? (db.prepare("SELECT COUNT(*) as c FROM layouts WHERE user_email = ?").get(r.email) as any)?.c ?? 0 : 0;
        const totalCharged = db ? (db.prepare("SELECT COALESCE(SUM(amount_charged), 0) as c FROM transactions WHERE user_email = ?").get(r.email) as any)?.c ?? 0 : 0;
        const totalCost = db ? (db.prepare("SELECT COALESCE(SUM(cost_brl), 0) as c FROM layouts WHERE user_email = ?").get(r.email) as any)?.c ?? 0 : 0;
        let totalTokensUsed = tokensUsed;
        if (db) {
          try {
            const row = db.prepare("SELECT COALESCE(SUM(tokens_charged), 0) as c FROM layouts WHERE user_email = ?").get(r.email) as any;
            if (row != null) totalTokensUsed = Math.floor(Number(row.c ?? 0));
          } catch (_) { /* tokens_charged pode não existir ainda */ }
        }
        return {
          id: r.id,
          email: r.email,
          name: r.name,
          role: r.role,
          balance,
          tokens_balance: tokensBalance,
          tokens_used: totalTokensUsed,
          designs_generated: usage?.designs_generated ?? 0,
          monthly_limit: usage?.monthly_limit ?? 10,
          design_count: designCount,
          total_charged: totalCharged,
          total_real_cost: totalCost,
        };
      });
      res.json(users);
    } catch (err) {
      console.error("[Admin Users] Error:", err);
      res.status(500).json({ error: "Failed to fetch admin users" });
    }
  });

  // User Settings: Get
  app.get("/api/settings", async (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { email } = req.query;
    try {
      const userSettings = db.prepare("SELECT * FROM user_settings WHERE user_email = ?").get(email || 'default');
      
      // Fetch global keys: app_config (SQLite) > Supabase app_secrets
      let globalGeminiVal = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key") as any)?.value;
      if (!globalGeminiVal?.trim()) {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const { data: row } = await supabase.from("app_secrets").select("value").eq("key", "GEMINI_API_KEY").maybeSingle();
          globalGeminiVal = row?.value;
        }
      }
      const globalPollinations = db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_pollinations_api_key") as any;
      
      res.json({
        ...(userSettings || { persistent_rules: "", skip_realistic_images: 0 }),
        // User key OR global (app_config ou Supabase app_secrets)
        gemini_api_key: userSettings?.gemini_api_key || globalGeminiVal || null,
        pollinations_api_key: userSettings?.pollinations_api_key || globalPollinations?.value || null,
        global_gemini_api_key: globalGeminiVal || null
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch settings" });
    }
  });

  // User Settings: Update
  app.post("/api/settings", async (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { user_email, persistent_rules, skip_realistic_images, gemini_api_key, pollinations_api_key } = req.body;
    
    const sessionUser = (req.session as any).user;
    const isAdmin = await isUserAdmin(sessionUser?.email || user_email || "");
    
    try {
      db.transaction(() => {
        // Update user-specific settings (rules, skip images)
        const stmt = db.prepare(`
          INSERT INTO user_settings (user_email, persistent_rules, skip_realistic_images, updated_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(user_email) DO UPDATE SET
            persistent_rules = excluded.persistent_rules,
            skip_realistic_images = excluded.skip_realistic_images,
            updated_at = CURRENT_TIMESTAMP
        `);
        stmt.run(user_email || 'default', persistent_rules, skip_realistic_images || 0);

        // If admin, update global API keys and sync with ai_engines
        if (isAdmin) {
          const upsertConfig = db.prepare("INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
          upsertConfig.run("global_gemini_api_key", gemini_api_key || "");
          upsertConfig.run("global_pollinations_api_key", pollinations_api_key || "");
          
          // Sync with ai_engines table for global access
          db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Nano Bananas Gemini'").run(gemini_api_key || "");
          db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Pollinations.ai'").run(pollinations_api_key || "");
          
          console.log(`[Settings] Global API keys updated. Gemini: ${gemini_api_key ? gemini_api_key.substring(0, 6) + '...' : 'NONE'}`);
        }
      })();
      
      res.json({ success: true });
    } catch (err) {
      console.error("Failed to save settings", err);
      res.status(500).json({ error: "Failed to save settings" });
    }
  });

  // Image Proxy with Multi-AI Fallback
  app.get("/api/image-proxy", async (req, res) => {
    if (!db) return res.status(500).json({ error: "Database not initialized" });
    const { prompt, width, height, type = 'realistic', key } = req.query;
    if (!prompt) return res.status(400).send("Prompt is required");

    // Fetch active engines for this type, ordered by default status and priority
    const engines = db.prepare(`
      SELECT * FROM ai_engines 
      WHERE is_active = 1 AND (type = ? OR type = 'all')
      ORDER BY is_default DESC, priority DESC
    `).all(type) as any[];

    if (engines.length === 0) {
      return res.status(503).send("No active AI engines available for this type");
    }

    for (const engine of engines) {
      if (engine.endpoint === 'gemini') continue; // Handled by frontend directly
      try {
        console.log(`[ImageProxy] Attempting with engine: ${engine.name} (Priority: ${engine.priority})`);
        
        // Construct URL
        let targetUrl = engine.endpoint || 'https://gen.pollinations.ai/image/{prompt}';
        targetUrl = targetUrl.replace('{prompt}', encodeURIComponent(prompt as string));
        
        const urlObj = new URL(targetUrl);
        if (!urlObj.searchParams.has('width')) urlObj.searchParams.append('width', (width as string) || '1024');
        if (!urlObj.searchParams.has('height')) urlObj.searchParams.append('height', (height as string) || '1024');
        if (!urlObj.searchParams.has('nologo')) urlObj.searchParams.append('nologo', 'true');

        const headers: Record<string, string> = {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Referer": "https://pollinations.ai/"
        };
        const apiKey = (key as string) || engine.api_key;
        
        // Only send Authorization header if we have a non-placeholder key
        // Pollinations.ai free endpoint doesn't need auth. 
        // Only send if it's NOT Pollinations OR if a key is explicitly provided.
        if (apiKey && apiKey.trim() !== "" && apiKey !== "undefined" && apiKey !== "null") {
          if (engine.name !== 'Pollinations.ai' || apiKey.length > 10) { // Simple heuristic: real keys are usually long
            headers["Authorization"] = `Bearer ${apiKey}`;
          }
        }

        let response;
        let attempts = 0;
        const maxAttempts = 2;

        while (attempts < maxAttempts) {
          try {
            response = await fetch(urlObj.toString(), {
              headers,
              signal: AbortSignal.timeout(engine.timeout || 30000)
            });

            if (response.ok) break;
            
            // If it's a 5xx error, we might want to retry
            if (response.status >= 500 && attempts < maxAttempts - 1) {
              console.warn(`[ImageProxy] Engine ${engine.name} returned ${response.status}. Retrying... (${attempts + 1}/${maxAttempts})`);
              attempts++;
              // Add a small delay before retry
              await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
              continue;
            }

            throw new Error(`Engine ${engine.name} failed with status ${response.status}`);
          } catch (fetchError: any) {
            if (attempts < maxAttempts - 1 && !fetchError.message.includes("status")) {
              attempts++;
              continue;
            }
            throw fetchError;
          }
        }

        if (!response || !response.ok) {
          throw new Error(`Engine ${engine.name} failed after ${maxAttempts} attempts`);
        }

        const contentType = response.headers.get("content-type") || "image/jpeg";
        res.setHeader("Content-Type", contentType);
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("Access-Control-Allow-Origin", "*");
        
        const arrayBuffer = await response.arrayBuffer();
        console.log(`[ImageProxy] SUCCESS with engine: ${engine.name}`);
        return res.send(Buffer.from(arrayBuffer));

      } catch (error: any) {
        console.warn(`[ImageProxy] Engine ${engine.name} FAILED: ${error.message}`);
        // Record failure
        db.prepare("INSERT INTO ai_failures (engine_id, error_message) VALUES (?, ?)").run(engine.id, error.message);
        // Continue to next engine
      }
    }

    res.status(500).send("All available AI engines failed to generate the image.");
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    try {
      console.log("[Server] Initializing Vite middleware...");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
      console.log("[Server] Vite middleware initialized.");
    } catch (viteError) {
      console.error("[Server] Vite initialization failed:", viteError);
    }
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get(["/", "/share/*"], (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    const localIP = getLocalNetworkIP();
    console.log(`\n  Local:   http://localhost:${PORT}`);
    if (localIP) console.log(`  Network: http://${localIP}:${PORT}\n`);
    else console.log(`  (IP da rede não detectado)\n`);
  });
}

startServer();
