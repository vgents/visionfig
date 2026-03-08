-- Concede tokens e créditos a TODOS os usuários para uso do sistema
-- Execute no SQL Editor do Supabase
-- Mínimo: 500 tokens por design. Este script dá 6000 tokens e R$ 50 de saldo a todos.

-- 1. Garantir que as colunas existam
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_balance integer DEFAULT 0;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS tokens_used integer DEFAULT 0;

-- 2. Garantir mínimo de 6000 tokens e R$ 50 para TODOS (não reduz quem já tem mais)
UPDATE public.wallets
SET 
  tokens_balance = GREATEST(COALESCE(tokens_balance, 0), 6000),
  balance = GREATEST(COALESCE(CAST(balance AS numeric), 0), 50),
  updated_at = now();
