-- Migration: Wallet em BRL + tokens separados
-- Execute no SQL Editor do Supabase
-- balance = saldo em reais (BRL)
-- tokens_balance = tokens disponíveis para uso
-- tokens_used = tokens já consumidos (para exibir "Uso: x de y")

ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_balance integer DEFAULT 0;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_used integer DEFAULT 0;

-- balance permanece em BRL
