alter table profiles
  add column if not exists interests text[] default '{}'::text[],
  add column if not exists onboarding_completed boolean default false;
