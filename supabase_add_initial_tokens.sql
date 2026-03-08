-- Concede 600 tokens iniciais a todos os usuários que têm 0 tokens
-- Execute no SQL Editor do Supabase (após ter tokens_balance na tabela wallets)

UPDATE public.wallets
SET tokens_balance = COALESCE(tokens_balance, 0) + 600,
    updated_at = now()
WHERE COALESCE(tokens_balance, 0) = 0;
