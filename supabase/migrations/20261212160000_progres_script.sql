-- Migrarea 5 (M1b, cerută de Dennis): vederea script_progress, testul urmărit cadru cu cadru.
-- Pe fiecare cadru din scripts.storyboard: tăietura, cadrul-cheie (ultimul job de imagine al cadrului, cu linkul public),
-- video-ul (ultimul job video.generate: stare, model, cost, link) și costul total al scriptului (script_costs).
-- Citită de Dennis în SQL Editor și de web/ (Răzvan) în Storyboard și Clipuri. Nu schimbă nicio tabelă existentă.

-- Setările proiectului într-un singur loc: aici stă adresa publică a bucket-ului media (vederile o folosesc pentru linkuri).
create table if not exists settings (
  key   text primary key,
  value text not null
);
alter table settings enable row level security;
create policy team_read on settings for select to authenticated using (true);
insert into settings(key, value)
  values ('media_public_base', 'https://docfztvbvctrnqzhnsqt.supabase.co/storage/v1/object/public/media/')
  on conflict (key) do nothing;

-- Linkul public al unui fișier din media: URL-urile complete trec neschimbate, căile primesc adresa bucket-ului.
create or replace function media_url(p text) returns text
language sql stable security invoker set search_path = public as $$
  select case
    when p is null or p = '' then null
    when p ~ '^https?://' then p
    else (select value from settings where key = 'media_public_base') || regexp_replace(p, '^/*(media/)?', '')
  end
$$;

create or replace view script_progress with (security_invoker = true) as
select
  s.id                                         as script_id,
  s.status                                     as script_status,
  (sh->>'index')::int                          as shot_index,
  sh->'cut_in'->>'type'                        as cut_in,           -- tăietura spre cadru (docs/12-regie.md §5)
  (sh->>'duration_s')::numeric                 as duration_s,
  sh->'route'->>'model'                        as route_model,      -- modelul ales de routerul lui pipeline/
  k.status                                     as keyframe_status,
  media_url(coalesce(k.output->>'url', k.output->>'path')) as keyframe_url,
  ke.status                                    as keyframe_end_status,
  media_url(coalesce(ke.output->>'url', ke.output->>'path')) as keyframe_end_url,
  v.status                                     as video_status,
  media_url(coalesce(v.output->>'url', v.output->>'path')) as video_url,
  coalesce(v.model, v.output->>'model')        as video_model,
  v.cost_usd                                   as video_cost_usd,
  v.attempts                                   as video_attempts,
  coalesce(k.error, ke.error, v.error)         as error,
  sc.cost_usd                                  as script_cost_usd,  -- tot scriptul: scenariu, imagini, video
  sc.jobs                                      as script_jobs
from scripts s
cross join lateral jsonb_array_elements(coalesce(s.storyboard->'shots', '[]'::jsonb)) sh
-- cadrul-cheie de start: ultimul job de imagine al cadrului (rolul lipsă = start)
left join lateral (
  select j.status, j.output, j.error from jobs j
  where j.script_id = s.id and j.type in ('keyframe', 'image.t2i', 'image.edit')
    and (j.input->>'shot_index')::int = (sh->>'index')::int and coalesce(j.input->>'role', 'start') = 'start'
  order by j.created_at desc, (j.status = 'done') desc limit 1
) k on true
-- cadrul-cheie de final (doar când storyboard-ul îl cere)
left join lateral (
  select j.status, j.output, j.error from jobs j
  where j.script_id = s.id and j.type in ('keyframe', 'image.t2i', 'image.edit')
    and (j.input->>'shot_index')::int = (sh->>'index')::int and j.input->>'role' = 'end'
  order by j.created_at desc, (j.status = 'done') desc limit 1
) ke on true
-- video-ul cadrului: ultimul job video.generate
left join lateral (
  select j.status, j.output, j.error, j.model, j.cost_usd, j.attempts from jobs j
  where j.script_id = s.id and j.type = 'video.generate' and (j.input->>'shot_index')::int = (sh->>'index')::int
  order by j.created_at desc, (j.status = 'done') desc limit 1
) v on true
left join script_costs sc on sc.script_id = s.id;

grant select on script_progress to authenticated;
revoke all on script_progress from anon;
