-- Stilurile de editare (docs/19-stil-editare.md, decizia din 13 dec în docs/DECISIONS.md): catalogul patternurilor văzute în
-- reel-urile reale ale lui Selly, Nibiru și Beach, Please!, profilul fiecărei surse și stilurile bifate pe brief.
-- Scrie: worker/stil/stil.py (cheia de serviciu). Citesc: web (formularul și detaliile brief-ului), workerul (brief.direct).

-- Catalogul: un rând pe pattern văzut cel puțin o dată (id stabil, citit și de regizor)
create table if not exists edit_patterns (
  id text primary key,                                   -- ex. cut_on_beat, zoom_in, captions_word
  family text not null check (family in ('ritm','treceri','sunet_text','inceput_final')),   -- grupul din formular
  label text not null,                                   -- eticheta în română
  icon text not null,                                    -- numele iconiței din web/src/components/Icon.tsx
  description text not null,                             -- ce înseamnă, o propoziție
  sources jsonb not null default '{}'::jsonb,            -- {"selly": 0.6, "beach": 0.9}: partea din reel-urile sursei în care apare
  sort int not null default 0                            -- ordinea în familie
);

-- Profilul fiecărei surse (forma edit_style din docs/16, secțiunea 2, plus patterns)
create table if not exists edit_profiles (
  source text primary key,                               -- selly, nibiru, beach
  label text not null,                                   -- numele afișat
  handle text not null,                                  -- contul de Instagram analizat
  reels int not null,                                    -- câte reel-uri au intrat în profil
  profile jsonb not null,                                -- ritmul, trecerile, subtitrările, culoarea, hook-ul, finalul, patterns
  updated_at timestamptz not null default now()
);

-- Stilurile bifate în brief (id-uri din edit_patterns); gol = regizorul alege singur
alter table briefs add column if not exists edit_styles text[] not null default '{}';

-- Echipa (authenticated) citește; scrie doar cheia de serviciu (scriptul de analiză)
alter table edit_patterns enable row level security;
alter table edit_profiles enable row level security;
drop policy if exists team_read on edit_patterns;
create policy team_read on edit_patterns for select to authenticated using (true);
drop policy if exists team_read on edit_profiles;
create policy team_read on edit_profiles for select to authenticated using (true);
