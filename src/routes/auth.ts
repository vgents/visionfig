import { Router } from "express";
import * as crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { getDb } from "../db/sqlite";
import { isUserAdmin } from "../services/adminService";
import { googleSubToUuid } from "../lib/authUtils";

const router = Router();

const APP_URL = (process.env.APP_URL || "http://localhost:3000").trim().replace(/\/$/, "");

function getGoogleOAuthCreds() {
  const id = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const secret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  return { clientId: id, clientSecret: secret };
}

// POST /api/auth/supabase-session
router.post("/supabase-session", async (req, res) => {
  const { access_token } = req.body || {};
  if (!access_token) return res.status(400).json({ error: "access_token obrigatório" });

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const { data: { user: supabaseUser }, error } = await supabase.auth.getUser(access_token);
    if (error || !supabaseUser) return res.status(401).json({ error: "Token inválido ou expirado" });

    (req.session as any).user = {
      id: supabaseUser.id,
      name: supabaseUser.user_metadata?.full_name || supabaseUser.email?.split("@")[0],
      email: supabaseUser.email!,
      picture: supabaseUser.user_metadata?.avatar_url || null,
    };

    await new Promise<void>((resolve, reject) => {
      req.session.save((err: any) => (err ? reject(err) : resolve()));
    });

    res.json({ success: true, sessionId: req.sessionID });
  } catch (e) {
    console.error("[Auth Supabase]", e);
    res.status(500).json({ error: "Falha ao criar sessão" });
  }
});

// GET /api/auth/oauth-status — debug: verifica se GOOGLE_* estão carregados
router.get("/oauth-status", (_req, res) => {
  const { clientId, clientSecret } = getGoogleOAuthCreds();
  res.json({
    configured: !!(clientId && clientSecret),
    hasClientId: !!clientId,
    hasClientSecret: !!clientSecret,
  });
});

// GET /api/auth/google/url
router.get("/google/url", (req, res) => {
  const { clientId, clientSecret } = getGoogleOAuthCreds();
  if (!clientId || !clientSecret) {
    console.error("[Auth] GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET vazios.");
    return res.status(500).json({
      error: "Login com Google não configurado",
      detail: "GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET devem estar no .env (local) ou nas variáveis de ambiente do painel (Render, Railway, Vercel). O .env local NÃO é enviado no deploy — configure no dashboard da plataforma.",
    });
  }

  const redirectUri = `${APP_URL}/api/auth/google/callback`;
  const client = new OAuth2Client(clientId, clientSecret, redirectUri);
  const state = Buffer.from(JSON.stringify({ redirectUri })).toString("base64");

  const url = client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/userinfo.profile", "https://www.googleapis.com/auth/userinfo.email", "openid"],
    prompt: "consent",
    state,
    redirect_uri: redirectUri,
  });

  res.json({ url });
});

// GET /api/auth/google/callback
router.get("/google/callback", async (req, res) => {
  const { code, state, error: oauthError } = req.query;
  if (oauthError) {
    console.error("[Auth Callback] OAuth error:", oauthError);
    return res.status(400).send("Authentication cancelled or failed");
  }

  let redirectUri = `${APP_URL}/api/auth/google/callback`;
  if (state) {
    try {
      const decoded = JSON.parse(Buffer.from(state as string, "base64").toString());
      if (decoded.redirectUri) redirectUri = decoded.redirectUri;
    } catch (e) {
      console.error("[Auth] Failed to decode state:", e);
    }
  }

  try {
    const { clientId, clientSecret } = getGoogleOAuthCreds();
    if (!clientId || !clientSecret) {
      return res.status(500).send("Google OAuth não configurado. Verifique GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no .env");
    }
    const client = new OAuth2Client(clientId, clientSecret, redirectUri);
    const { tokens } = await client.getToken(code as string);
    client.setCredentials(tokens);

    const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload) return res.status(400).send("Invalid payload from Google");

    const googleId = googleSubToUuid(String(payload.sub ?? payload.email ?? crypto.randomUUID()));
    (req.session as any).user = { id: googleId, name: payload.name, email: payload.email, picture: payload.picture, tokens };

    // Sync user to Supabase
    const supabase = getSupabaseAdmin();
    if (supabase && payload.email) {
      try {
        const role = (await isUserAdmin(payload.email)) ? "ADMIN" : "USER";
        const { data: existing } = await supabase.from("users").select("id").eq("email", payload.email).maybeSingle();
        const row = { email: payload.email, name: payload.name ?? null, picture: payload.picture ?? null, role, last_login_at: new Date().toISOString() };
        const userId = existing?.id ?? googleId;

        if (existing) {
          await supabase.from("users").update(row).eq("email", payload.email);
        } else {
          await supabase.from("users").insert({ ...row, id: googleId });
        }
        await supabase.from("user_usage").upsert({ user_id: userId }, { onConflict: "user_id" });
        await supabase.from("wallets").upsert({ user_id: userId }, { onConflict: "user_id" });
      } catch (e) {
        console.error("[Auth Callback] Supabase sync failed:", e);
      }
    }

    req.session.save((err) => {
      if (err) console.error("[Auth Callback] Session save error:", err);

      const authMessage = JSON.stringify({ type: "OAUTH_AUTH_SUCCESS", sessionId: req.sessionID });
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
                  window.opener.postMessage(${authMessage}, '*');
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
  } catch (error) {
    console.error("[Auth Callback] Error:", error);
    res.status(500).send("Authentication failed");
  }
});

// GET /api/auth/me
router.get("/me", async (req, res) => {
  const user = (req.session as any)?.user;
  if (!user) return res.json(null);

  try {
    const isAdmin = await isUserAdmin(user.email);
    user.role = isAdmin ? "ADMIN" : "USER";

    const supabase = getSupabaseAdmin();
    let userId = user.id;
    if (supabase) {
      const { data: existing } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
      const payload = { email: user.email, name: user.name, picture: user.picture, role: user.role, last_login_at: new Date().toISOString() };
      if (existing) {
        userId = existing.id;
        await supabase.from("users").update(payload).eq("email", user.email);
      } else {
        userId = user.id || crypto.randomUUID();
        await supabase.from("users").insert({ ...payload, id: userId });
      }

      if (userId) {
        await supabase.from("user_usage").upsert({ user_id: userId }, { onConflict: "user_id" });
        const { data: existingWallet } = await supabase.from("wallets").select("user_id").eq("user_id", userId).maybeSingle();
        if (!existingWallet) {
          const { error: insErr } = await supabase.from("wallets").insert({ user_id: userId, tokens_balance: 600, tokens_used: 0 });
          if (insErr) await supabase.from("wallets").insert({ user_id: userId });
        } else {
          await supabase.from("wallets").update({ updated_at: new Date().toISOString() }).eq("user_id", userId);
        }
        const { data: usageRow } = await supabase.from("user_usage").select("*").eq("user_id", userId).maybeSingle();
        const { data: walletRow } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
        if (usageRow) user.usage = usageRow;
        if (walletRow) user.wallet = walletRow;
        user.profile = { id: userId, full_name: user.name, avatar_url: user.picture, email: user.email, updated_at: new Date().toISOString() };
      }
    }

    try {
      const db = getDb();
      const settings = db.prepare("SELECT credit_balance, role FROM user_settings WHERE user_email = ?").get(user.email) as any;
      if (settings) {
        user.credit_balance = settings.credit_balance;
        db.prepare("UPDATE user_settings SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE user_email = ?").run(user.role, user.email);
      } else {
        db.prepare("INSERT INTO user_settings (user_email, credit_balance, role) VALUES (?, 0, ?)").run(user.email, user.role);
        user.credit_balance = 0;
      }
      if (user.role === "ADMIN") {
        const profitData = db.prepare("SELECT SUM(amount_charged) as total_charged, SUM(real_cost) as total_cost FROM transactions").get() as any;
        user.total_profit = ((profitData?.total_charged || 0) - (profitData?.total_cost || 0));
      }
    } catch (_) {}
  } catch (e) {
    console.error("[Auth /me] Sync failed:", e);
  }

  res.json(user);
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: "Logout failed" });
    res.clearCookie("connect.sid");
    res.json({ success: true });
  });
});

export default router;
