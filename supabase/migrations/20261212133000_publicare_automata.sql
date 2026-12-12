-- Migrarea 4: publicarea pornește din aprobare și cifrele se cer din oră în oră (M3, Cristian; decizia din 13:30).
-- Citesc/scriu: web/ (Răzvan) pune clips.status = 'approved'; workerul de pe lab ia publish.post și metrics.collect.

-- O singură postare activă (pending sau published) pe clip și platformă: reîncercările nu dublează
create unique index posts_one_active on posts (clip_id, platform) where status in ('pending', 'published');

-- Clip aprobat → câte un job publish.post pe platformă, dacă nu există deja postare activă sau job în coadă
create or replace function enqueue_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    insert into jobs (type, input, script_id, clip_id, provider)
    select 'publish.post', jsonb_build_object('clip_id', new.id, 'platform', p), new.script_id, new.id, 'blotato'
    from unnest(array['instagram', 'tiktok']) as p                     -- aceleași platforme ca posts.platform
    where not exists (select 1 from posts where clip_id = new.id and platform = p and status in ('pending', 'published'))
      and not exists (select 1 from jobs where type = 'publish.post' and clip_id = new.id
                        and input->>'platform' = p and status in ('queued', 'running'));
  end if;
  return new;
end $$;
create trigger t_publish after update of status on clips for each row execute function enqueue_publish();

-- Cifrele: un job metrics.collect la minutul 7 al fiecărei ore, doar dacă nu e deja unul în coadă.
-- pg_cron există pe Supabase; pe un Postgres de test fără el, pasul e sărit.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('metrics-collect-hourly', '7 * * * *', $job$
      insert into public.jobs (type, provider)
      select 'metrics.collect', 'blotato'
      where not exists (select 1 from public.jobs where type = 'metrics.collect' and status in ('queued', 'running'))
    $job$);
  else
    raise notice 'pg_cron lipsește: metrics.collect nu se programează aici';
  end if;
end $do$;
