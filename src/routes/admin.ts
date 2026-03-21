import { Router } from "express";
import { getDb } from "../db/sqlite";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { requireAdmin } from "../middleware/requireAdmin";

const router = Router();

// GET /api/admin/stats
router.get("/stats", requireAdmin, (req, res) => {
  const db = getDb();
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
        FROM layouts ORDER BY created_at DESC LIMIT 50
      `).all();
    } catch (_) {
      recent_activity = db.prepare(`
        SELECT id, user_email, cost_brl, created_at, input_tokens, output_tokens
        FROM layouts ORDER BY created_at DESC LIMIT 50
      `).all();
    }

    res.json({ stats, recent_activity });
  } catch (error) {
    console.error("[Admin Stats]", error);
    res.status(500).json({ error: "Failed to fetch admin stats" });
  }
});

// GET /api/admin/dashboard
router.get("/dashboard", requireAdmin, async (req, res) => {
  const db = getDb();
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  const { month, year, dateFrom, dateTo } = req.query;

  try {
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
      sqliteDateFilter = " AND date(created_at) >= date(?) AND date(created_at) <= date(?)";
      sqliteDateParams = [`${y}-${m}-01`, `${y}-${m}-31`];
      supabaseFrom = sqliteDateParams[0];
      supabaseTo = sqliteDateParams[1];
    }

    const { data: allUsers } = await supabase.from("users").select("id, email, created_at, last_login_at");
    const usersList = allUsers || [];
    const totalUsers = usersList.length;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const activeUsers = usersList.filter((u: any) => u.last_login_at && new Date(u.last_login_at) >= thirtyDaysAgo).length;
    const newUsersInPeriod = supabaseFrom && supabaseTo
      ? usersList.filter((u: any) => { const d = u.created_at ? new Date(u.created_at) : null; return d && d >= new Date(supabaseFrom!) && d <= new Date(supabaseTo!); }).length
      : totalUsers;

    const apiCostRow = db.prepare(`SELECT COALESCE(SUM(cost_brl), 0) as total FROM layouts WHERE 1=1 ${sqliteDateFilter}`).get(...sqliteDateParams) as { total: number };
    const apiCost = Number(apiCostRow?.total ?? 0);

    const revenueQuery = sqliteDateFilter
      ? "SELECT COALESCE(SUM(amount_charged), 0) as total FROM transactions WHERE amount_charged > 0 AND date(created_at) >= date(?) AND date(created_at) <= date(?)"
      : "SELECT COALESCE(SUM(amount_charged), 0) as total FROM transactions WHERE amount_charged > 0";
    const revenue = Number((db.prepare(revenueQuery).get(...(sqliteDateFilter ? sqliteDateParams : [])) as any)?.total ?? 0);
    const profit = revenue - apiCost;
    const totalApiInvestment = Number((db.prepare("SELECT COALESCE(SUM(cost_brl), 0) as total FROM layouts").get() as any)?.total ?? 0);

    const trendData = db.prepare(`
      SELECT strftime('%Y-%m', created_at) as month, COUNT(DISTINCT user_email) as active_users,
        SUM(cost_brl) as api_cost, COUNT(*) as designs_count
      FROM layouts WHERE user_email IS NOT NULL AND user_email != ''
      GROUP BY strftime('%Y-%m', created_at) ORDER BY month DESC LIMIT 12
    `).all() as any[];

    const { data: wallets } = await supabase.from("wallets").select("balance, tokens_balance");
    const avgBalance = wallets?.length ? wallets.reduce((a: number, w: any) => a + Number(w.balance ?? 0), 0) / wallets.length : 0;
    const avgTokensBalance = wallets?.length ? Math.round(wallets.reduce((a: number, w: any) => a + Number(w.tokens_balance ?? 0), 0) / wallets.length) : 0;

    const tokensAvgRow = db.prepare(`SELECT COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens, COUNT(*) as cnt FROM layouts WHERE 1=1 ${sqliteDateFilter}`).get(...(sqliteDateFilter ? sqliteDateParams : [])) as any;
    const avgTokensPerDesign = tokensAvgRow?.cnt > 0 ? Math.round((tokensAvgRow.total_tokens || 0) / tokensAvgRow.cnt) : 0;

    const utilizedCount = (db.prepare("SELECT DISTINCT user_email FROM layouts WHERE user_email IS NOT NULL AND user_email != ''").all() as any[]).length;
    const rechargedCount = (db.prepare("SELECT DISTINCT user_email FROM transactions WHERE amount_charged > 0 AND user_email IS NOT NULL").all() as any[]).length;

    let utilizedInPeriod = utilizedCount;
    let rechargedInPeriod = rechargedCount;
    if (sqliteDateFilter && sqliteDateParams.length) {
      utilizedInPeriod = (db.prepare(`SELECT COUNT(DISTINCT user_email) as c FROM layouts WHERE user_email IS NOT NULL AND user_email != '' AND date(created_at) >= date(?) AND date(created_at) <= date(?)`).get(...sqliteDateParams) as any)?.c ?? 0;
      rechargedInPeriod = (db.prepare(`SELECT COUNT(DISTINCT user_email) as c FROM transactions WHERE amount_charged > 0 AND user_email IS NOT NULL AND date(created_at) >= date(?) AND date(created_at) <= date(?)`).get(...sqliteDateParams) as any)?.c ?? 0;
    }

    res.json({
      users: { total: totalUsers, active: activeUsers, newInPeriod: newUsersInPeriod, avgTokensPerDesign },
      financial: { apiCost, revenue, profit, totalApiInvestment },
      trend: trendData.reverse(),
      funnel: { registered: supabaseFrom ? newUsersInPeriod : totalUsers, utilized: utilizedInPeriod, recharged: rechargedInPeriod },
      avgWalletBalance: avgBalance,
      avgTokensBalance,
    });
  } catch (err) {
    console.error("[Admin Dashboard]", err);
    res.status(500).json({ error: "Failed to fetch dashboard data" });
  }
});

// POST /api/admin/global-key — grava GEMINI_API_KEY em app_secrets (Supabase). Usada por todos os usuários.
router.post("/global-key", requireAdmin, async (req, res) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  const key = String(req.body?.gemini_api_key || "").trim();
  try {
    const { error } = await supabase.from("app_secrets").upsert(
      { key: "GEMINI_API_KEY", value: key, updated_at: new Date().toISOString() },
      { onConflict: "key" }
    );
    if (error) {
      const msg = error.code === "42P01" || error.message?.includes("does not exist")
        ? "Tabela app_secrets não existe. Execute supabase_app_secrets.sql no SQL Editor do Supabase."
        : error.message;
      return res.status(500).json({ error: msg });
    }
    process.env.GEMINI_API_KEY = key;
    try {
      const db = getDb();
      db.prepare("INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run("global_gemini_api_key", key);
      db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Nano Bananas Gemini'").run(key);
    } catch (_) {}
    res.json({ success: true });
  } catch (e) {
    console.error("[Admin global-key]", e);
    res.status(500).json({ error: "Falha ao salvar chave" });
  }
});

// GET /api/admin/global-key-status
router.get("/global-key-status", requireAdmin, async (_req, res) => {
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
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: "Hi" }] }], generationConfig: { maxOutputTokens: 2 } }) }
        );
        const body = await apiRes.text();
        const isQuotaError = /quota|RESOURCE_EXHAUSTED|rate|RATE_LIMIT|429/i.test(body);
        if (apiRes.status === 429 || apiRes.status === 503 || (apiRes.status >= 400 && isQuotaError)) keyLimitStatus = "limited";
        else if (apiRes.ok && !body.includes('"error"')) keyLimitStatus = "unlimited";
        else keyLimitStatus = isQuotaError ? "limited" : "error";
      } catch (_) { keyLimitStatus = "error"; }
    }
    res.json({ configured, keyLimitStatus });
  } catch (e) {
    res.status(500).json({ error: "Falha ao verificar status" });
  }
});

// POST /api/admin/users/grant-initial-tokens
router.post("/users/grant-initial-tokens", requireAdmin, async (req, res) => {
  const tokensToAdd = Math.max(0, Math.floor(Number(req.body?.tokens) || 600));
  if (tokensToAdd <= 0) return res.status(400).json({ error: "Quantidade inválida" });

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const { data: wallets } = await supabase.from("wallets").select("user_id, tokens_balance");
    let updated = 0;
    for (const w of wallets || []) {
      if (Math.floor(Number((w as any)?.tokens_balance ?? 0)) === 0) {
        await supabase.from("wallets").update({ tokens_balance: tokensToAdd, updated_at: new Date().toISOString() }).eq("user_id", w.user_id);
        updated++;
      }
    }
    res.json({ success: true, updated, tokens: tokensToAdd });
  } catch (e) {
    console.error("[Admin grant tokens]", e);
    res.status(500).json({ error: "Falha ao conceder tokens" });
  }
});

// POST /api/admin/users/:email/tokens
router.post("/users/:email/tokens", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(req.params.email || "");
  const amt = Math.max(0, Math.floor(Number(req.body?.tokens) || 0));
  if (!email || amt <= 0) return res.status(400).json({ error: "Email e tokens inválidos" });

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const { data: u } = await supabase.from("users").select("id").eq("email", email).maybeSingle();
    if (!u) return res.status(404).json({ error: "Usuário não encontrado" });
    const { data: w } = await supabase.from("wallets").select("tokens_balance").eq("user_id", u.id).maybeSingle();
    const newBal = Math.floor(Number((w as any)?.tokens_balance ?? 0)) + amt;
    const { error } = await supabase.from("wallets").update({ tokens_balance: newBal, updated_at: new Date().toISOString() }).eq("user_id", u.id);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true, tokens_balance: newBal });
  } catch (e) {
    console.error("[Admin add tokens]", e);
    res.status(500).json({ error: "Falha ao adicionar tokens" });
  }
});

/** Taxa fixa Mercado Pago por transação (R$) */
const MP_FEE_PER_TRANSACTION = 0.5;

// GET /api/admin/users
router.get("/users", requireAdmin, async (_req, res) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const { data: rows } = await supabase
      .from("users")
      .select(`id, email, name, role, picture, last_login_at, created_at, wallets(balance, tokens_balance, tokens_used), user_usage(designs_generated, monthly_limit, total_credits)`)
      .order("last_login_at", { ascending: false });

    // Cobrado e custo MP vêm das transações do Supabase (pagamentos Mercado Pago)
    const { data: txRows } = await supabase
      .from("transactions")
      .select("user_id, amount, status")
      .eq("status", "approved");

    const txByUser: Record<string, { total: number; count: number }> = {};
    for (const tx of txRows || []) {
      const uid = (tx as any).user_id;
      if (!uid) continue;
      if (!txByUser[uid]) txByUser[uid] = { total: 0, count: 0 };
      txByUser[uid].total += Number((tx as any).amount ?? 0);
      txByUser[uid].count += 1;
    }

    let db: any = null;
    try { db = getDb(); } catch (_) {}

    const users = (rows || []).map((r: any) => {
      const w = r.wallets?.[0];
      const usage = r.user_usage?.[0];
      const designCount = db ? (db.prepare("SELECT COUNT(*) as c FROM layouts WHERE user_email = ?").get(r.email) as any)?.c ?? 0 : 0;
      const txData = txByUser[r.id] ?? { total: 0, count: 0 };
      const totalCharged = txData.total;
      const txCount = txData.count;
      const mpFee = txCount * MP_FEE_PER_TRANSACTION;
      const totalCost = db ? (db.prepare("SELECT COALESCE(SUM(cost_brl), 0) as c FROM layouts WHERE user_email = ?").get(r.email) as any)?.c ?? 0 : 0;
      const profit = totalCharged - totalCost - mpFee;
      let totalTokensUsed = Math.floor(Number(w?.tokens_used ?? 0));
      if (db) {
        try {
          const row = db.prepare("SELECT COALESCE(SUM(tokens_charged), 0) as c FROM layouts WHERE user_email = ?").get(r.email) as any;
          if (row != null) totalTokensUsed = Math.floor(Number(row.c ?? 0));
        } catch (_) {}
      }
      return {
        id: r.id, email: r.email, name: r.name, role: r.role, picture: r.picture,
        last_login_at: r.last_login_at, created_at: r.created_at,
        balance: Number(w?.balance ?? 0),
        tokens_balance: Math.floor(Number(w?.tokens_balance ?? 0)),
        tokens_used: totalTokensUsed,
        designs_generated: usage?.designs_generated ?? 0,
        monthly_limit: usage?.monthly_limit ?? 10,
        design_count: designCount,
        total_charged: totalCharged,
        total_real_cost: totalCost,
        tx_count: txCount,
        mp_fee: mpFee,
        profit,
      };
    });

    res.json(users);
  } catch (err) {
    console.error("[Admin Users]", err);
    res.status(500).json({ error: "Failed to fetch admin users" });
  }
});

export default router;
