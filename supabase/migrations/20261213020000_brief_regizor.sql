-- Migrarea brief + regizor (13 dec, decizia din docs/DECISIONS.md):
-- scopul „Altul” (goal = 'other' + goal_note), linkul JSON-ului regizorului (direction_url) și jobul brief.direct pus la fiecare brief nou.

-- Scopul: pe lângă lansare de piesă și vânzare de bilete, „altul”, descris de om în goal_note
alter table briefs drop constraint if exists briefs_goal_check;
alter table briefs add constraint briefs_goal_check check (goal in ('song', 'tickets', 'other'));
alter table briefs add column if not exists goal_note text;          -- scopul scris de om; obligatoriu la goal = 'other'
alter table briefs drop constraint if exists briefs_goal_note_check;
alter table briefs add constraint briefs_goal_note_check check (goal <> 'other' or coalesce(btrim(goal_note), '') <> '');

-- JSON-ul regizorului: calea din bucket-ul media (briefs/<id>/regie.json), scrisă de worker când e gata; null = se scrie
alter table briefs add column if not exists direction_url text;

-- Brief nou → jobul brief.direct pentru workerul de pe lab (Claude în rol de regizor și scenarist)
create or replace function enqueue_brief_direct() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into jobs(type, input, provider)
  values ('brief.direct', jsonb_build_object('brief_id', new.id), 'lab');
  return new;
end $$;
revoke execute on function enqueue_brief_direct() from public, anon;

drop trigger if exists t_brief_direct on briefs;
create trigger t_brief_direct after insert on briefs for each row execute function enqueue_brief_direct();
