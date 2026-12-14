-- Optional wide (21:9 / 16:9) image for the catalog billboard and course hero.
-- Falls back to cover_url when empty.
alter table public.courses add column if not exists banner_url text;
