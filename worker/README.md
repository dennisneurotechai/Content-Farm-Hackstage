# worker/: coada de joburi (Cristian, M1)

Rulează pe **lab**. Ia din `jobs` doar tipurile din `src/handlers/index.ts`, le rulează, scrie statusul, output-ul și costul prin funcțiile SQL din `supabase/migrations/20261212100000_schema_initiala.sql`.

| Fișier | Rol |
| --- | --- |
| `src/index.ts` | bucla: rulează joburi, doarme când coada e goală, readuce joburile abandonate |
| `src/runner.ts` | un pas: ia un job, îl rulează, îl închide |
| `src/queue.ts` | `claim_job`, `finish_job`, `requeue_stale_jobs` prin supabase-js |
| `src/handlers/` | un handler pe tip de job: `noop`, `montage.render` (M2); M3 adaugă publicarea și cifrele |
| `src/montage-store.ts` | ce citește și scrie montajul în Supabase (scripts, assets, clips, bucket-ul media) |
| `deploy/` | serviciul systemd |

## Cum pui un job (din SQL sau din orice parte)

```sql
insert into jobs (type, input) values ('noop', '{"proba": 1}');
-- în ~2 s: status = 'done', worker_id = 'lab-1'
```

Tipuri rulate aici: `noop`, `montage.render` (contractul în `docs/02-plan.md`); urmează `montage.export_xml`, `publish.instagram`, `publish.tiktok`, `metrics.collect`. Celelalte tipuri (generare imagine, video, voce) le iau `pipeline/` și `engine/`.

## Setup

```bash
cd worker && npm ci
cp .env.example .env   # completezi SUPABASE_URL și SUPABASE_SERVICE_ROLE_KEY
npm test               # include testul migrării pe Postgres în Docker și o randare reală
(cd ../montage && npm ci && npm test)
./deploy/install.sh    # serviciul content-farm-worker
npm run smoke:montage  # proba pe Supabase real: script [TEST] → montage.render → MP4 public; șterge tot după
```
