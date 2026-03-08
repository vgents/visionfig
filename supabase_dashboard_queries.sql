-- Queries de referência para o Dashboard Estratégico
-- Os dados são agregados via API /api/admin/dashboard (server.ts)
-- Fontes: public.users (Supabase), wallets (Supabase), layouts/transactions (SQLite)

-- 1. Usuários (Supabase)
-- Total: SELECT COUNT(*) FROM public.users;
-- Ativos: últimos 30 dias em last_login_at
-- Novos no período: created_at entre dateFrom e dateTo

-- 2. Custo API (SQLite layouts)
-- SELECT COALESCE(SUM(cost_brl), 0) FROM layouts WHERE date(created_at) BETWEEN ? AND ?;

-- 3. Receita (SQLite transactions)
-- SELECT COALESCE(SUM(amount_charged), 0) FROM transactions WHERE amount_charged > 0 AND date(created_at) BETWEEN ? AND ?;

-- 4. Total investido em APIs (todos os tempos)
-- SELECT COALESCE(SUM(cost_brl), 0) FROM layouts;

-- 5. Tendência de uso (por mês)
-- SELECT strftime('%Y-%m', created_at) as month,
--        COUNT(DISTINCT user_email) as active_users,
--        SUM(cost_brl) as api_cost,
--        COUNT(*) as designs_count
-- FROM layouts
-- WHERE user_email IS NOT NULL
-- GROUP BY strftime('%Y-%m', created_at)
-- ORDER BY month DESC LIMIT 12;

-- 6. Funil
-- Cadastrados: COUNT(users) ou novos no período
-- Utilizaram: COUNT(DISTINCT user_email) FROM layouts
-- Recarregaram: COUNT(DISTINCT user_email) FROM transactions WHERE amount_charged > 0

-- 7. Saldo médio wallet (Supabase)
-- SELECT AVG(balance) FROM wallets;
