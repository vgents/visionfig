-- Execute este arquivo no Supabase SQL Editor para criar a tabela app_secrets.
-- A chave GEMINI_API_KEY é salva aqui pelo admin no Dashboard (Configurar API).
-- Apenas service_role (backend) pode acessar - anon e authenticated não têm permissão.

-- 1. Criar a tabela (se não existir)
create table if not exists public.app_secrets (
  key text primary key,
  value text not null default '',
  updated_at timestamp with time zone default now()
);

alter table public.app_secrets enable row level security;

-- Sem policies: apenas service_role acessa. Frontend nunca vê as chaves.

-- 2. Verificar se existe: SELECT * FROM public.app_secrets; (via service_role)
-- 3. Inserir/atualizar manualmente (opcional - o admin pode fazer pelo Dashboard):
insert into public.app_secrets (key, value) values ('GEMINI_API_KEY', '')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- Mercado Pago (Checkout Transparente)
insert into public.app_secrets (key, value) values ('MERCADOPAGO_PUBLIC_KEY', '')
on conflict (key) do update set value = excluded.value, updated_at = now();
insert into public.app_secrets (key, value) values ('MERCADOPAGO_ACCESS_TOKEN', '')
on conflict (key) do update set value = excluded.value, updated_at = now();
