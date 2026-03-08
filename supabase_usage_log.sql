-- Tabela de log de uso de tokens (Supabase)
-- Execute no SQL Editor do Supabase

CREATE TABLE IF NOT EXISTS public.usage_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  tokens_charged integer NOT NULL DEFAULT 0,
  cost_brl decimal(10,4) DEFAULT 0,
  idempotency_key text UNIQUE,
  created_at timestamp with time zone DEFAULT now()
);

-- Índice para buscar por idempotency_key (evitar débito duplicado)
CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_log_idempotency ON public.usage_log(idempotency_key) WHERE idempotency_key IS NOT NULL;

-- Índice para listar uso por usuário
CREATE INDEX IF NOT EXISTS idx_usage_log_user_created ON public.usage_log(user_id, created_at DESC);

-- RLS: apenas service_role acessa (backend)
ALTER TABLE public.usage_log ENABLE ROW LEVEL SECURITY;

-- Sem policies para usuários: apenas backend (service_role) insere/consulta
