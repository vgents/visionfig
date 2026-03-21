console.log("[Server] Script starting...");

import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import * as crypto from "crypto";
import sessionFileStore from "session-file-store";
import cors from "cors";
import fs from "fs";
import os from "os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });

import { initDb, getDb } from "./src/db/sqlite";
import { runMigrations } from "./src/db/migrations";
import { loadSecretsFromSupabase } from "./src/lib/secrets";
import { getSupabaseAdmin } from "./src/lib/supabaseAdmin";

import authRouter from "./src/routes/auth";
import walletRouter from "./src/routes/wallet";
import paymentRouter from "./src/routes/payment";
import ragRouter from "./src/routes/rag";
import adminRouter from "./src/routes/admin";
import aiEnginesRouter from "./src/routes/aiEngines";
import settingsRouter from "./src/routes/settings";
import imageProxyRouter from "./src/routes/imageProxy";
import usageRouter from "./src/routes/usage";
import packagesRouter from "./src/routes/packages";

const FileStore = sessionFileStore(session);
const PORT = Number(process.env.PORT) || 3000;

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

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    const db = getDb();
    const row = db.prepare("SELECT value FROM app_config WHERE key = ?").get("session_secret") as { value: string } | undefined;
    if (row) {
      console.log("[Server] SESSION_SECRET carregado do banco.");
      return row.value;
    }
    const newSecret = crypto.randomBytes(32).toString("hex");
    db.prepare("INSERT INTO app_config (key, value) VALUES (?, ?)").run("session_secret", newSecret);
    console.log("[Server] SESSION_SECRET gerado e salvo no banco.");
    return newSecret;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}

function seedAiEngines(): void {
  try {
    const db = getDb();
    const globalGemini = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key") as any)?.value;
    const globalPollinations = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_pollinations_api_key") as any)?.value;

    const engines = [
      { name: "Nano Bananas Gemini", type: "realistic", endpoint: "gemini", api_key: globalGemini || process.env.GEMINI_API_KEY || "", is_default: 1, is_active: 1, priority: 10 },
      { name: "Pollinations.ai", type: "all", endpoint: "https://image.pollinations.ai/prompt/{prompt}", api_key: globalPollinations || process.env.POLLINATIONS_API_KEY || "", is_default: 0, is_active: 1, priority: 100 },
      { name: "Pollinations.ai (Turbo)", type: "all", endpoint: "https://image.pollinations.ai/prompt/{prompt}?model=turbo", api_key: globalPollinations || process.env.POLLINATIONS_API_KEY || "", is_default: 0, is_active: 1, priority: 90 },
    ];

    db.prepare("DELETE FROM ai_failures").run();
    db.prepare("DELETE FROM ai_engines").run();
    const insert = db.prepare("INSERT INTO ai_engines (name, type, endpoint, api_key, is_default, is_active, priority) VALUES (?, ?, ?, ?, ?, ?, ?)");
    engines.forEach((e) => insert.run(e.name, e.type, e.endpoint, e.api_key, e.is_default, e.is_active, e.priority));
    console.log("[Server] AI engines seeded.");
  } catch (e) {
    console.error("[Server] AI engines seed failed:", e);
  }
}

async function startServer() {
  // 1. Secrets
  await loadSecretsFromSupabase();
  console.log("[Server] Secrets carregados.");
  console.log("[Server] GOOGLE_CLIENT_ID:", process.env.GOOGLE_CLIENT_ID ? `${process.env.GOOGLE_CLIENT_ID.slice(0, 20)}...` : "(não definido)");
  console.log("[Server] GOOGLE_CLIENT_SECRET:", process.env.GOOGLE_CLIENT_SECRET ? "***configurado***" : "(não definido)");

  const hasGoogleOAuth = !!(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
  if (!hasGoogleOAuth) {
    console.warn("[Server] GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET não configurados. Login com Google retornará 500.");
    console.warn("[Server] Adicione no .env: GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com e GOOGLE_CLIENT_SECRET=xxx");
  }

  // 2. Database
  initDb();
  runMigrations();
  seedAiEngines();

  // 3. Sessions directory
  if (!fs.existsSync("./sessions")) {
    fs.mkdirSync("./sessions", { recursive: true });
  }
  const sessionSecret = resolveSessionSecret();

  // 4. Express
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "50mb" }));
  app.use(cookieParser());

  // CORS
  const isLocalhost = !process.env.APP_URL || process.env.APP_URL.includes("localhost");
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const allowed =
        origin.includes("localhost") ||
        origin.endsWith(".run.app") ||
        origin.includes("supabase.co") ||
        origin.endsWith(".vercel.app") ||
        origin.includes("onrender.com") ||
        origin.includes("railway.app");
      callback(allowed ? null : new Error("Not allowed by CORS"), allowed);
    },
    credentials: true,
  }));

  // Session
  const sessionStore = new FileStore({
    path: "./sessions",
    ttl: 24 * 60 * 60,
    retries: 0,
    reapInterval: 600,
    logFn: (msg: string) => { if (!msg.includes("ENOENT")) console.log(`[Session] ${msg}`); },
  });

  app.use(session({
    store: sessionStore,
    secret: sessionSecret,
    resave: true,
    saveUninitialized: true,
    proxy: true,
    cookie: {
      secure: !isLocalhost,
      sameSite: isLocalhost ? "lax" : "none",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000,
    },
  }));

  // Session bridge: restaura sessão via header X-Session-ID (cross-origin contexts)
  app.use((req, res, next) => {
    const headerSessionId = req.headers["x-session-id"] as string;
    if (headerSessionId && !(req.session as any).user) {
      sessionStore.get(headerSessionId, (err, sessionData) => {
        if (!err && sessionData && (sessionData as any).user) {
          (req.session as any).user = (sessionData as any).user;
          req.session.save(() => next());
        } else {
          next();
        }
      });
    } else {
      next();
    }
  });

  // 5. Routes
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

  app.use("/api/auth",        authRouter);
  app.use("/api/wallet",      walletRouter);
  app.use("/api/payment",     paymentRouter);
  app.use("/api/packages",    packagesRouter);
  app.use("/api/usage",       usageRouter);
  app.use("/api/user",        usageRouter);       // /api/user/usage → usageRouter
  app.use("/api/rag",         ragRouter);
  app.use("/api/library",     ragRouter);         // /api/library/* → ragRouter
  app.use("/api/shared",      ragRouter);         // /api/shared/:id → ragRouter
  app.use("/api/ai-engines",  aiEnginesRouter);
  app.use("/api/ai-failures", aiEnginesRouter);   // /api/ai-failures → aiEnginesRouter
  app.use("/api/admin",       adminRouter);
  app.use("/api/settings",    settingsRouter);
  app.use("/api/image-proxy", imageProxyRouter);

  // 6. Frontend
  if (process.env.NODE_ENV !== "production") {
    try {
      const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
      app.use(vite.middlewares);
      console.log("[Server] Vite dev middleware active.");
    } catch (e) {
      console.error("[Server] Vite init failed:", e);
    }
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get(["/", "/share/*"], (_req, res) => {
      res.sendFile(path.join(process.cwd(), "dist/index.html"));
    });
  }

  // 7. Listen
  const server = app.listen(PORT, "0.0.0.0", () => {
    const localIP = getLocalNetworkIP();
    console.log(`\n  Local:   http://localhost:${PORT}`);
    if (localIP) console.log(`  Network: http://${localIP}:${PORT}\n`);
    else console.log();
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`\n[Server] Erro: porta ${PORT} já está em uso.`);
      console.error(`[Server] Execute: lsof -ti :${PORT} | xargs kill -9\n`);
      process.exit(1);
    } else {
      throw err;
    }
  });
}

startServer();
