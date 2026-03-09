-- Adiciona colunas para dados completos da venda na tabela transactions
-- Execute no SQL Editor do Supabase

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS package_id uuid,
  ADD COLUMN IF NOT EXISTS tokens_included integer,
  ADD COLUMN IF NOT EXISTS package_name text;

-- Opcional: FK para package_id (se a tabela packages existir)
-- ALTER TABLE public.transactions ADD CONSTRAINT transactions_package_id_fkey 
--   FOREIGN KEY (package_id) REFERENCES public.packages(id);
