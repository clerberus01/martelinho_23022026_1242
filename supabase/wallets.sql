create table if not exists public.wallets (
  user_id text primary key,
  balance numeric default 0,
  updated_at timestamptz default now()
);
