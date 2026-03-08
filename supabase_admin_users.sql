-- Tabela de usuários administradores e usuários - Supabase
-- Execute TODO o script no SQL Editor

-- 1. Tabela users (todos os usuários que logam no sistema)
create table if not exists public.users (
  id uuid default gen_random_uuid() primary key,
  email text not null unique,
  name text,
  picture text,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  last_login_at timestamp with time zone default now(),
  created_at timestamp with time zone default now()
);

create index if not exists idx_users_email on public.users(email);

-- 2. Tabela admin_users (apenas administradores - fonte de verdade para role ADMIN)
create table if not exists public.admin_users (
  id uuid default gen_random_uuid() primary key,
  email text not null unique,
  role text not null default 'ADMIN' check (role in ('ADMIN', 'SUPER_ADMIN')),
  created_at timestamp with time zone default now(),
  notes text
);

-- Migração: adicionar coluna role se a tabela foi criada antes (sem role)
alter table public.admin_users add column if not exists role text not null default 'ADMIN';

create index if not exists idx_admin_users_email on public.admin_users(email);

-- 3. RLS
alter table public.users enable row level security;
alter table public.admin_users enable row level security;

-- 4. Inserir primeiro admin
insert into public.admin_users (email, role, notes)
values ('vieirajjr@gmail.com', 'ADMIN', 'Admin principal')
on conflict (email) do update set role = excluded.role;
