-- Imită pe un Postgres gol piesele pe care Supabase le are deja (roluri, storage, realtime),
-- ca migrarea să se poată rula în testul tests/db.test.ts. Nu se aplică niciodată pe Supabase.
create role anon; create role authenticated; create role service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text);
alter table storage.objects enable row level security;
create publication supabase_realtime;
