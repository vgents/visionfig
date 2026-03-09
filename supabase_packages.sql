-- Tabela de pacotes (produtos à venda)
-- Execute no SQL Editor do Supabase

CREATE TABLE IF NOT EXISTS public.packages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  price_brl decimal(10,2) NOT NULL,
  tokens_included integer NOT NULL DEFAULT 0,
  balance_brl decimal(10,2) NOT NULL DEFAULT 0,
  features jsonb DEFAULT '[]',
  is_popular boolean DEFAULT false,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;

-- Política: qualquer um pode listar pacotes ativos
DROP POLICY IF EXISTS "Anyone can view active packages" ON public.packages;
CREATE POLICY "Anyone can view active packages"
  ON public.packages FOR SELECT
  USING (is_active = true);

-- Se transactions.user_id referencia profiles, pode ser necessário migrar para users.
-- Para projetos que usam public.users: 
-- ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_user_id_fkey;
-- ALTER TABLE public.transactions ADD CONSTRAINT transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);

-- Seed: 3 pacotes com estratégia de marketing (Standard, Premium destaque, Ultimate)
INSERT INTO public.packages (name, slug, price_brl, tokens_included, balance_brl, features, is_popular, sort_order) VALUES
  (
    'Standard',
    'standard',
    29.90,
    3000,
    29.90,
    '["3.000 tokens", "~6 designs", "Suporte por email"]'::jsonb,
    false,
    1
  ),
  (
    'Premium',
    'premium',
    59.90,
    8000,
    59.90,
    '["8.000 tokens", "~16 designs", "Suporte prioritário", "Melhor custo/token"]'::jsonb,
    true,
    2
  ),
  (
    'Ultimate',
    'ultimate',
    99.90,
    15000,
    99.90,
    '["15.000 tokens", "~30 designs", "Suporte prioritário", "Máximo de designs"]'::jsonb,
    false,
    3
  )
ON CONFLICT (slug) DO UPDATE SET
  name = excluded.name,
  price_brl = excluded.price_brl,
  tokens_included = excluded.tokens_included,
  balance_brl = excluded.balance_brl,
  features = excluded.features,
  is_popular = excluded.is_popular,
  sort_order = excluded.sort_order,
  updated_at = now();
