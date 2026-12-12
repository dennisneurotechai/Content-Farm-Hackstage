-- Migrarea 1: schema completă Content Farm (M1, Cristian). Se aplică o singură dată pe proiectul Supabase gol.
-- Contractele din docs/02-plan.md + docs/09-avatar.md (avatar_assets, briefs.cast).
-- Citesc: pipeline/ și engine/ (Dennis), web/ (Răzvan), workerul, montage/ și publish/ (Cristian).
-- Câmpurile peste contract sunt marcate „[NOU]” și se anunță în docs/DECISIONS.md.

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- updated_at ținut automat de toate tabelele care îl au
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────── Avatarul ─────────────
create table avatars (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  kind         text not null check (kind in ('fictional','artist')),
  description  text,
  personality  text,
  voice_id     text,                          -- vocea ElevenLabs
  sheet_url    text,                          -- planșa generală (calea din media/)
  refs         text[] not null default '{}',  -- alte referințe
  consent      jsonb,                         -- { cine, pana_cand, ce_e_permis }; obligatoriu pentru kind='artist'
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),  -- [NOU]
  constraint artist_needs_consent check (kind = 'fictional' or consent is not null)  -- [NOU] regula 9.2
);

create table avatar_assets (
  id          uuid primary key default gen_random_uuid(),
  avatar_id   uuid not null references avatars(id) on delete cascade,
  kind        text not null check (kind in ('source_photo','sheet_general','sheet_face','sheet_expressions','sheet_hands','sheet_detail','outfit')),
  label       text,                           -- „tatuaj antebraț stâng”
  url         text not null,
  qc          jsonb,                          -- verificarea automată a pozei sursă (Dennis, 10:26)
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at  timestamptz not null default now()
);
create index on avatar_assets (avatar_id);

-- ───────────── Brief, trend, documentare, scenariu ─────────────
create table briefs (
  id          uuid primary key default gen_random_uuid(),
  subject     text not null,
  goal        text not null check (goal in ('song','tickets')),
  ticket_url  text,
  language    text not null default 'ro',
  "cast"      jsonb not null default '[]',    -- [{avatar_id, role, role_reference (intern), presence: all|occasional|once}]; „cast” e cuvânt rezervat: în SQL brut se scrie cu ghilimele
  theme       text,
  status      text not null default 'new',    -- valori libere până le fixează Dennis/Răzvan
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint cast_is_array check (jsonb_typeof("cast") = 'array')
);

create table trends (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  structure   jsonb,
  hook        text,
  sound_cue   text,
  source_url  text,
  created_at  timestamptz not null default now()
);

create table research_sheets (
  id           uuid primary key default gen_random_uuid(),
  theme        text not null,
  elements     jsonb not null default '[]',   -- [{element, use, avoid, source}]
  status       text not null default 'draft',
  approved_by  text,                          -- numele omului care a aprobat
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table scripts (
  id           uuid primary key default gen_random_uuid(),
  brief_id     uuid references briefs(id),
  trend_id     uuid references trends(id),
  research_id  uuid references research_sheets(id),
  storyboard   jsonb not null,                -- formatul din docs/02-plan.md
  status       text not null default 'draft',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on scripts (brief_id);

-- ───────────── Producție și montaj ─────────────
create table assets (
  id          uuid primary key default gen_random_uuid(),
  script_id   uuid not null references scripts(id),
  shot_index  int,                            -- null pentru muzică/piste pe tot clipul
  kind        text not null check (kind in ('image','video','voice','music','sfx')),
  url         text not null,
  meta        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index on assets (script_id, shot_index);

create table clips (
  id           uuid primary key default gen_random_uuid(),
  script_id    uuid not null references scripts(id),
  variant      text not null default 'A',
  video_url    text,
  timeline     jsonb,                         -- lista de piste; forma o fixez în docs/02-plan.md la M2
  status       text not null default 'draft' check (status in ('draft','approved','rejected')),
  ai_label     boolean not null default true,
  approved_by  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on clips (script_id);

create table edits (
  id              uuid primary key default gen_random_uuid(),
  clip_id         uuid not null references clips(id),
  prompt          text not null,
  status          text not null default 'queued',
  result_clip_id  uuid references clips(id),
  created_at      timestamptz not null default now()
);

-- ───────────── Publicare și cifre ─────────────
create table posts (
  id            uuid primary key default gen_random_uuid(),
  clip_id       uuid not null references clips(id),   -- fără cascade: postările nu se șterg
  platform      text not null check (platform in ('instagram','tiktok')),
  account       text,
  external_id   text,
  url           text,
  tracked_link  text,
  posted_at     timestamptz,
  status        text not null default 'pending' check (status in ('pending','published','failed')),  -- [NOU] Blotato e asincron
  error         text,                                                                               -- [NOU]
  created_at    timestamptz not null default now()
);
create index on posts (clip_id);

create table metrics (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references posts(id),
  views        bigint,
  likes        bigint,
  shares       bigint,
  sound_uses   bigint,
  clicks       bigint,
  captured_at  timestamptz not null default now()
);
create index on metrics (post_id, captured_at desc);

-- ───────────── Coada de joburi ─────────────
create table jobs (
  id            uuid primary key default gen_random_uuid(),
  type          text not null,                -- ex. 'noop', 'montage.render', 'publish.tiktok', 'metrics.collect'
  input         jsonb not null default '{}',
  output        jsonb,
  status        text not null default 'queued' check (status in ('queued','running','done','failed')),
  provider      text,                         -- 'elevenlabs', 'engine', 'anthropic', 'ffmpeg', 'blotato'…
  model         text,
  cost_usd      numeric(10,4),
  cost_credits  numeric(12,0),                -- [NOU] S3 cere costul și în credite ElevenLabs
  script_id     uuid references scripts(id),  -- [NOU] pentru costul pe clip
  clip_id       uuid references clips(id),    -- [NOU]
  avatar_id     uuid references avatars(id),  -- [NOU] planșele avatarului
  attempts      int not null default 0,       -- [NOU] coada
  max_attempts  int not null default 3,       -- [NOU]
  worker_id     text,                         -- [NOU] cine l-a luat
  run_after     timestamptz not null default now(),  -- [NOU] reîncercare amânată
  created_at    timestamptz not null default now(),  -- [NOU]
  started_at    timestamptz,
  finished_at   timestamptz,
  error         text
);
create index jobs_queue on jobs (type, run_after) where status = 'queued';
create index on jobs (script_id);

-- Ia atomic următorul job dintr-o listă de tipuri. Fiecare worker cere doar tipurile lui,
-- deci nu ia joburile lui pipeline/ sau engine/.
create or replace function claim_job(p_worker text, p_types text[])
returns setof jobs language plpgsql security definer set search_path = public as $$
begin
  return query
  update jobs j set status = 'running', worker_id = p_worker, started_at = now(), attempts = j.attempts + 1
  where j.id = (
    select id from jobs
    where status = 'queued' and type = any(p_types) and run_after <= now()
    order by created_at
    for update skip locked
    limit 1)
  returning j.*;
end $$;

-- Închide un job: done, sau failed (cu reîncercare peste p_retry_s secunde cât mai are încercări).
create or replace function finish_job(p_id uuid, p_output jsonb, p_error text default null,
                                      p_cost_usd numeric default null, p_retry_s int default 30)
returns void language plpgsql security definer set search_path = public as $$
begin
  update jobs set
    output      = coalesce(p_output, output),
    cost_usd    = coalesce(p_cost_usd, cost_usd),
    error       = p_error,
    finished_at = case when p_error is null or attempts >= max_attempts then now() end,
    status      = case when p_error is null then 'done'
                       when attempts >= max_attempts then 'failed'
                       else 'queued' end,
    run_after   = case when p_error is not null then now() + make_interval(secs => p_retry_s) else run_after end
  where id = p_id;
end $$;

-- Readuce în coadă joburile blocate în 'running' (worker oprit în mijlocul lucrului).
create or replace function requeue_stale_jobs(p_minutes int default 15)
returns int language sql security definer set search_path = public as $$
  with r as (
    update jobs set status = 'queued', worker_id = null
    where status = 'running' and started_at < now() - make_interval(mins => p_minutes)
    returning 1)
  select count(*)::int from r;
$$;

revoke execute on function claim_job(text, text[]), finish_job(uuid, jsonb, text, numeric, int), requeue_stale_jobs(int)
  from public, anon;

-- Costul măsurat pe script (ecranul Cifre).
create view script_costs with (security_invoker = true) as
  select script_id, sum(cost_usd) as cost_usd, sum(cost_credits) as cost_credits, count(*) as jobs
  from jobs where script_id is not null group by script_id;

-- ───────────── updated_at ─────────────
create trigger t_upd before update on avatars         for each row execute function set_updated_at();
create trigger t_upd before update on briefs          for each row execute function set_updated_at();
create trigger t_upd before update on research_sheets for each row execute function set_updated_at();
create trigger t_upd before update on scripts         for each row execute function set_updated_at();
create trigger t_upd before update on clips           for each row execute function set_updated_at();

-- ───────────── Acces: RLS pornit, deschis doar utilizatorilor autentificați (echipa) ─────────────
-- Înscrierile publice se opresc din dashboard (Auth → Sign-ups off); conturile le facem noi patru.
-- Workerul și pipeline-ul folosesc cheia service_role, care trece peste RLS.
do $$
declare t text;
begin
  foreach t in array array['avatars','avatar_assets','briefs','trends','research_sheets','scripts',
                           'jobs','assets','clips','edits','posts','metrics'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy team_all on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ───────────── Realtime: statusurile se văd live în web/ ─────────────
alter publication supabase_realtime add table jobs, clips, scripts, avatar_assets, posts;

-- ───────────── Storage: bucket-ul media ─────────────
-- Citire publică: Instagram și Blotato trag video-ul după URL. Scriere doar echipa.
insert into storage.buckets (id, name, public) values ('media', 'media', true)
on conflict (id) do nothing;
create policy media_team_write on storage.objects for all to authenticated
  using (bucket_id = 'media') with check (bucket_id = 'media');
