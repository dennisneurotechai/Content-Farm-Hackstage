-- Materialele de referință ale unui brief (decizia din 13 dec în docs/DECISIONS.md): imagini sau fișiere urcate de om
-- (ex. biletul Beach, Please!), de folosit în clip. Scrie: web (formularul Brief nou). Citește: workerul (brief.direct).

-- Lista referințelor: [{path: calea în bucketul media, name: numele fișierului, note: ce e de folosit, type: tipul MIME}]
alter table briefs add column if not exists refs jsonb not null default '[]'::jsonb;
