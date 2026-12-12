# Planul: arhitectura, contractele de date, orele, demo-ul

Planul vizual complet, cu diagramele, e în documentul Claude „HackStage: planul de construcție Content Farm”. Fișierul acesta e versiunea pentru repo, pe care o citește Claude-ul fiecăruia.

## Ce livrăm duminică

Un prototip care face drumul complet, live, în fața juriului:

1. **Avatar:** din câteva poze (sau dintr-o descriere, pentru personaje fictive), sistemul face planșa personajului, fișa lui și vocea; omul aprobă.
2. **Brief:** artistul sau evenimentul, scopul (lansare de piesă, vânzare de bilete), linkul de bilet, limba, distribuția. Omul scrie ideea liber; sistemul o transformă într-un brief creativ complet, pe care omul doar îl aprobă.
3. **Trend:** sistemul alege 3 formate care merg acum, potrivite cu scopul.
4. **Documentare:** pentru o temă (ex. „evadare din închisoare”), sistemul face fișa de referințe: ce recunoaște publicul, ce transformăm, ce nu atingem. Omul aprobă fișa.
5. **Scenariu:** storyboard pe cadre: imagine, mișcare, replici, text pe ecran, momentul sunetului.
6. **Imagini:** primul cadru al fiecărei scene, cu același personaj, din planșa avatarului, generat pe motorul nostru (`engine/`, vezi `docs/07-motor-imagini.md`).
7. **Video și voce:** modelul video generează imaginea, buzele, vocea și efectele; ElevenLabs Voice Changer schimbă vocea în cea din fișa avatarului, păstrând ritmul (buzele rămân sincronizate).
8. **Montaj și variante:** subtitrări, muzică cu drop-ul pe cadrul ales, mai multe variante (alt hook, alt text, alt sunet).
9. **Aprobare și editare:** omul aprobă, respinge sau cere modificări prin prompt („taie secundele 3–5”); export pentru Premiere Pro (XML Final Cut Pro 7).
10. **Publicare:** modulul nostru; Instagram direct prin API (contul nostru, cu eticheta AI), TikTok prin Blotato (TikTok cere audit pentru postare publică).
11. **Cifre:** vizualizări, utilizări ale sunetului, clicuri spre bilet; ce a prins intră în următorul scenariu.

Nu intră duminică: antrenarea unui model pe chipul unui artist real, publicarea pe conturile reale ale artiștilor, ticketing-ul complet.

## Contractele de date

Toate părțile vorbesc prin aceste tabele. Le creează Cristian sâmbătă la 10:00, în prima migrare. O schimbare se anunță în `docs/DECISIONS.md`.

| Tabel | Câmpuri principale | Cine scrie | Cine citește |
| --- | --- | --- | --- |
| `avatars` | id, name, kind (fictional / artist), description, personality, voice_id, sheet_url, refs[], consent (json: cine, până când, ce e permis) | pipeline, web | pipeline |
| `avatar_assets` | id, avatar_id, kind (source_photo / sheet_general / sheet_face / sheet_expressions / sheet_hands / sheet_detail / outfit), label, url, qc (jsonb), status (pending / approved / rejected) | pipeline, web | pipeline, web |
| `briefs` | id, subject, goal (song / tickets), ticket_url, language, cast (jsonb: listă de { avatar_id, role, role_reference (intern, nu se publică), presence: all / occasional / once }), theme, status | web | pipeline |
| `trends` | id, name, structure (json), hook, sound_cue, source_url | Iulian, pipeline | pipeline |
| `research_sheets` | id, theme, elements (json: element, use, avoid, source), status, approved_by | pipeline | web |
| `scripts` | id, brief_id, trend_id, research_id, storyboard (json, mai jos), status | pipeline | web, pipeline |
| `jobs` | id, type, input (json), output (json), status (queued / running / done / failed), provider, model, cost_usd, cost_credits, script_id, clip_id, avatar_id, attempts, max_attempts, worker_id, run_after, created_at, started_at, finished_at, error. Se iau doar cu `claim_job(worker, tipuri[])`, se închid cu `finish_job` | toți | toți |
| `assets` | id, script_id, shot_index, kind (image / video / voice / music / sfx), url, meta (json) | pipeline | montage |
| `clips` | id, script_id, variant, video_url, timeline (json), status (draft / approved / rejected), ai_label, approved_by | montage | web, publish |
| `edits` | id, clip_id, prompt, status, result_clip_id | web | pipeline, montage |
| `posts` | id, clip_id, platform, account, external_id, url, tracked_link, posted_at, status (pending / published / failed), error | publish | web |
| `metrics` | id, post_id, views, likes, shares, sound_uses, clicks, captured_at | publish | web, pipeline |

Fișierele (poze, video, audio) stau în Supabase Storage, în bucket-ul `media`, pe căi `avatars/<id>/`, `scripts/<id>/shot-<n>/`, `clips/<id>/`.

### Formatul storyboard-ului (`scripts.storyboard`)

```json
{
  "title": "Evadarea spre Beach, Please!",
  "duration_s": 36,
  "music": { "asset": "media/music/<fisier>", "drop_at_shot": 7 },
  "shots": [
    {
      "index": 1,
      "duration_s": 4,
      "avatar_ids": ["<id>"],
      "image_prompt": "celulă de beton noaptea, lumină rece de sus, deținut își ridică tricoul, tatuaj din linii de planuri pe piept",
      "motion_prompt": "camera se apropie lent de piept",
      "dialogue": [{ "avatar_id": "<id>", "line": "Planul e pe mine." }],
      "on_screen_text": "Planul e pe mine.",
      "sfx": "liniște, picurat de apă"
    }
  ],
  "cta": { "text": "Bilete", "url": "<tracked_link>", "ai_label": true }
}
```

### Formatul listei de piste (`clips.timeline`)

O listă de piste (video, voce, efecte, muzică, subtitrări), fiecare cu bucăți care au fișier, început și durată. Din ea se face și montajul FFmpeg, și exportul pentru Premiere. Forma exactă o fixează Cristian sâmbătă și o scrie aici.

## Planul pe ore

| Oră | Etapă | Ce trebuie să existe la final |
| --- | --- | --- |
| Sâm 08:00–10:00 | Sosire | Check-in, Wi-Fi testat, materialele organizatorilor primite, cheile API testate, challenge confirmat |
| 10:00–11:00 | Scheletul | Repo cu foldere, schema Supabase, interfața goală online, primul apel reușit la fiecare API |
| 11:00–14:00 | Primul clip automat | Brief → scenariu → imagini → video, legate cap-coadă |
| **14:00** | **Poartă** | **Un clip făcut automat, gata de arătat echipei de evaluare** |
| 14:00–18:00 | Clipul bun | Avatar, voce, montaj, muzică, variante; ecranele de brief, storyboard și aprobare |
| **18:00** | **Poartă** | **Primele clipuri publicate pe contul de test** |
| 18:00–22:00 | Publicare și cifre | Ecranul de cifre, linkul urmărit, bucla de învățare, documentarea, lotul pentru demo |
| 22:00–02:00 | Finisare | Erori, editare prin prompt, export Premiere, al doilea brief (campania de bilete), clipul-vedetă pornit |
| Dum 02:00–06:00 | Noaptea | Somn pe ture de 2 ore; se generează lotul final și clipul-vedetă |
| 06:00–10:00 | Îngheț la 07:00 | Doar reparații, repetiții de pitch, video demo înregistrat, link și repo pregătite |
| **10:00** | **Predare** | **Link, acces la repo, lista tool-urilor AI** |
| 11:00 | Demo | 4 minute + 3 de întrebări |

## Demo-ul de 4 minute

| Minut | Ce se întâmplă | Cine |
| --- | --- | --- |
| 0:00–0:30 | Problema: campania moare după câteva zile; organicul planificat bate reclamele | Dennis |
| 0:30–2:30 | Live: avatar, brief, storyboard, clipuri, aprobare, publicare | Dennis vorbește, Răzvan acționează |
| 2:30–3:15 | Clipurile publicate sâmbătă seara, cu cifrele reale și costul măsurat pe clip; clipul-vedetă | Dennis |
| 3:15–3:45 | Controlul omului: aprobă, editează, exportă în Premiere; etichetă AI; nimeni folosit fără acord | Dennis |
| 3:45–4:00 | Cine îl folosește luni și echipa | Dennis |

Plasa de siguranță: video demo înregistrat duminică dimineața; brief-ul din demo rulat deja noaptea; intro-ul sub 15 secunde.

## Riscuri și planuri B

| Risc | Plan B |
| --- | --- |
| API-ul video e lent sau cade | Două modele configurate; clipurile de demo generate noaptea |
| Se termină creditele | Plafon setat în conturi; costul afișat în interfață |
| Cade internetul | Hotspot; video demo înregistrat |
| Fără materiale cu artiști Global Records | Personaje fictive, același flux |
| Publicarea e blocată | Blotato sau Metricool; altfel buton „export gata de postat” |
| Clipurile „nu spun nimic” | Scenariul pornește din formate de trend dovedite și din fișa de documentare |
| Nu ne vede echipa de evaluare | La 14:00 avem un clip cap-coadă; cineva e mereu gata să-l arate |
| Cod vechi adus din obișnuință | Repo-ul de cod începe la 10:00; refacem din cap, nu din fișiere. Motorul de imagini se rescrie după descrierea din `docs/07-motor-imagini.md`, nu se copiază |
| Motorul nostru nu pornește la timp | Imaginile trec automat pe ElevenLabs imagine; aceeași interfață, alt `provider` în `jobs` |
