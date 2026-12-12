-- Migrarea 3: linkul urmărit spre bilet (M3, Cristian; decizia din docs/DECISIONS.md, 13:05).
-- links: un cod scurt per postare/clip, cu destinația (ticket_url + UTM).
-- clicks: un rând per clic, fără date personale (fără IP, fără user-agent complet).
-- Scrise de funcția Edge „go” (supabase/functions/go) și de publish/; citite de web/ și de metrics.

create table links (
  code        text primary key check (code ~ '^[a-z0-9]{6,16}$'),   -- apare în URL: /functions/v1/go/<code>
  target_url  text not null check (target_url ~ '^https?://'),
  clip_id     uuid references clips(id),
  post_id     uuid references posts(id),
  created_at  timestamptz not null default now()
);
create index on links (post_id);

create table clicks (
  id          bigint generated always as identity primary key,
  link_code   text not null references links(code),
  clicked_at  timestamptz not null default now(),
  source      text                                               -- doar platforma dedusă din referer (tiktok / instagram / alta)
);
create index on clicks (link_code, clicked_at);

-- Clicurile pe postare, pentru metrics.clicks și ecranul Cifre
create view post_clicks with (security_invoker = true) as
  select l.post_id, count(c.id) as clicks, max(c.clicked_at) as last_click
  from links l left join clicks c on c.link_code = l.code
  where l.post_id is not null group by l.post_id;

alter table links  enable row level security;
alter table clicks enable row level security;
create policy team_all on links  for all to authenticated using (true) with check (true);
create policy team_read on clicks for select to authenticated using (true);   -- scrie doar funcția go (service_role)
