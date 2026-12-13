-- Verificările migrării 1 pe coadă și pe constrângeri. Orice abatere aruncă excepție,
-- iar psql (ON_ERROR_STOP) iese cu cod nenul; rulat de tests/db.test.ts.
do $$
declare j jobs; n int;
begin
  -- 1. un job noop pus din SQL e luat de worker și ajunge done, cu costul scris
  insert into jobs(type, input) values ('noop', '{"x":1}');
  select * into j from claim_job('w1', array['noop']);
  if j.status <> 'running' or j.worker_id <> 'w1' or j.attempts <> 1 then raise exception 'claim greșit: %', j; end if;
  perform finish_job(j.id, '{"ok":true}', null, 0.0123);
  select * into j from jobs where id = j.id;
  if j.status <> 'done' or j.cost_usd <> 0.0123 or j.finished_at is null then raise exception 'finish greșit: %', j; end if;

  -- 2. workerul nu ia tipuri pe care nu le-a cerut (joburile lui Dennis rămân ale lui)
  insert into jobs(type, provider) values ('image.generate', 'engine');
  select count(*) into n from claim_job('w1', array['noop']);
  if n <> 0 then raise exception 'a luat un job străin'; end if;

  -- 3. eroare: reîncercare cât mai are încercări, apoi failed
  insert into jobs(type, max_attempts) values ('noop', 2) returning * into j;
  perform claim_job('w1', array['noop']);
  perform finish_job(j.id, null, 'e1', null, 0);
  select * into j from jobs where id = j.id;
  if j.status <> 'queued' or j.finished_at is not null then raise exception 'nu s-a reîncercat: %', j; end if;
  perform claim_job('w1', array['noop']);
  perform finish_job(j.id, null, 'e2', null, 0);
  select * into j from jobs where id = j.id;
  if j.status <> 'failed' or j.error <> 'e2' or j.attempts <> 2 then raise exception 'nu e failed: %', j; end if;

  -- 4. un job rămas în running prea mult se readuce în coadă
  insert into jobs(type, status, started_at) values ('noop', 'running', now() - interval '1 hour');
  if requeue_stale_jobs(15) <> 1 then raise exception 'requeue_stale_jobs n-a readus jobul'; end if;
  update jobs set status = 'done' where status = 'queued' and type = 'noop';

  -- 5. amânarea: un job cu run_after în viitor nu se ia încă
  insert into jobs(type, run_after) values ('noop', now() + interval '1 hour');
  select count(*) into n from claim_job('w1', array['noop']);
  if n <> 0 then raise exception 'a luat un job amânat'; end if;

  -- 6. regula 9.2: avatar de artist fără acord e refuzat
  begin
    insert into avatars(name, kind) values ('a', 'artist');
    raise exception 'avatar artist fără acord acceptat';
  exception when check_violation then null;
  end;

  -- 6b. migrarea 2: voice_sample acceptat, un kind necunoscut refuzat
  insert into avatars(name, kind) values ('v', 'fictional') returning id into j.avatar_id;
  insert into avatar_assets(avatar_id, kind, url) values (j.avatar_id, 'voice_sample', 'avatars/v/voice.wav');
  begin
    insert into avatar_assets(avatar_id, kind, url) values (j.avatar_id, 'nimic', 'x');
    raise exception 'kind necunoscut acceptat';
  exception when check_violation then null;
  end;

  -- 7. cast trebuie să fie listă
  begin
    insert into briefs(subject, goal, "cast") values ('s', 'song', '{}');
    raise exception 'cast non-listă acceptat';
  exception when check_violation then null;
  end;

  -- 8. anon nu poate apela funcțiile cozii
  if has_function_privilege('anon', 'claim_job(text, text[])', 'execute') then raise exception 'anon poate apela claim_job'; end if;

  -- 9. RLS pornit pe toate cele 18 tabele (12 din migrarea 1, links și clicks din migrarea 3, settings din migrarea 5,
  --    edit_patterns și edit_profiles din migrarea stilurilor de editare, props din migrarea recuzitei, 13 dec)
  select count(*) into n from pg_tables where schemaname = 'public' and rowsecurity;
  if n <> 18 then raise exception 'RLS pornit doar pe % tabele', n; end if;

  -- 10. migrarea 3: codul de link validat, clicurile numărate pe postare
  insert into scripts(storyboard) values ('{}') returning id into j.script_id;
  insert into clips(script_id) values (j.script_id) returning id into j.clip_id;
  insert into posts(clip_id, platform) values (j.clip_id, 'tiktok') returning id into j.id;
  insert into links(code, target_url, clip_id, post_id) values ('abc123', 'https://bilete.example/x', j.clip_id, j.id);
  insert into clicks(link_code, source) values ('abc123', 'tiktok'), ('abc123', 'alta');
  select clicks into n from post_clicks where post_id = j.id;
  if n <> 2 then raise exception 'post_clicks = %, nu 2', n; end if;
  begin
    insert into links(code, target_url) values ('A B', 'https://x');
    raise exception 'cod invalid acceptat';
  exception when check_violation then null;
  end;
  begin
    insert into links(code, target_url) values ('zzz999', 'javascript:alert(1)');
    raise exception 'destinație non-http acceptată';
  exception when check_violation then null;
  end;

  -- 14. migrarea 7: implicit (testare) aprobarea publică doar pe TikTok
  declare c2 uuid;
  begin
    insert into clips(script_id, variant) values (j.script_id, 'Z') returning id into c2;
    update clips set status = 'approved' where id = c2;
    select count(*) into n from jobs where type = 'publish.post' and clip_id = c2;
    if n <> 1 or not exists (select 1 from jobs where clip_id = c2 and input->>'platform' = 'tiktok')
      then raise exception 'testare: % joburi, trebuia doar tiktok', n; end if;
  end;

  -- 11. migrarea 4 (cu platformele finale din migrarea 7): aprobarea pune câte un publish.post pe platformă, o singură dată
  update settings set value = 'instagram, tiktok' where key = 'auto_publish_platforms';
  update clips set status = 'approved' where id = j.clip_id;
  select count(*) into n from jobs where type = 'publish.post' and clip_id = j.clip_id;
  if n <> 1 then raise exception 'aprobare: % joburi (tiktok are deja postare pending din pasul 10, trebuia doar instagram)', n; end if;
  update clips set status = 'draft' where id = j.clip_id;
  update clips set status = 'approved' where id = j.clip_id;
  select count(*) into n from jobs where type = 'publish.post' and clip_id = j.clip_id;
  if n <> 1 then raise exception 'reaprobarea a dublat jobul: %', n; end if;
  begin
    insert into posts(clip_id, platform, status) values (j.clip_id, 'tiktok', 'published');
    raise exception 'a doua postare activă tiktok acceptată';
  exception when unique_violation then null;
  end;

  -- 12. migrarea 5: script_progress, un rând pe cadru, cu cadrul-cheie, video-ul și costul total
  declare sid uuid; r record;
  begin
    insert into scripts(status, storyboard) values ('videos', '{"shots":[{"index":1,"duration_s":4,"cut_in":{"type":"hard"}},{"index":2,"duration_s":3,"cut_in":{"type":"j_cut"},"route":{"model":"seedance"}}]}')
      returning id into sid;
    -- încercarea eșuată e mai veche: vederea arată ultima
    insert into jobs(type, status, script_id, input, output, cost_usd, created_at) values
      ('image.t2i', 'done', sid, '{"shot_index":1,"role":"start"}', '{"path":"scripts/x/shot-1/start.jpg"}', 0.003, now()),
      ('image.t2i', 'done', sid, '{"shot_index":2}', '{"url":"https://cdn.example/2.jpg"}', 0.003, now()),
      ('video.generate', 'failed', sid, '{"shot_index":2}', null, 0, now() - interval '5 minutes'),
      ('video.generate', 'done', sid, '{"shot_index":2}', '{"path":"media/scripts/x/shot-2/video.mp4","model":"seedance-2-fast"}', 0.4, now());
    select count(*) into n from script_progress where script_id = sid;
    if n <> 2 then raise exception 'script_progress: % rânduri, nu 2', n; end if;
    select * into r from script_progress where script_id = sid and shot_index = 1;
    if r.keyframe_url <> 'https://docfztvbvctrnqzhnsqt.supabase.co/storage/v1/object/public/media/scripts/x/shot-1/start.jpg' or r.video_status is not null
      then raise exception 'cadrul 1 greșit: % %', r.keyframe_url, r.video_status; end if;
    select * into r from script_progress where script_id = sid and shot_index = 2;
    if r.keyframe_url <> 'https://cdn.example/2.jpg' or r.video_status <> 'done' or r.video_model <> 'seedance-2-fast'
      or r.video_url not like '%/public/media/scripts/x/shot-2/video.mp4' or r.cut_in <> 'j_cut' or r.script_cost_usd <> 0.406
      then raise exception 'cadrul 2 greșit: %', row_to_json(r); end if;
  end;

  -- 13. migrarea 6: o editare nouă pune jobul edit.apply; statusurile permise
  declare eid uuid;
  begin
    insert into edits(clip_id, prompt) values (j.clip_id, 'fără muzică') returning id into eid;
    select count(*) into n from jobs where type = 'edit.apply' and input->>'edit_id' = eid::text and clip_id = j.clip_id;
    if n <> 1 then raise exception 'edit.apply: % joburi', n; end if;
    update edits set status = 'needs_generation' where id = eid;
    begin
      update edits set status = 'gata' where id = eid;
      raise exception 'status necunoscut acceptat';
    exception when check_violation then null;
    end;
  end;
end $$;
select 'ASSERTIONS_OK';
