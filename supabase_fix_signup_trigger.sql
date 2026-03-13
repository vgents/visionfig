-- ============================================================
-- Fix: erro 500 no signup (conflito de ordem entre triggers)
-- Execute no SQL Editor do Supabase
-- ============================================================

-- 1. Remove os dois triggers antigos que conflitam
DROP TRIGGER IF EXISTS on_auth_user_created            ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_sync_users ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_00_sync_users ON auth.users;

-- 2. Cria uma única função que executa tudo na ordem certa
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Passo 1: inserir em public.users (base de tudo)
  INSERT INTO public.users (id, email, name, picture, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    'USER'
  )
  ON CONFLICT (email) DO UPDATE SET
    name         = COALESCE(EXCLUDED.name, public.users.name),
    picture      = COALESCE(EXCLUDED.picture, public.users.picture),
    last_login_at = now();

  -- Passo 2: inserir em profiles (Supabase Auth nativo)
  INSERT INTO public.profiles (id, full_name, avatar_url, email)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  -- Passo 3: criar usage (usa id do public.users — já existe no passo 1)
  INSERT INTO public.user_usage (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  -- Passo 4: criar wallet com tokens iniciais
  INSERT INTO public.wallets (user_id, balance, tokens_balance, tokens_used)
  VALUES (NEW.id, 0.00, 600, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 3. Recria o trigger único com nome claro
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
