-- Migrarea 6 (D1b): editările prin text care nu cer generare nouă.
-- Un rând nou în edits (scris de web/ la „modifică prin text”) pune singur jobul edit.apply pentru workerul de pe lab.
-- Workerul transformă textul în overrides, randează o variantă nouă și completează rândul; ce cere generare nouă
-- rămâne cu status 'needs_generation', pentru pipeline/ (Dennis).

alter table edits
  add column if not exists overrides  jsonb,                 -- ce s-a aplicat (formatul overrides din docs/02-plan.md)
  add column if not exists note       text,                  -- ce a înțeles sistemul, pe scurt, pentru om
  add column if not exists error      text,                  -- de ce n-a mers
  add column if not exists updated_at timestamptz not null default now();
alter table edits drop constraint if exists edits_status_check;
alter table edits add constraint edits_status_check
  check (status in ('queued', 'running', 'done', 'needs_generation', 'failed'));
create trigger t_upd before update on edits for each row execute function set_updated_at();

-- Rândul nou pune jobul; clip_id pe job, ca web/ să vadă progresul în jobs
create or replace function enqueue_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into jobs(type, input, provider, clip_id)
  values ('edit.apply', jsonb_build_object('edit_id', new.id), 'lab', new.clip_id);
  return new;
end $$;
revoke execute on function enqueue_edit() from public, anon;

create trigger t_edit after insert on edits for each row when (new.status = 'queued') execute function enqueue_edit();

-- Realtime pe edits: web/ vede când e gata varianta
alter publication supabase_realtime add table edits;
