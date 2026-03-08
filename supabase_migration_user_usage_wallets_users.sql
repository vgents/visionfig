-- Migração: user_usage e wallets passam a referenciar public.users (unifica Google e Supabase Auth)
-- Execute no SQL Editor do Supabase (já aplicado via MCP)

-- 1. Garantir que todos os profiles estejam em public.users
INSERT INTO public.users (id, email, name, picture, role)
SELECT p.id, p.email, p.full_name, p.avatar_url, 'USER'
FROM public.profiles p
ON CONFLICT (email) DO NOTHING;

-- 2. Alterar FKs de user_usage e wallets para public.users
ALTER TABLE public.user_usage DROP CONSTRAINT IF EXISTS user_usage_user_id_fkey;
ALTER TABLE public.wallets DROP CONSTRAINT IF EXISTS wallets_user_id_fkey;

ALTER TABLE public.user_usage
  ADD CONSTRAINT user_usage_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.wallets
  ADD CONSTRAINT wallets_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- 3. Ordem dos triggers: sync (public.users) deve rodar ANTES de handle_new_user (user_usage, wallets)
-- Renomear para garantir: on_auth_user_created_00_sync roda antes de on_auth_user_created
DROP TRIGGER IF EXISTS on_auth_user_created_sync_users ON auth.users;
CREATE TRIGGER on_auth_user_created_00_sync_users
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.sync_auth_user_to_public_users();
