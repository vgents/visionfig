import { Router } from "express";
import * as crypto from "crypto";
import { getDb } from "../db/sqlite";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { isUserAdmin } from "../services/adminService";
import { tokensChargedForDesign, amountToDebitBrl, tokenCostBrl } from "../lib/billing";

const router = Router();

// POST /api/usage/debit — débito de tokens ao concluir uma análise
router.post("/debit", async (req, res) => {
  const user = (req.session as any)?.user;
  if (!user?.email) return res.status(401).json({ error: "Não autenticado" });

  const { input_tokens, output_tokens, cost_brl, idempotency_key } = req.body || {};
  const inputTokens = Math.max(0, Math.floor(Number(input_tokens) || 0));
  const outputTokens = Math.max(0, Math.floor(Number(output_tokens) || 0));
  const costBRL = Number(cost_brl ?? tokenCostBrl(inputTokens, outputTokens));
  const tokensToCharge = tokensChargedForDesign(inputTokens, outputTokens);

  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    if (await isUserAdmin(user.email)) {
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
      await supabase.from("wallets").upsert(
        { user_id: userId, tokens_balance: 600, tokens_used: 0 },
        { onConflict: "user_id", ignoreDuplicates: true }
      );
    }

    if (idempotency_key) {
      const { data: existing, error: logErr } = await supabase
        .from("usage_log")
        .select("id, tokens_charged")
        .eq("idempotency_key", idempotency_key)
        .maybeSingle();
      if (!logErr && existing) {
        return res.json({ success: true, tokens_charged: (existing as any).tokens_charged, idempotent: true });
      }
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
      updated_at: new Date().toISOString(),
    }).eq("user_id", u.id);

    if (updateErr) return res.status(500).json({ error: "Falha ao debitar tokens" });

    const { error: insertErr } = await supabase.from("usage_log").insert({
      user_id: u.id,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      tokens_charged: tokensToCharge,
      cost_brl: costBRL,
      idempotency_key: idempotency_key || null,
    });

    if (insertErr) {
      if (insertErr.code === "23505") return res.json({ success: true, tokens_charged: tokensToCharge, idempotent: true });
      if (insertErr.code === "42P01") console.warn("[Usage Debit] Tabela usage_log não existe. Execute supabase_usage_log.sql.");
      else console.error("[Usage Debit] usage_log insert:", insertErr);
    }

    try {
      const db = getDb();
      db.prepare(`
        INSERT INTO transactions (user_email, amount_charged, real_cost, input_tokens, output_tokens, description)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(user.email, amountBRL, costBRL, inputTokens, outputTokens, `Análise de design (${tokensToCharge} tokens)`);
    } catch (_) { /* SQLite é opcional aqui */ }

    res.json({
      success: true,
      tokens_charged: tokensToCharge,
      tokens_balance: Math.max(0, tokensBal - tokensToCharge),
      balance: newBalance,
    });
  } catch (e) {
    console.error("[Usage Debit]", e);
    res.status(500).json({ error: "Falha ao processar débito" });
  }
});

// POST /api/user/usage — atualizar designs_generated / total_credits
router.post("/user-usage", async (req, res) => {
  const user = (req.session as any)?.user;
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

  const { data: updated, error } = await supabase
    .from("user_usage")
    .update({ designs_generated: newGenerated, total_credits: newCredits })
    .eq("user_id", u.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(updated);
});

export default router;
