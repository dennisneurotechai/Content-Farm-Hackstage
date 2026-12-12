-- Migrarea 7: pe ce platforme publică singură aprobarea unui clip, într-un singur loc (settings.auto_publish_platforms).
-- Decizia lui Cristian, 12 dec 13:36: cât testăm, doar TikTok (privat, BLOTATO_TIKTOK_PRIVACY=SELF_ONLY pe lab);
-- la final, Instagram și TikTok: update settings set value = 'instagram,tiktok' where key = 'auto_publish_platforms';
-- Instagram nu are postare privată, deci orice postare acolo e publică.

insert into settings(key, value) values ('auto_publish_platforms', 'tiktok') on conflict (key) do nothing;

-- Același trigger ca în migrarea 4, cu platformele citite din settings (lipsă sau gol = niciuna)
create or replace function enqueue_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    insert into jobs (type, input, script_id, clip_id, provider)
    select 'publish.post', jsonb_build_object('clip_id', new.id, 'platform', p), new.script_id, new.id, 'blotato'
    from unnest(string_to_array(coalesce((select value from settings where key = 'auto_publish_platforms'), ''), ',')) as raw(p0)
    cross join lateral (select btrim(raw.p0) as p) x
    where p in ('instagram', 'tiktok')                                  -- aceleași platforme ca posts.platform
      and not exists (select 1 from posts where clip_id = new.id and platform = p and status in ('pending', 'published'))
      and not exists (select 1 from jobs where type = 'publish.post' and clip_id = new.id
                        and input->>'platform' = p and status in ('queued', 'running'));
  end if;
  return new;
end $$;
