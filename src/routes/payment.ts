import { Router } from "express";
import * as crypto from "crypto";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

// ─── helpers ──────────────────────────────────────────────────────────────────

/** Credita balance (BRL) + tokens na wallet via função atômica do Supabase. */
async function creditWallet(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  amountBRL: number,
  tokens: number
): Promise<void> {
  if (!supabase) throw new Error("Supabase não configurado");

  const { error } = await supabase.rpc("credit_wallet", {
    p_user_id:    userId,
    p_amount_brl: amountBRL,
    p_tokens:     tokens,
  });

  if (error) throw new Error(`credit_wallet RPC failed: ${error.message}`);
}

/** Valida assinatura do webhook do Mercado Pago.
 *  Retorna true se válido ou se MERCADOPAGO_WEBHOOK_SECRET não estiver configurado. */
function validateWebhookSignature(req: any): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return true; // sem secret configurado, deixa passar (dev)

  const xSignature  = req.headers["x-signature"] as string | undefined;
  const xRequestId  = req.headers["x-request-id"] as string | undefined;
  const dataId      = req.query?.["data.id"] ?? req.body?.data?.id;

  if (!xSignature || !xRequestId || !dataId) return false;

  // Extrai ts e v1 do header: "ts=<timestamp>,v1=<hash>"
  const parts: Record<string, string> = {};
  xSignature.split(",").forEach((part) => {
    const [key, val] = part.split("=");
    if (key && val) parts[key.trim()] = val.trim();
  });

  if (!parts.ts || !parts.v1) return false;

  const manifest = `id:${dataId};request-id:${xRequestId};ts:${parts.ts};`;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

/** Busca status de um pagamento diretamente no MP. */
async function fetchMpPayment(paymentId: string | number): Promise<any> {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado");
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`MP status ${res.status}`);
  return res.json();
}

/** Tokens por real para plano personalizado (100 tokens/R$1) */
const TOKENS_PER_BRL = 100;
/** Valor mínimo para plano personalizado (R$) */
const CUSTOM_MIN_BRL = 1;

// ─── routes ───────────────────────────────────────────────────────────────────

// GET /api/payment/public-key
router.get("/public-key", (_req, res) => {
  const key = process.env.MERCADOPAGO_PUBLIC_KEY || "";
  res.json({ publicKey: key || null });
});

// POST /api/payment/cancel — cancela pagamento PIX pendente (payment_id no body ou query)
router.post("/cancel", requireAuth, async (req, res) => {
  const paymentId = String(req.body?.payment_id ?? req.query?.payment_id ?? "").trim();
  if (!paymentId) return res.status(400).json({ error: "payment_id é obrigatório" });
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) return res.status(500).json({ error: "Mercado Pago não configurado" });

  try {
    const payment = await fetchMpPayment(paymentId);
    if (payment.status === "approved") {
      return res.status(400).json({ error: "Pagamento já foi aprovado e não pode ser cancelado." });
    }
    if (payment.status === "cancelled" || payment.status === "rejected") {
      return res.json({ success: true, status: "cancelled", message: "Pagamento já estava cancelado." });
    }

    const cancelRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status: "cancelled" }),
    });

    if (!cancelRes.ok) {
      const errData = await cancelRes.json().catch(() => ({}));
      return res.status(400).json({ error: errData.message || "Falha ao cancelar pagamento" });
    }
    res.json({ success: true, status: "cancelled" });
  } catch (e: any) {
    console.error("[Payment Cancel]", e.message);
    res.status(500).json({ error: "Falha ao cancelar pagamento" });
  }
});

// GET /api/payment/status/:paymentId  — polling para PIX pendente
router.get("/status/:paymentId", requireAuth, async (req, res) => {
  const { paymentId } = req.params;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  try {
    const payment = await fetchMpPayment(paymentId);
    const status: string = payment.status;

    if (status === "approved") {
      // Tenta creditar (protegido por campo `credited` — não credita duas vezes)
      const { data: tx } = await supabase
        .from("transactions")
        .select("id, credited, tokens_included, user_id")
        .eq("mercado_pago_id", String(paymentId))
        .maybeSingle();

      if (tx && !tx.credited) {
        await creditWallet(supabase, tx.user_id, Number(payment.transaction_amount), tx.tokens_included ?? 0);
        await supabase
          .from("transactions")
          .update({ status: "approved", credited: true })
          .eq("id", tx.id);
      }
    }

    res.json({ status, payment_id: paymentId });
  } catch (e: any) {
    console.error("[Payment Status]", e.message);
    res.status(500).json({ error: "Falha ao verificar status" });
  }
});

// POST /api/payment/create
router.post("/create", requireAuth, async (req, res) => {
  const user = (req.session as any).user;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ error: "Supabase não configurado" });

  const {
    package_id, package_slug, payment_method,
    card_token, payment_method_id, issuer_id,
    installments, payer_identification_type, payer_identification_number,
    custom_amount,
  } = req.body || {};

  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) return res.status(500).json({ error: "Mercado Pago não configurado" });

  // Plano personalizado: não busca no banco, usa custom_amount diretamente
  const isCustomPlan = custom_amount !== undefined || package_id === "custom" || package_slug === "custom";
  let pkg: { id: string; name: string; price_brl: number; tokens_included: number } | null = null;

  if (isCustomPlan) {
    const amount = custom_amount !== undefined ? Number(custom_amount) : NaN;
    if (!amount || amount < CUSTOM_MIN_BRL) {
      return res.status(400).json({
        error: `Para o plano personalizado, informe o valor (mín. R$ ${CUSTOM_MIN_BRL},00)`,
      });
    }
    pkg = {
      id: "custom",
      name: "Personalizado",
      price_brl: Math.round(amount * 100) / 100,
      tokens_included: Math.floor(amount * TOKENS_PER_BRL),
    };
  } else {
    try {
      const query = supabase.from("packages").select("id, name, price_brl, tokens_included");
      const { data } = package_id
        ? await query.eq("id", package_id).single()
        : await query.eq("slug", package_slug).single();
      pkg = data;
    } catch (_) {}
    if (!pkg) return res.status(400).json({ error: "Pacote não encontrado" });
  }

  const amount = Number(pkg.price_brl);
  if (!amount || amount <= 0) return res.status(400).json({ error: "Valor inválido" });

  // Busca usuário
  const { data: u } = await supabase.from("users").select("id").eq("email", user.email).maybeSingle();
  if (!u) return res.status(404).json({ error: "Usuário não encontrado" });

  // Idempotency key: único por usuário + pacote + janela de 10 minutos (evita duplo clique)
  const window10m   = Math.floor(Date.now() / (10 * 60 * 1000));
  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${u.id}:${pkg.id}:${payment_method}:${window10m}`)
    .digest("hex");

  const externalRef = `pkg_${pkg.id}_${u.id}_${Date.now()}`;

  // Monta body do MP
  const body: Record<string, unknown> = {
    transaction_amount: amount,
    description: `${pkg.name} — ${pkg.tokens_included.toLocaleString("pt-BR")} tokens`,
    external_reference: externalRef,
    payer: { email: user.email },
  };

  if (payment_method === "pix") {
    body.payment_method_id = "pix";
    // QR code expira em 3 minutos
    body.date_of_expiration = new Date(Date.now() + 3 * 60 * 1000).toISOString();
  } else if (payment_method === "card" && card_token) {
    body.payment_method_id = payment_method_id;
    body.token             = card_token;
    body.installments      = installments || 1;
    if (issuer_id) body.issuer_id = Number(issuer_id);
    if (payer_identification_type && payer_identification_number) {
      (body.payer as any).identification = {
        type:   payer_identification_type,
        number: payer_identification_number,
      };
    }
  } else {
    return res.status(400).json({ error: "Meio de pagamento inválido" });
  }

  // Chama MP
  let mpData: any = {};
  try {
    const mpRes = await fetch("https://api.mercadopago.com/v1/payments", {
      method:  "POST",
      headers: {
        "Content-Type":      "application/json",
        Authorization:       `Bearer ${accessToken}`,
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
    });
    const text = await mpRes.text();
    mpData = text ? JSON.parse(text) : {};
    if (!mpRes.ok) {
      const msg    = mpData.message || mpData.error || "Falha ao criar pagamento";
      const detail = mpData.status_detail ? ` (${mpData.status_detail})` : "";
      return res.status(400).json({ error: msg + detail });
    }
  } catch (e: any) {
    console.error("[Payment Create] MP fetch error:", e.message);
    return res.status(500).json({ error: "Falha na comunicação com Mercado Pago" });
  }

  // Registra transação (sempre com package_id + tokens_included)
  const mpPaymentId = mpData.id ? String(mpData.id) : null;
  const txStatus    = mpData.status || "pending";

  await supabase.from("transactions").insert({
    user_id:          u.id,
    amount,
    currency:         "BRL",
    status:           txStatus,
    payment_method,
    mercado_pago_id:  mpPaymentId,
    external_reference: externalRef,
    description:      `Pacote ${pkg.name}`,
    package_id:       pkg.id === "custom" ? null : pkg.id,
    tokens_included:  pkg.tokens_included,
    package_name:     pkg.name,
    credited:         false,
  } as any);

  // Crédito imediato (cartão aprovado na hora)
  if (txStatus === "approved" && mpPaymentId) {
    try {
      await creditWallet(supabase, u.id, amount, pkg.tokens_included);
      await supabase
        .from("transactions")
        .update({ credited: true })
        .eq("mercado_pago_id", mpPaymentId);
      return res.json({
        success:        true,
        status:         "approved",
        payment_id:     mpData.id,
        wallet_updated: true,
      });
    } catch (e: any) {
      console.error("[Payment Create] creditWallet failed:", e.message);
      // Pagamento OK mas crédito falhou — retorna para o frontend tentar pelo polling
      return res.json({ success: true, status: "approved_pending_credit", payment_id: mpData.id });
    }
  }

  // PIX: retorna QR code
  if (payment_method === "pix" && mpData.point_of_interaction) {
    const td = mpData.point_of_interaction.transaction_data;
    return res.json({
      success:        true,
      status:         "pending",
      payment_id:     mpData.id,
      qr_code:        td?.qr_code,
      qr_code_base64: td?.qr_code_base64,
      ticket_url:     td?.ticket_url,
    });
  }

  res.json({ success: true, status: txStatus, payment_id: mpData.id });
});

// POST /api/payment/webhook — notificações assíncronas do Mercado Pago
router.post("/webhook", async (req, res) => {
  // MP exige 200 imediato — respondemos primeiro, processamos depois
  res.status(200).send("OK");

  if (!validateWebhookSignature(req)) {
    console.warn("[Webhook] Assinatura inválida — request ignorado");
    return;
  }

  const { type, data } = req.body || {};
  if (type !== "payment" || !data?.id) return;

  const paymentId = data.id;
  try {
    const payment = await fetchMpPayment(paymentId);
    if (payment.status !== "approved" || !payment.external_reference) return;

    const supabase = getSupabaseAdmin();
    if (!supabase) return;

    // Busca transação pelo ID do MP
    const { data: tx } = await supabase
      .from("transactions")
      .select("id, credited, tokens_included, user_id")
      .eq("mercado_pago_id", String(paymentId))
      .maybeSingle();

    if (!tx) {
      // Transação não encontrada — tenta reconstruir pelo external_reference
      const match = String(payment.external_reference).match(/^pkg_(.+)_(.+)_\d+$/);
      if (!match) return;
      const [, pkgId, userId] = match;
      const { data: pkg } = await supabase
        .from("packages")
        .select("tokens_included, price_brl, name")
        .eq("id", pkgId)
        .single();
      if (!pkg) return;
      await creditWallet(supabase, userId, Number(payment.transaction_amount), pkg.tokens_included);
      console.log(`[Webhook] Crédito aplicado (fallback) — user: ${userId}`);
      return;
    }

    if (tx.credited) {
      console.log(`[Webhook] Pagamento ${paymentId} já creditado — ignorando`);
      return;
    }

    await creditWallet(supabase, tx.user_id, Number(payment.transaction_amount), tx.tokens_included ?? 0);
    await supabase
      .from("transactions")
      .update({ status: "approved", credited: true })
      .eq("id", tx.id);

    console.log(`[Webhook] Crédito aplicado — payment: ${paymentId}, user: ${tx.user_id}`);
  } catch (e: any) {
    console.error("[Webhook] Processing error:", e.message);
  }
});

export default router;
