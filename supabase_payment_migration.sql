-- ============================================================
-- Migration: Sistema de Pagamento
-- Execute no SQL Editor do Supabase (ordem importa)
-- ============================================================

-- 1. Colunas de tokens na wallet (caso não tenham sido adicionadas ainda)
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_balance integer DEFAULT 0;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_used    integer DEFAULT 0;

-- 2. Colunas de rastreio de pacote nas transactions
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS package_id      uuid;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS tokens_included integer DEFAULT 0;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS package_name    text;

-- 3. Campo de idempotência nas transactions (evita duplo crédito)
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS credited boolean DEFAULT false;

-- 4. Função atômica para creditar wallet
--    Usa UPDATE simples — o banco garante atomicidade por linha.
--    Chamada apenas pelo backend (service_role), nunca pelo frontend.
CREATE OR REPLACE FUNCTION public.credit_wallet(
  p_user_id    uuid,
  p_amount_brl decimal,
  p_tokens     integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Tenta atualizar a wallet existente
  UPDATE public.wallets
  SET
    balance        = balance + p_amount_brl,
    tokens_balance = tokens_balance + p_tokens,
    updated_at     = now()
  WHERE user_id = p_user_id;

  -- Se o usuário não tiver wallet ainda, cria
  IF NOT FOUND THEN
    INSERT INTO public.wallets (user_id, balance, tokens_balance, tokens_used)
    VALUES (p_user_id, p_amount_brl, p_tokens, 0);
  END IF;
END;
$$;

-- 5. Permissão: apenas service_role pode chamar a função
REVOKE EXECUTE ON FUNCTION public.credit_wallet FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.credit_wallet TO service_role;
