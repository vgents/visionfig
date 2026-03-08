-- Trigger: registrar usuários em public.users ao se cadastrarem (Supabase Auth)
-- Execute no SQL Editor do Supabase

-- 1. Tabela users (se não existir)
create table if not exists public.users (
  id uuid primary key,
  email text not null unique,
  name text,
  picture text,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  last_login_at timestamp with time zone default now(),
  created_at timestamp with time zone default now()
);

create index if not exists idx_users_email on public.users(email);
alter table public.users enable row level security;

-- 2. Função e trigger para inserir em users ao cadastrar (auth.users)
create or replace function public.sync_auth_user_to_public_users()
returns trigger as $$
begin
  insert into public.users (id, email, name, picture, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url',
    'USER'
  )
  on conflict (email) do update set
    name = coalesce(excluded.name, public.users.name),
    picture = coalesce(excluded.picture, public.users.picture),
    last_login_at = now();
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created_sync_users on auth.users;
create trigger on_auth_user_created_sync_users
  after insert on auth.users
  for each row execute procedure public.sync_auth_user_to_public_users();
