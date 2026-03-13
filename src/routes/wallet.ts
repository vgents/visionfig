import { Router } from "express";
import { getDb } from "../db/sqlite";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

// GET /api/wallet
router.get("/", requireAuth, async (req, res) => {
  const user = (req.session as any).user;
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

// POST /api/wallet/topup
router.post("/topup", requireAuth, async (req, res) => {
  const user = (req.session as any).user;
  const { tokens, amount } = req.body || {};
  const amtBRL = Math.max(0, Number(amount) || 0);
  const tokensToAdd = Math.max(0, Math.floor(Number(tokens) || 0));

  if (amtBRL <= 0 && tokensToAdd <= 0) {
    return res.status(400).json({ error: "Valor inválido" });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
    if (!u) return res.status(404).json({ error: "Usuário não encontrado" });

    const { data: w } = await supabase.from("wallets").select("balance, tokens_balance").eq("user_id", u.id).maybeSingle();
    const curBal = Number(w?.balance ?? 0);
    const curTokens = Math.floor(Number((w as any)?.tokens_balance ?? 0));
    const newBal = curBal + amtBRL;
    const newTokens = curTokens + tokensToAdd;

    const updatePayload: Record<string, unknown> = { balance: newBal, updated_at: new Date().toISOString() };
    if (tokensToAdd > 0) updatePayload.tokens_balance = newTokens;

    const { error } = await supabase.from("wallets").update(updatePayload).eq("user_id", u.id);
    if (error) return res.status(500).json({ error: error.message });

    if (amtBRL > 0) {
      try {
        const db = getDb();
        db.prepare("INSERT OR IGNORE INTO user_settings (user_email, credit_balance, role) VALUES (?, 0, 'USER')").run(user.email);
        db.prepare("UPDATE user_settings SET credit_balance = credit_balance + ? WHERE user_email = ?").run(amtBRL, user.email);
      } catch (_) { /* SQLite é opcional */ }
    }

    res.json({ success: true, balance: newBal, tokens_balance: newTokens });
  } catch (e) {
    console.error("[Wallet TopUp]", e);
    res.status(500).json({ error: "Falha ao processar recarga" });
  }
});

export default router;
