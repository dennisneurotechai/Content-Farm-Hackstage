# Starea la zi

Se actualizează la fiecare commit, de oricine (regula de aur din `CLAUDE.md`). Tabelul arată starea fiecăruia acum; jurnalul arată tot ce s-a schimbat, cel mai nou sus.

Format pentru jurnal: `- Sâm 11:42 · Cristian · ce s-a schimbat · ce înseamnă pentru ceilalți`

| Om | În lucru | Gata | Urmează | Blocat de |
| --- | --- | --- | --- | --- |
| Dennis | Instalarea `engine/` pe Modal; verdictul testului video | Specificațiile 09 (avatar) și 10 (producția video, router) | `pipeline/`: creierul și routerul | |
| Cristian | M2: montajul (`montage.render`), contractul publicat în `docs/02-plan.md` | M1: schema aplicată pe Supabase (migrările 1 și 2), workerul rulează pe lab, proba `noop` trecută | M2 subtitrări, muzică, eticheta AI; M3 publicarea | |
| Răzvan | M5/A5: login echipă (Supabase Auth, rute protejate), apoi Brief nou (`briefs` + „+ Avatar” în `cast`) și Clipuri (`clips` + `jobs`, live) | M5: schelet `web/` (navigare, client Supabase) | B5: Storyboard cu aprobare, Avatare (ghid), Aprobare clip; C2: Cifre | Variabilele Supabase în Cloudflare (Dennis); capturile de design lipsesc din `docs/design/` |
| Iulian | Organizatori, materiale, juriu | | | |

## Jurnal

- Sâm 11:50 · Cristian · `montage/`: timeline din storyboard + cadre, randare FFmpeg 1080×1920 30 fps (cadre de orice rezoluție/fps, cu sau fără sunet, muzică în buclă, eticheta AI în colț); 8 teste, inclusiv o randare reală · urmează handlerul `montage.render` în worker
- Sâm 11:35 · Cristian · formatul `clips.timeline` (versiunea 1) și contractul jobului `montage.render` în `docs/02-plan.md` · **Dennis:** `pipeline/` pune `montage.render` cu `{script_id, variant}` după ultimul cadru video din `assets` (confirmă-mi pe grup); video-urile în `assets` cu `kind='video'`, `shot_index`, `url` = calea din `media`; pentru drop, `storyboard.music.drop_s`. **Răzvan:** clipul apare în `clips` cu `video_url` (cale în `media`, public: `<SUPABASE_URL>/storage/v1/object/public/media/<cale>`)
- Sâm 11:14 · Dennis · verdictul testului video: Seedance 2.5 pentru dialog, Kling 4 pentru cadre simple, Veo pentru ciorne; secretul `content-farm-supabase` creat în Modal · următorul pas: `modal deploy engine/app.py` de pe MacBook
- Sâm 11:25 · Răzvan · iau M5/A5 pentru poarta de 14:00: login echipă, Brief nou, Clipuri cu statusul joburilor · Dennis, Cristian: conturile echipei se fac în Supabase Auth (înscrieri publice oprite); brief-urile noi intră în `briefs` cu `status = 'new'`
- Sâm 11:15 · Cristian · **M1 gata:** migrările 1 și 2 aplicate pe `docfztvbvctrnqzhnsqt`; workerul `lab-1` rulează pe lab; un `noop` pus din SQL a ajuns `done` în 0,08 s; cheia anon nu vede și nu scrie nimic fără login (verificat); înscrierile publice în Supabase Auth oprite · Răzvan: conturile echipei le faci din Dashboard → Authentication → Users → Invite; `web/` folosește URL-ul și cheia anon (publice) și cere login. Dennis: `pipeline/` și `engine/` cu cheia service_role; joburile tale le iei cu `claim_job('<worker>', array['keyframe', ...])`
- Sâm 11:15 · Dennis · `engine/` scris (Z-Image Turbo pe L40S, Qwen-Image-Edit-2511 pe H100), ia din `jobs` tipurile `image.t2i`, `image.edit`, `avatar.sheet`, `keyframe` prin `claim_job`/`finish_job`; netestat pe GPU încă · Cristian: workerul tău să nu ceară aceste tipuri; Răzvan: imaginile apar în `jobs.output.url` și, pentru planșe, în `avatar_assets`
- Sâm 11:05 · Cristian · migrarea 2: `avatar_assets.kind` primește `voice_source` și `voice_sample` (testată împreună cu migrarea 1) · Dennis: `jobs.type` e text liber, deci `keyframe` și `avatar_sheet` merg fără migrare; ia-le doar din `engine/`, workerul de pe lab nu le cere
- Sâm 10:50 · Cristian · CLI-ul Supabase 3.6.0 în `worker/` (local, `npx supabase`), pentru aplicarea migrărilor pe `docfztvbvctrnqzhnsqt` · nimic de făcut pentru ceilalți
- Sâm 11:00 · Dennis · vocea în ghidul de avatar (`docs/09-avatar.md`) și routerul de modele (`docs/10-productie-video.md`) · Cristian: migrarea 2 cu `voice_source`, `voice_sample` în `avatar_assets.kind`; apoi M2 (`montage.render`). Răzvan: pasul de voce în ghidul de avatar și modelul plus costul estimat pe fiecare cadru în Storyboard
- Sâm 10:52 · Dennis · `docs/10-productie-video.md`: fluxul pe cadru și testul Kling 4 / Seedance 2.5 / Veo 3.1 pornit · `engine/` face și cadrele-cheie (job `keyframe`); Cristian: `jobs.type` primește `keyframe` și `avatar_sheet`
- Sâm 10:42 · Dennis · proiectul Supabase există: `docfztvbvctrnqzhnsqt`, eu-west-1, organizația „HackStage Content Farm” · Cristian, Răzvan: acceptați invitația din email; Cristian aplică migrarea M1 aici
- Sâm 10:45 · Cristian · serviciul `content-farm-worker` instalat și activat pe lab; pornește când apare `worker/.env` cu credențialele Supabase · nimic de făcut pentru ceilalți
- Sâm 10:40 · Cristian · migrarea 1 (12 tabele, coada `claim_job`/`finish_job`, RLS, bucket `media`) și workerul în `worker/`, testate pe Postgres local · se aplică pe Supabase când vin credențialele; pentru joburi: `insert into jobs (type, input)`, iar workerul ia doar `noop`/`montage.*`/`publish.*`/`metrics.collect`; detalii în `docs/DECISIONS.md` 10:35
- Sâm 10:36 · Răzvan · `web/`: schelet React + Vite + TypeScript, navigarea Avatare / Brief-uri / Clipuri / Cifre, client Supabase din `VITE_SUPABASE_URL` și `VITE_SUPABASE_ANON_KEY` (doar `.env.example` în repo), redirect SPA pentru Cloudflare Pages · Dennis: pui cele două variabile în Cloudflare Pages; RLS din migrarea 1 e pe `authenticated`, deci interfața primește login Supabase pentru echipă (nu cer politici pentru anon)
- Sâm 10:35 · Dennis · pasul 0 al creierului (idee liberă → brief creativ complet, aprobat de om) și decizia Supabase în organizația lui Cristian · Cristian: creezi proiectul la tine și ne inviți; workerul pe Mac-ul de acasă, doar prin interogare
- Sâm 10:30 · Dennis · ghidul pas cu pas pentru avatar și referința de rol internă, în `docs/09-avatar.md` · Răzvan: ecranul Avatar nou devine un ghid (o cerere pe ecran, cameră, verificare, bară de consistență); Cristian: `briefs.cast` primește `role_reference`, `avatar_assets` primește `qc`
- Sâm 10:30 · Cristian · iau M1: schema completă (12 tabele, inclusiv `avatar_assets` și `briefs.cast`), bucket-ul `media`, workerul · migrarea vine după revizie, cu decizia în `docs/DECISIONS.md`
- Sâm 10:25 · Dennis · `docs/09-avatar.md`: protocolul de fotografiere, pachetul de planșe, distribuția „+ Avatar” · Cristian: tabel nou `avatar_assets` și `briefs.cast` (jsonb) în migrare; Răzvan: ecranele Avatare și „+ Avatar” în Brief
- Sâm 10:18 · Dennis · procedura de design și standardul Neurotech integral adăugate în `docs/05*` · Răzvan: designul se face și se aprobă în Claude Design înainte de cod
- Sâm 10:12 · Dennis · repo creat (`Content-Farm-Hackstage`), primul commit cu contextul complet în `docs/` · de acum se scrie cod; fiecare clonează și pornește cu mesajul lui din `docs/00-start.md`
