create table if not exists public.ads (
  id text primary key,
  title text,
  description text,
  category text,
  starting_bid numeric,
  current_bid numeric,
  bid_count integer default 0,
  image_url text,
  image_urls jsonb,
  seller_id text,
  seller_name text,
  end_time timestamptz,
  status text default 'active',
  location text,
  delivery_info text,
  accepts_swap boolean default false,
  has_defects boolean default false,
  bids jsonb,
  swap_offers jsonb,
  chat_messages jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_ads_status_end_time on public.ads(status, end_time);
