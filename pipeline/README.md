# pipeline/: creierul și producția (Dennis)

Un singur fișier, `app.py`, pe Modal (`content-farm-pipeline`). La fiecare minut (sau prin `kick`) mută fiecare brief și script cu un pas:

| Status | Ce se întâmplă | Următorul status |
| --- | --- | --- |
| brief `new` | Claude (Opus 5.5) scrie storyboard-ul după `docs/12-regie.md` și `docs/11-realism.md`; routerul pune pe fiecare cadru `route` (model, rezoluție, cost estimat) | brief `scripted`, script `draft` (sau `approved` cu `AUTO_APPROVE=1`) |
| script `approved` | fișa de personaj automată: câte un portret de referință pe fiecare personaj din `storyboard.characters` (Z-Image) | `characters` |
| `characters` | cadrele-cheie: `keyframe` pe Qwen-Image-Edit cu portretele (și planșele avatarelor) ca referințe; fără personaj, `image.t2i`; dacă Qwen pică, cadrul se reface singur pe Z-Image | `keyframes` |
| `keyframes` | toate gata → câte un job `video.generate` pe cadru | `videos` |
| `videos` | ElevenLabs `flows/video` cu cadrul-cheie ca start frame, replicile în română, sunet nativ; video-ul în `media/scripts/<id>/shot-<n>/video.mp4` și în `assets` | toate gata → `montage.render` pentru lab, script `montage` |

Un cadru-cheie sau un video eșuat pune scriptul pe `failed`; brief-ul eșuat pe `failed`.

## Secrete și pornire (o dată, de pe MacBook)

```bash
cd ~/Downloads/content-farm-pipeline
read -s "A?Cheia Anthropic: "; echo; read -s "E?Cheia ElevenLabs: "; echo
python3 -m modal secret create content-farm-supabase --force SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ANTHROPIC_API_KEY="$A" ELEVENLABS_API_KEY="$E" AUTO_APPROVE=1 QUALITY=draft
unset A E
python3 -m modal deploy app.py
```

`QUALITY=draft`: toate cadrele pe Veo 3.1 Fast 720p (ieftin, pentru poarta de 14:00). `QUALITY=final`: routerul complet (Seedance 2.5 pentru dialog, Seedance 2 Fast pentru cadre simple (Kling nu e în API-ul ElevenLabs), cu Veo ca rezervă).

## Test

```sql
insert into briefs (subject, goal, ticket_url, language, theme, "cast")
values ('Evadare din închisoare care se termină la Beach, Please!', 'tickets', 'https://beachplease.ro', 'ro', 'evadare', '[]');
```

Apoi `python3 -m modal run app.py::step_once` sau așteaptă un minut. Jurnalul: Modal → content-farm-pipeline → Logs.

## Ce nu e testat încă

- Apelurile reale la ElevenLabs `flows/video` (scrise după documentația API). Modelele ByteDance cer aprobarea ElevenLabs pe cont; Kling nu apare în lista API-ului. Lanțul routerului trece singur la Veo dacă un model e refuzat (refuzul nu se plătește).
- Seedance cu `audios` (vocea de referință) nu se poate combina cu start frame; consistența vocii rămâne de rezolvat separat.
- Costul video e calculat din tarif (`jobs.output.cost_source = "tarif"`): API-ul nu întoarce costul pe generare.
