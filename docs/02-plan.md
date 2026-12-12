# Planul: arhitectura, contractele de date, orele, demo-ul

Planul vizual complet, cu diagramele, e în documentul Claude „HackStage: planul de construcție Content Farm”. Fișierul acesta e versiunea pentru repo, pe care o citește Claude-ul fiecăruia.

## Clipping din emisiuni (K1, jobul `clip.extract`)

`jobs.input`: `{ url }` (YouTube etc., prin yt-dlp, cel mult 1080p) sau `{ file }` (cale în `media`, ex. `uploads/episod.mp4`, sub 50 MB); `rights` obligatoriu (fără el jobul e refuzat); opțional `title`, `count` (5–10, implicit 10), `cta: { text, url }`.

Pași pe lab: descărcare → Whisper `large-v3-turbo` pe tot episodul, cu timpi pe cuvânt → Claude (`claude-opus-5-5`) alege momentele, cu titlu, hook și textul postării → codul le potrivește pe cuvinte (15–60 s, fără suprapuneri) → fiecare moment: scene găsite cu FFmpeg, un cadraj 9:16 fix pe scenă, centrat pe fața cea mai mare (YuNet), tăiat la 1080x1920 → script nou + asset video + `montage.render` A/B/C.

Montajul pe filmare reală (`storyboard.source_footage: true`): fără head skip, fără tăierea cadrelor arse, tot fișierul; hook-ul stă 3,5 s; subtitrările din Whisper în stilul variantei (`block` = replica, `word` = un cuvânt odată, `karaoke` = replica cu cuvântul rostit colorat); fără efecte sonore; eticheta „Clip ales și montat cu AI”. `jobs.output`: `moments[]` cu `script_id`, titlu, timpi, scene și joburile variantelor; costul = doar Claude.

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
| `script_progress` (vedere) | un rând pe script și cadru: tăietura, cadrul-cheie (stare, link public), video-ul (stare, link, model, cost, încercări), eroarea, costul total al scriptului | migrarea 5 | Dennis (SQL Editor), web (Storyboard, Clipuri) |
| `clips` | id, script_id, variant, video_url, timeline (json), status (draft / approved / rejected), ai_label, approved_by | montage | web, publish |
| `edits` | id, clip_id, prompt, status (queued / running / done / needs_generation / failed), result_clip_id, overrides, note, error, updated_at. Rândul nou pune singur `edit.apply` (migrarea 6) | web | worker (montaj), pipeline (`needs_generation`) |
| `posts` | id, clip_id, platform, account, external_id, url, tracked_link, posted_at, status (pending / published / failed), error | publish | web |
| `metrics` | id, post_id, views, likes, shares, sound_uses, clicks, captured_at | publish | web, pipeline |
| `links` | code (6–16 litere mici și cifre), target_url, clip_id, post_id, created_at. URL-ul public: `<SUPABASE_URL>/functions/v1/go/<code>` | publish | funcția `go`, web |
| `clicks` | id, link_code, clicked_at, source (tiktok / instagram / alta); fără date personale. Vederea `post_clicks`: clicurile pe postare | funcția `go` | publish, web |

Fișierele (poze, video, audio) stau în Supabase Storage, în bucket-ul `media`, pe căi `avatars/<id>/`, `scripts/<id>/shot-<n>/`, `clips/<id>/`.

### Publicarea (`publish.post`) și cifrele (`metrics.collect`)

- **Pornirea:** omul aprobă clipul în `web/` (`clips.status = 'approved'`); trigger-ul pune câte un job `publish.post` cu `{ clip_id, platform }` pentru `instagram` și `tiktok`. Se poate pune și de mână, cu `caption` opțional (textul scris de creier).
- **Ce face:** postarea în `posts` (`pending`), linkul urmărit în `links` (din `briefs.ticket_url` sau `storyboard.cta.url`, cu UTM), video-ul public dat la Blotato, textul (`caption` sau `storyboard.title` + `storyboard.cta.text`, apoi linkul și „Conținut generat cu AI.”), eticheta AI pe platformă. La final `posts.status = 'published'`, `url`, `posted_at`, `external_id` (id-ul Blotato). Un eșec lasă `posts.status = 'failed'` cu `error`; reaprobarea sau reluarea jobului fac o postare nouă.
- **Cifrele:** `metrics.collect`, din oră în oră, scrie câte un rând nou în `metrics` pentru fiecare postare publicată (istoricul rămâne). Ecranul Cifre ia ultimul rând pe `post_id`.

### Efectele sonore (`sfx.generate`)

- **Jobul:** `insert into jobs (type, input, script_id) values ('sfx.generate', '{"script_id": "<id>"}', '<id>')`, opțional cu `"shot_index": 3`, `"force": true` (refăcut chiar dacă există; montajul ia cel mai nou) și `"prompt": "..."` (în engleză, doar cu `shot_index`). Din `storyboard.shots[].sfx_prompt` (**în engleză**; `sfx` rămâne descrierea în română pentru oameni) face efectul cu ElevenLabs Sound Effects (`eleven_text_to_sound_v3`, durata cadrului + 1 s). Îl urcă în `media/scripts/<id>/sfx/shot-<n>-<timp>.mp3` și îl scrie în `assets` (`kind = 'sfx'`, `shot_index`, `meta` cu textul, creditele și costul). Costul intră în `jobs.cost_usd`.
- **Doar engleză:** modelul nu înțelege româna (testat pe 12 dec: descrierea în română a dat zgomot uniform, cea în engleză respirație, clic și neon distincte). Un cadru doar cu `sfx` nu se cumpără, apare în `jobs.output.notes`. Montajul aduce fiecare efect la -26 LUFS (vocea la -18), pentru că ElevenLabs le scoate foarte încet (-42 / -45 LUFS).
- **Idempotent:** un cadru care are deja asset `sfx` nu se mai generează. `montage.render` face oricum, înainte de montaj, efectele care lipsesc, deci jobul separat e opțional (ca efectele să fie gata mai devreme).
- **Cheia:** `ELEVENLABS_API_KEY` în `worker/.env` pe lab. Fără ea, `sfx.generate` așteaptă în coadă, iar montajul merge fără efecte noi.

### Exportul pentru Premiere (`montage.export_xml`)

- **Pornirea:** butonul „Export Premiere” din `web/` pune jobul `montage.export_xml` cu `{ clip_id }` (clipul trebuie să fie randat: are `timeline`).
- **Ieșirea:** `media/clips/<clip_id>/<variant>-premiere.zip` (în `jobs.output`: `zip_url`, `size_bytes`). Înăuntru: `proiect.xml` (XML Final Cut Pro 7, secvență 1080×1920, 30 fps), `media/` cu cadrele, muzica și textele ca PNG transparente, `subtitrari.srt`, `CITESTE.txt`.
- **Pistele:** V1 cadrele, V2 textul pe ecran, V3 subtitrările, V4 eticheta AI; A1 sunetul cadrelor (cu J-cut / L-cut), A2 muzica (nivelul din `gain_db`). Fade-ul de final al muzicii nu intră în XML: se pune în Premiere.
- **Deschiderea:** dezarhivezi, File > Import pe `proiect.xml`; dacă Premiere cere „Link Media”, arăți folderul `media/`.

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

O listă de piste (video, voce, efecte, muzică, subtitrări), fiecare cu bucăți care au fișier, început și durată. Din ea se face și montajul FFmpeg, și exportul pentru Premiere. Fixată de Cristian sâmbătă, 11:16 (versiunea 1):

```json
{
  "version": 1,
  "width": 1080, "height": 1920, "fps": 30,
  "duration_s": 36,
  "tracks": [
    { "kind": "video", "items": [
      { "src": "scripts/<id>/shot-1/video.mp4", "start_s": 0, "in_s": 0, "duration_s": 4, "shot_index": 1, "audio": true }
    ]},
    { "kind": "voice", "items": [] },
    { "kind": "sfx", "items": [] },
    { "kind": "music", "items": [
      { "src": "music/<fisier>.mp3", "start_s": 0, "in_s": 12.5, "duration_s": 36, "gain_db": -14 }
    ]},
    { "kind": "subtitles", "items": [ { "text": "Planul e pe mine.", "start_s": 0, "duration_s": 4 } ] },
    { "kind": "text", "items": [ { "text": "Planul e pe mine.", "start_s": 0, "duration_s": 4 } ] },
    { "kind": "label", "items": [ { "text": "Conținut generat cu AI", "start_s": 0, "duration_s": 36 } ] }
  ]
}
```

- Timpii sunt în secunde: `start_s` e poziția pe axa clipului, `in_s` e punctul din fișierul sursă de unde se ia. Exportul pentru Premiere îi convertește în cadre, după `fps`.
- `src` e calea din bucket-ul `media` (fără `media/` în față); se acceptă și un URL complet.
- Tăieturile (`docs/12-regie.md`, secțiunea 5) vin din `storyboard.shots[].cut_in.type`: `j_cut` (sunetul cadrului nou intră cu 0,5 s înaintea imaginii; imaginea lui pierde 0,5 s din față, buzele rămân sincronizate) și `l_cut` (sunetul cadrului vechi continuă până la 0,6 s peste cel nou, cât are sursa) mută sunetul prin `audio_start_s`, `audio_in_s`, `audio_duration_s` pe cadrul video; `hard`, `on_action`, `match`, `smash`, `jump`, `insert` sunt tăieturi simple (alegerea lor ține de storyboard). Fără fade-uri decorative.
- **Regia (M2b, M2c):** fiecare video sare primele 0,3 s (modelele pornesc static), apoi se taie la `shot.duration_s`. `smash`: 0,2 s de liniște (sunetul cadrului și muzica, prin `mute` pe muzică) chiar înainte, apoi drop-ul. Drop-ul cade pe `music.drop_at_shot` sau pe primul `smash`; secunda lui vine din `music.drop_s` sau, lipsă, din analiza piesei (beat-uri și creșterea energiei, mai ales a basului). Tăieturile se lipesc de beat-ul cel mai apropiat (±0,25 s), local, fără să miște drop-ul, cât au cadrele material. Ce a găsit analiza stă în `timeline.music_analysis` (`bpm`, `drop_s`) și în `jobs.output`.
- `audio: true` pe un cadru video: sunetul nativ al cadrului (vocea pe buze, după `docs/10-productie-video.md`) intră în mixaj. Pista `voice` e doar pentru voci separate, puse peste.
- **Analizele cadrelor (M2d–M2g, Cristian, 12 dec 14:02).** Înainte de montaj, fiecare video trece pe lab prin: transcriere Whisper (`large-v3-turbo`, română, timpi pe cuvânt), detecție de față (OpenCV YuNet), căutarea frame-urilor arse (nivelul umbrelor, YLOW, peste 1,8× mediana cadrului) și măsurarea sunetului. Rezultatul se păstrează pe lab după id-ul asset-ului. O analiză care cade nu oprește montajul: apare în `jobs.output.notes`. Câmpurile noi din timeline:
  - pe cadrul video: `spoken` (ce s-a rostit de fapt în bucata folosită), `gain_db` (cât se ridică sau coboară vocea cadrului, plafonat la ±12 dB), `room_in_s` / `room_duration_s` (room tone-ul cadrului, pus în buclă ca pat de ambient), `bed_duration_s`, `card: true` (cardul final);
  - pe textul pe ecran: `place` (`top`, `high`, `lower`, `center`), ales ca să nu acopere fețe;
  - pista `sfx`: efectul sonor al cadrului (`src`, `start_s`, `duration_s`, `gain_db`).
- **Subtitrările (M2e)** urmează vorbirea reală: o replică pe eveniment, cel mult 2 rânduri, la momentul ei. Replicile din storyboard nerostite nu mai apar. Începutul static se sare doar până la prima vorbă, iar cadrul se lungește (cel mult +1,5 s, cât are fișierul) ca ultima vorbă să nu fie tăiată.
- **Sunetul (M2d):** vocea fiecărui cadru adusă spre -18 LUFS și comprimată; patul de ambient sub imagine (se oprește înainte de liniștea unui smash, continuă sub card); efectele sub voce; muzica scade sub replici (ducking). Mixul se normalizează în două treceri la -14 LUFS, liniar (un singur câștig; un limitator la 192 kHz taie înainte doar vârfurile care l-ar împiedica), iar vârful real se verifică pe fișierul codat (≤ -1 dBTP). `jobs.output.normalization` spune `linear` sau `dynamic`. Cifrele ies în `jobs.output.lufs` și `true_peak_db`; pe orice clip: `cd worker && npm run -s measure -- <clip_id>`.
- **Cardul final (M2g):** 1,2 s după ultimul cadru, cu `storyboard.cta.text` în centru, pe primul cadru estompat (bucla). Fișierul e în `media/clips/<clip_id>/<variant>-card.mp4`. Eticheta AI o pune montajul o singură dată, în colț; dacă textul generat o conține, montajul o scoate.

### Montajul (`montage.render`): ce primește și ce scoate

- **Jobul:** `insert into jobs (type, input, script_id) values ('montage.render', '{"script_id": "<id>", "variant": "A"}', '<id>')`. Îl pune `pipeline/` după ce ultimul cadru video al scriptului e în `assets`. Îl ia workerul de pe lab.
- **Intrarea, din `assets` ale scriptului:** `kind = 'video'`, câte unul pe `shot_index` (dacă sunt mai multe pe același cadru, se ia cel mai nou); opțional `kind = 'music'` cu `shot_index` gol. Muzica se ia din `assets` sau din `storyboard.music.asset`. Durata fiecărui cadru e durata reală a fișierului video, tăiată la `shot.duration_s` dacă fișierul e mai lung.
- **Ieșirea:** MP4 vertical 1080×1920, 30 fps, H.264 + AAC, sub 50 MB (limita Supabase Free), în `media/clips/<clip_id>/<variant>.mp4`; rândul din `clips` (`video_url`, `timeline`, `status = 'draft'`, `ai_label = true`). La reluare, același `script_id` + `variant` actualizează clipul existent, nu face altul.
- **Variantele (alt hook, alt text, alt sunet):** același job, cu altă `variant` și un câmp `overrides`; fiecare variantă e un clip separat în `clips` (`script_id` + `variant`). Câmpurile lipsă rămân ca în storyboard:

```json
{ "script_id": "<id>", "variant": "B", "overrides": {
  "shot_order": [3, 1, 2],
  "hook_text": "Nu o să crezi cum a ieșit",
  "on_screen_text": { "2": "Planul e pe mine", "4": "" },
  "subtitles": true,
  "music": "music/<alta>.mp3",
  "drop_s": 12.5,
  "sfx": true,
  "end_card": true
} }
```

  `shot_order`: ordinea cadrelor, primul e hook-ul (cadrele omise nu intră). `hook_text`: textul pe primul cadru. `on_screen_text`: textul pe cadru (`""` = fără). `subtitles: false`: fără subtitrări. `music`: altă piesă din `media`, `null` = fără muzică. `drop_s`: alt moment de drop. `sfx: false`: fără efecte sonore. `end_card: false`: fără cardul final. Un câmp necunoscut oprește jobul cu eroare clară. Overrides-urile se păstrează în `clips.timeline.overrides`.
- **Drop-ul muzicii (14:00–18:00):** ca drop-ul să cadă pe `music.drop_at_shot`, trebuie știut și momentul drop-ului în piesă: `storyboard.music.drop_s` (secunda din fișierul audio). Fără el, muzica pornește de la 0.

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
| ~~06:00–10:00~~ | ~~Îngheț la 07:00~~ | Anulat: predarea s-a mutat sâmbătă la 20:00 (anunțat la 15:14) |
| **Sâm 18:30–20:00** | **Îngheț (propus)** | Doar reparații, repetiții de pitch, video demo înregistrat, link și repo pregătite |
| **Sâm 20:00** | **Predare** | **Link, acces la repo, lista tool-urilor AI** |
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


## Funcții noi cerute de Dennis (sâmbătă 15:24)

1. **Avatarul de calitate maximă** (Dennis, `pipeline/`): pachetul standard pe avatar prin Nano Banana Pro (`gemini-3-pro-image`, ElevenLabs): portret de profil 2K, planșa feței 4K, planșa generală 4K, planșa expresiilor 4K, cu toate pozele sursă ca referințe (până la 10). Planșele vechi se șterg automat. Portretul devine poza de profil și referința pentru cadre. ~1,1 $ pe avatar.
2. **Analiza trendurilor / Internet Intelligence** (Cristian, din 16:55, brief complet în `docs/14-editing-clipping.md`; inițial Dennis + Iulian, manual): devine măsurată automat. Detaliile la „Radarul viral”, mai jos.
3. **Clipping din emisiuni** (Cristian, lab): link YouTube sau upload → transcriere (Whisper) → Claude alege momentele bune (amuzante, tensionate, citate) → tăiere verticală cu reîncadrare pe vorbitor → subtitrări în mai multe stiluri → variante → aprobare → publicare.
4. **Scurtmetraj AI** (Dennis): același pipeline, pe scene, cu storyboard lung.

## Radarul viral (sâmbătă 16:55, decizia lui Dennis, proprietar Cristian)

**Ce se schimbă față de ideea inițială.** Inițial, tabela `trends` era completată de mână de Iulian, din cercetare (`docs/research/trends.md`). Acum o umple un job automat care măsoară viralitatea. Formatul rămâne același, deci pipeline-ul care alege trendul pentru brief nu se schimbă.

**Fluxul (`worker/`, job `trends.scan`, pe lab):**
1. **Colectare:** Apify `clockworks/tiktok-scraper` pe hashtag-uri și căutări din nișa clientului, în două regiuni: România și internațional. Doar clipuri publicate în ultimele 7 zile.
2. **Baseline pe creator:** ultimele 30 de clipuri ale fiecărui autor găsit, mediana vizualizărilor. Folosim mediana, nu media.
3. **Scoruri:** outlier = views ÷ mediana creatorului; reach = views ÷ followers; share rate; save rate; engagement; velocity din două citiri la 4–6 ore distanță. Clipurile se compară doar la aceeași vârstă, iar cele sub 10 s se marchează (reluările umflă vizualizările).
4. **Clasificare (Claude):** pentru primele 20, Claude decide **de ce** a prins clipul:
   - **personaj:** creatorul are mereu cifre mari (outlier mic). Ține de om, nu se copiază.
   - **format:** outlier mare pe un cont obișnuit. Structura sau hook-ul se poate refolosi.
   - **trend:** același sunet sau aceeași structură la mai mulți creatori, din regiuni diferite, în aceeași săptămână.
   
   Doar „format” și „trend” devin propuneri, cu structura pe cadre, hook-ul, sunetul și linkul sursă.
5. **Ieșire:** rânduri în `trends`, cu sursa `apify`, scorurile, clasa, regiunea și data citirii. Pagina „Trenduri” (Răzvan) le afișează, iar brief-ul primește cele 3 propuneri.

**Reguli:**
- Tokenul Apify doar în `worker/.env` pe lab, niciodată în repo.
- Claude primește tot (cont, descriere, transcriere, cadre); decizia lui Dennis, 17:00.
- Clipping facem doar pe conținutul oamenilor implicați, cu acord (canalul lui Selly). Din clipurile altora luăm formatul.
- Limite oneste, de spus și juriului: din exterior nu se văd watch time-ul și completion rate-ul.

## Planul de la 18:12 (prejurizare 20:00–22:00, finală duminică)

- **20:00–22:00:** încărcăm materialele (link demo, video sau prezentare, categoria și ideea) și prezentăm 3 minute + 2 minute de întrebări unui jurat. Nu e etapă eliminatorie, dar contează la selecția pentru finală.
- **Duminică 10:05:** Stop Code și predarea finală, în același link. Ideea blocată la 18:05 nu se mai schimbă complet.
- **Traseul demo (3 minute):** avatarul lui Selly (planșele) → radarul de trenduri → brief → storyboard regizat → clipul generat → clipping din emisiunea lui Selly → aprobare → publicare → cifre.
