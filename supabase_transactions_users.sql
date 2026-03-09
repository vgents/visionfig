-- Migração: transactions.user_id deve referenciar public.users (para Google OAuth)
-- Execute se a tabela transactions existir e referenciar profiles

-- 1. Remover FK antiga (se existir)
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_user_id_fkey;

-- 2. Adicionar FK para users (se a tabela users existir)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
    ALTER TABLE public.transactions 
    ADD CONSTRAINT transactions_user_id_fkey 
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'transactions_user_id_fkey: %', SQLERRM;
END $$;
