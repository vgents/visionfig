-- Atualiza saldos das carteiras com valores diferentes para testar status de pagamento
-- Execute no SQL Editor do Supabase
-- Status: vermelho (0), laranja (5-15), verde (>15)

-- Atribui saldos variados aos primeiros 5 usuários (por ordem de id)
WITH ranked AS (
  SELECT user_id, ROW_NUMBER() OVER (ORDER BY user_id) as rn
  FROM public.wallets
)
UPDATE public.wallets w
SET balance = CASE
  WHEN r.rn = 1 THEN 0
  WHEN r.rn = 2 THEN 3
  WHEN r.rn = 3 THEN 8.50
  WHEN r.rn = 4 THEN 12
  WHEN r.rn = 5 THEN 25
  ELSE w.balance
END,
updated_at = now()
FROM ranked r
WHERE w.user_id = r.user_id AND r.rn <= 5;
