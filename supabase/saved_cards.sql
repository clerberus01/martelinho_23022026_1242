create table if not exists public.saved_cards (
  card_token text primary key,
  user_id text not null,
  brand text,
  last_digits text,
  payment_type text,
  lgpd_consent_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists idx_saved_cards_user_id on public.saved_cards(user_id);
