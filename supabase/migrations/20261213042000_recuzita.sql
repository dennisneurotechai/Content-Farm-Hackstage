-- Recuzita (docs/17-reteta-standard.md, secțiunea Recuzita; decizia din 13 dec în docs/DECISIONS.md): obiectele recurente din
-- clipuri (biletul Beach, Please!, un logo, un obiect de scenă), cu poza lor ca referință exactă pentru cadre și video.
-- Tabela a fost creată prin SQL la 04:00 (Dennis); migrarea o reproduce identic și e idempotentă, deci nu schimbă baza live.
-- Scrie: web (ecranul Recuzită, formularul Brief nou). Citesc: pipeline/app.py (Dennis) și workerul (brief.direct).

-- Biblioteca de obiecte
create table if not exists props (
  id uuid primary key default gen_random_uuid(),
  name text not null,                                   -- numele obiectului („Biletul Beach, Please!”)
  description text,                                     -- o descriere scurtă: ce e, ce trebuie să se vadă
  image_url text not null,                              -- calea pozei în bucketul media (props/…)
  aliases text[] default '{}'::text[],                  -- alte nume după care îl recunoaște regizorul („bilet”, „brățara”)
  created_at timestamptz not null default now()
);

-- Obiectele alese pe un brief; gol sau null = regizorul vede toată biblioteca
alter table briefs add column if not exists props uuid[];

-- Echipa (authenticated) citește și scrie biblioteca
alter table props enable row level security;
drop policy if exists props_auth_all on props;
create policy props_auth_all on props for all to authenticated using (true) with check (true);
