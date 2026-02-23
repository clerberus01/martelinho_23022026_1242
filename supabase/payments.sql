-- Payments table
create table if not exists public.payments (
  id text primary key,
  user_id text,
  ad_id text,
  type text,
  status text,
  value numeric,
  customer text,
  external_reference text,
  invoice_url text,
  raw jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Payment events table
create table if not exists public.payment_events (
  id bigserial primary key,
  payment_id text,
  event text,
  status text,
  raw jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_payments_user_id on public.payments(user_id);
create index if not exists idx_payments_ad_id on public.payments(ad_id);
create index if not exists idx_payment_events_payment_id on public.payment_events(payment_id);
