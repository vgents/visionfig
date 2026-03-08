-- SQL Schema for Supabase - Run this in your Supabase SQL Editor

-- 1. Profiles Table (Extends Auth.Users)
create table public.profiles (
  id uuid references auth.users on delete cascade not null primary key,
  updated_at timestamp with time zone default now(),
  full_name text,
  avatar_url text,
  email text
);

-- 2. User Usage & Limits Table
create table public.user_usage (
  user_id uuid references public.profiles(id) on delete cascade not null primary key,
  designs_generated int default 0,
  monthly_limit int default 10, -- Default free limit
  total_credits int default 0, -- Purchased credits
  last_reset_date timestamp with time zone default now()
);

-- 3. Wallets (Balance Management)
create table public.wallets (
  user_id uuid references public.profiles(id) on delete cascade not null primary key,
  balance decimal(10,2) default 0.00,
  currency text default 'BRL',
  updated_at timestamp with time zone default now()
);

-- 4. Transactions (Mercado Pago Integration)
create table public.transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  amount decimal(10,2) not null,
  currency text default 'BRL',
  status text not null, -- 'pending', 'approved', 'rejected', 'cancelled'
  payment_method text, -- 'pix', 'credit_card'
  mercado_pago_id text unique, -- MP Payment ID
  external_reference text, -- Your internal reference
  description text,
  created_at timestamp with time zone default now()
);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.user_usage enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;

-- Policies
create policy "Users can view their own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update their own profile" on public.profiles for update using (auth.uid() = id);

create policy "Users can view their own usage" on public.user_usage for select using (auth.uid() = user_id);

create policy "Users can view their own wallet" on public.wallets for select using (auth.uid() = user_id);

create policy "Users can view their own transactions" on public.transactions for select using (auth.uid() = user_id);

-- Trigger Function: Create profile, usage, and wallet on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, avatar_url, email)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url', new.email);

  insert into public.user_usage (user_id)
  values (new.id);

  insert into public.wallets (user_id)
  values (new.id);

  return new;
end;
$$ language plpgsql security definer;

-- Trigger: Execute function after auth.users insert
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 5. App Secrets (API keys - only accessible via service_role)
-- Used by the backend to load GEMINI_API_KEY, POLLINATIONS_API_KEY, etc.
-- Run in Supabase SQL Editor:
--   INSERT INTO public.app_secrets (key, value) VALUES ('GEMINI_API_KEY', 'sua-chave-gemini');
--   INSERT INTO public.app_secrets (key, value) VALUES ('POLLINATIONS_API_KEY', 'sua-chave-pollinations');
create table public.app_secrets (
  key text primary key,
  value text not null,
  updated_at timestamp with time zone default now()
);

alter table public.app_secrets enable row level security;

-- No policies: only service_role (backend) can access. Anon and authenticated users cannot read.
