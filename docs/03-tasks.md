# Task-urile, pe oameni

Fiecare task are un cod, un proprietar, ce trebuie să existe când e „gata” și de ce depinde. Când iei un task, scrie-l în `docs/STATUS.md`. Când e gata, bifează-l aici.

## Vineri 11 decembrie: pregătirea (fără cod)

- [x] **P2 (Dennis):** test Kling 3 Pro și Veo 3.1 cu două personaje care vorbesc românește. Rezultatele, costurile și capcanele sunt în `docs/06-descoperiri.md`. Concluzie: fără avatar consistent, calitatea nu ajunge.
- [x] **Furnizor:** ElevenLabs API pentru imagine, video și voce. fal.ai iese din plan.
- [ ] **P1 (Dennis, sâm 09:15):** cheie ElevenLabs cu permisiunea Image & Video, cheie Anthropic API, plafon de buget. Higgsfield doar ca rezervă.
- [ ] **P3 (Dennis):** varianta hibridă cu Voice Changer: mutat în B2, se testează pe primul clip cu avatar.
- [ ] **P4 (Cristian, sâm 09:15):** proiect Supabase gol, eu-central-1, toți patru invitați.
- [ ] **P5 (Dennis):** cont de test TikTok și Instagram (profesional); Blotato reactivat. De confirmat cu organizatorii ce cont folosim.
- [ ] **P6, P7, P8 (Iulian):** `docs/research/trends.md`, `briefs.md`, `numbers.md`. Dacă nu sunt gata, le termină sâmbătă dimineață, înainte de 10:00 (cercetarea e permisă).
- [ ] **P9 (Dennis):** prompturile în cuvinte (`docs/research/prompts.md`). Dacă lipsesc, sâmbătă la 09:15.
- [ ] **P11 (Dennis, Iulian, sâm 08:15):** întrebările către organizatori din `docs/06-descoperiri.md`, punctul 7, cu răspunsurile în `docs/DECISIONS.md`.

## Sâmbătă 10:00–11:00: scheletul

- [x] **S1 (Cristian):** prima migrare cu toate tabelele din `docs/02-plan.md`, bucket-ul `media`, RLS deschis doar pentru echipă. Gata când: toți pot scrie și citi din tabele.
- [x] **S2 (Răzvan):** `web/` cu React + Vite + TypeScript, conectat la Supabase, online pe Cloudflare Pages, cu navigarea: Avatare, Brief-uri, Clipuri, Cifre. Gata când: linkul public se deschide.
- [ ] **S3 (Dennis):** `pipeline/` cu câte un apel reușit la Claude, la ElevenLabs imagine (`flows/image`) și la ElevenLabs video (`flows/video`, cu `aspect_ratio` 9:16), fiecare scris în `jobs` cu costul în credite și în dolari. Gata când: trei rânduri în `jobs` cu status `done`.
- [ ] **S5 (Dennis):** planșa primului personaj (fictiv, stilul evadare din `docs/04-hero-clip.md`), generată, aprobată și salvată în `avatars`. Gata când: `avatars.sheet_url` completat. Toate cadrele de azi pornesc de la ea. Prima versiune prin ElevenLabs (sigur), ca să nu blocheze poarta de la 14:00.
- [ ] **S6 (Dennis):** `engine/` rescris după `docs/07-motor-imagini.md`: Z-Image Turbo pe Modal, ia joburile `type='image'`, `provider='engine'` din `jobs`, urcă în `media`, scrie costul; cron la un minut plus endpoint de pornire imediată. Gata când: un job de imagine pus din SQL iese `done` cu imaginea în `media`.
- [x] **S4 (Cristian):** `montage/` care primește două fișiere video și o piesă și scoate un MP4 vertical 1080×1920. Gata când: un fișier rezultat în `media/clips/`.

## Sâmbătă 11:00–14:00: primul clip automat

- [ ] **A1 (Dennis):** brief → scenariu: Claude scrie storyboard-ul în formatul din plan și îl salvează în `scripts`.
- [ ] **A2 (Dennis):** scenariu → imagini → video, cadru cu cadru, în `assets`. Fiecare imagine cu personaj primește planșa ca referință; ciornele pe Veo 3.1 Fast, cadrul aprobat pe modelul ales în testul din prima oră (Kling 4, Seedance 2.5 sau Veo 3.1).
- [x] **A3 (Cristian):** coada de joburi: un worker ia joburile `queued`, le rulează, actualizează statusul și costul.
- [x] **A4 (Cristian):** asset-uri → clip montat în `clips`, cu `timeline` completat.
- [x] **A5 (Răzvan):** ecranul de brief (formular) și galeria de clipuri cu statusul fiecărui job.
- **Poarta de la 14:00:** un clip pornit din formular și ieșit montat, fără intervenție de mână.

## Sâmbătă 14:00–18:00: clipul bun

- [ ] **B1 (Dennis):** avatarul ca flux în aplicație: poze sau descriere → planșa de personaj → fișa în `avatars` → voce (Voice Design pentru fictiv, clonare doar cu acord). Dacă organizatorii aprobă: avatarul lui Selly, cu acordul semnat.
- [ ] **B1b (Dennis):** fișa de avatar pe motorul nostru: Qwen-Image-Edit-2511 în `engine/`, 1–5 poze → planșă. Testat pe personajul de azi, comparat cu planșa ElevenLabs. Dacă iese, devine calea principală.
- [ ] **B2 (Dennis):** vocea: sunet nativ din model, apoi vocea separată și trecută prin Voice Changer, apoi pusă la loc.
- [x] **B3 (Cristian):** subtitrări din replici, muzica cu drop-ul pe cadrul ales, eticheta AI în colț.
- [ ] **B4 (Dennis):** variantele: același clip cu alt hook, alt text sau alt sunet.
- [x] **B5 (Răzvan):** ecranele Avatare (planșa, fișa, vocea), Storyboard (cadrele, cu aprobare) și Aprobare clip (aprobă / respinge).
- [x] **B6 (Cristian):** modulul de publicare: Instagram prin API pe contul nostru, cu `is_ai_generated`; TikTok prin Blotato; link urmărit spre bilet. *(Făcut cu Instagram tot prin Blotato, decizia din 12 dec, 12:05; prima postare TikTok privată la 12:32.)*
- **Poarta de la 18:00:** cel puțin 3 clipuri publicate pe contul de test.

### Cristian, de la 13:15 (montaj gata; date de Dennis)

- [x] **M2b (Cristian): montajul regizat.** `montage.render` citește `storyboard.shots[].cut_in.type` (`hard`, `on_action`, `match`, `j_cut`, `l_cut`, `smash`, `jump`, `insert`) și îl aplică după `docs/12-regie.md` §5: J-cut = sunetul cadrului următor intră cu 0,3–0,6 s înaintea imaginii; L-cut = sunetul cadrului anterior continuă peste cel nou; smash = tăietură seacă, cu salt de sunet (liniște → drop); fără fade-uri. Fiecare cadru se taie la `shot.duration_s`, sărind primele ~0,3 s ale fișierului (modelele pornesc adesea static). Gata când: clipul testului `a880b631` iese cu J-cut-ul pe cadrul 5 și smash-ul pe cadrul 6. *(Gata 13:29: clipul `0da21f85` al lui `a880b631`, J-cut pe cadrul 5 cu sunetul la −0,5 s, smash pe 6 cu liniște −91 dB înainte.)*
- [ ] **M2c (Cristian): drop-ul și beat-ul.** Detectarea automată a drop-ului în piesă (energie / onset, FFmpeg sau librosa) → `drop_s`; drop-ul cade pe `music.drop_at_shot` (sau pe primul cadru cu `cut_in.type = 'smash'`); tăieturile se lipesc de beat-ul cel mai apropiat (±0,25 s). Gata când: pe orice piesă din `media/music/`, drop-ul cade pe cadrul-cheie fără `drop_s` dat de mână. *(Scris și testat pe semnal sintetic și MP3, 13:22; `media/music/` e încă gol.)*
- [x] **M1b (Cristian): vederea `script_progress`** (migrare): pe script și cadru, statusul cadrului-cheie (cu URL-ul public al imaginii), al video-ului (URL, model, cost), plus costul total din `script_costs`. Gata când: Dennis vede în SQL Editor un test cap-coadă, cadru cu cadru, cu imaginile deschise din link; Răzvan o folosește în Storyboard și Clipuri.
- [x] **D1b (Cristian): editările care nu cer generare.** Un rând în `edits` („mai scurt”, „fără muzică”, „alt hook”, „fără subtitrări”) se transformă în `overrides` pentru `montage.render` (Claude pe lab, cheia ta) și iese ca variantă nouă; ce cere generare nouă se marchează `needs_generation` pentru `pipeline/`. Gata când: un text de editare scos din web produce o variantă nouă în `clips`.
- [x] **M3b (Cristian, poarta de 18:00):** primul clip produs automat (testul `a880b631`) publicat pe ambele conturi de test, privat, cu eticheta AI; `posts` și `metrics` completate. *(13:36: TikTok privat, publicat automat la aprobare, cu linkul urmărit spre beachplease.ro; `posts` și `metrics` completate. Instagram nu are postare privată: intră la final, decizia Cristian din 13:36.)*

### Cristian, de la 13:45 (după analiza primului clip, `docs/research/analiza-clip-1.md`)

- [x] **M2d (Cristian): sunetul.** Normalizare la -14 LUFS integrat (vârf -1 dBTP), compresie pe dialog, pat de ambient continuu sub fiecare scenă (room tone din sunetul nativ al cadrului, în buclă, ca să nu existe găuri sub -35 LUFS), ducking-ul muzicii sub replici. Gata când: clipul `a880b631` reluat are -14 ±1 LUFS și niciun cadru sub -30 LUFS. *(Gata 14:10: `a880b631` varianta M, -14,2 LUFS integrat, vârf -1,3 dBTP, normalizare liniară; cel mai slab cadru -21,3 LUFS (față de -43), cardul -33,2; liniștea smash-ului păstrată, -91 dB. Ducking-ul e probat doar pe muzică sintetică: `media/music/` e gol.)*
- [x] **M2e (Cristian): subtitrările pe vorbire.** Transcriere pe lab (Whisper, română, timpi pe cuvânt) a sunetului fiecărui cadru; subtitrările urmează vorbirea reală, cel mult 2 rânduri, o replică pe rând, mai mari, cu contur; textul real rostit se scrie în `clips.timeline` (ca să vedem ce a zis modelul). Gata când: pe cadrul 2 replicile apar separat, la momentul lor. *(Gata 14:02: Whisper pe lab; pe cadrul 2, „La mare?”, „Noaptea?”, „Exact noaptea.” apar separat, la momentul lor; `spoken` pe fiecare cadru din timeline.)*
- [x] **M2f (Cristian): textul nu acoperă fețe.** Detecție de față (MediaPipe sau OpenCV) pe cadrele cu text; textul se mută în zona liberă, în zona sigură TikTok / Reels. Gata când: pe cadrele 1 și 7 textul nu mai stă pe față. *(Gata 14:02: YuNet; pe cadrele 1 și 7 textul s-a mutat jos, sub față.)*
- [x] **M2g (Cristian): cadrele arse și finalul.** Cadrele cu luminanță medie peste prag (flare, alb ars) se taie automat din cadru; card final de 1–1,5 s cu `cta.text` și linkul, în paleta clipului, care se leagă de primul cadru pentru buclă. Gata când: cadrul 4 nu mai are secunda albă și clipul se termină pe card. *(Gata 14:02: cadrul 4 păstrează 1,08 s fără lanternă; card de 1,2 s cu `cta.text`, pe primul cadru estompat.)*
- [x] **M3c (Cristian): efectele sonore.** Job `sfx.generate` pe lab: din `shot.sfx` (text) face efectul cu ElevenLabs Sound Effects și îl pune pe pista `sfx`, sub sunetul nativ. Gata când: cadrele 3–5 au sunet de tunel (nisip, respirație, bas de departe). *(Gata 14:20: `a880b631` are efecte pe toate cele 7 cadre, din prompturi în engleză, 0,063 $; cadrele 3–5 au târâre, respirație, clicuri de lanternă, nisip și bas, cu -19 LUFS față de -43 la început; clipul M la -14,1 LUFS, vârf -1,1 dBTP, normalizare liniară.)*

### Cristian, de la 15:30

- [ ] **K1 (Cristian): clipping din emisiuni.** Job `clip.extract` pe lab: intrare `{url}` (YouTube, prin yt-dlp) sau un fișier din `media/uploads/`; Whisper cu timpi pe cuvânt; Claude (cheia ta) alege 5–10 momente de 15–60 s (amuzant, tensionat, citat bun), cu titlu și hook; tăiere 9:16 cu reîncadrare pe fața vorbitorului (detecție de față), subtitrări în 2–3 stiluri (cuvânt cu cuvânt, bloc, karaoke); fiecare moment devine un rând în `clips` (variante A/B/C) gata de aprobare și publicare. Gata când: un episod de test dă cel puțin 5 clipuri verticale bune. Atenție: doar conținut pentru care avem drept (materialele organizatorilor sau episoade proprii).

## Sâmbătă 18:00–22:00: publicare, cifre, documentare

- [x] **C1 (Cristian):** colectarea cifrelor la fiecare oră în `metrics`.
- [x] **C2 (Răzvan):** ecranul de cifre: vizualizări, utilizări ale sunetului, clicuri, cost pe clip.
- [ ] **C3 (Dennis):** documentarea: tema → fișa de referințe cu surse → aprobare → intră în scenariu.
- [ ] **C4 (Dennis):** bucla de învățare: cifrele clipurilor publicate intră în promptul următorului scenariu.
- [ ] **C5 (Iulian):** lotul de demo: brief-urile rulate, clipurile verificate, cele bune aprobate.

## Sâmbătă 22:00 – duminică 06:00

- [ ] **D1 (Dennis, Răzvan):** editare prin prompt: un text de modificare reface doar pasul atins.
- [ ] **D2 (Cristian):** export XML Final Cut Pro 7 din `timeline`, verificat că se deschide în Premiere. *(Scris și testat, citit corect de OpenTimelineIO; lipsește deschiderea într-un Premiere real, pe laptopul cuiva.)*
- [ ] **D3 (Dennis):** clipul-vedetă din `docs/04-hero-clip.md`, rulat prin sistem, cu storyboard-ul aprobat de noi. Nu l-am finalizat înainte: îl facem la eveniment, prin sistem, ceea ce e și dovada că sistemul merge.
- [ ] **D4 (Iulian):** al doilea brief: campania de bilete, rulat cap-coadă.

## Duminică 06:00–10:00

- [ ] **E1 (Dennis):** pitch-ul repetat de cel puțin 3 ori, cronometrat sub 4 minute.
- [x] **E2 (Răzvan):** video demo înregistrat, de rezervă. Făcut de Cristian, sâm 22:08: https://data.iosub.ro/neurotech-ai.mp4 (înlocuit duminică dimineața cu video-ul de prezentare de 1:20; înregistrarea de ecran de 2:37 se poate reface din sursă), sursa în `docs/video-demo/`.
- [ ] **E3 (Cristian):** repo cu acces de citire pentru juriu, link de prototip, lista tool-urilor AI și ce parte e făcută cu AI.
- [ ] **E4 (Iulian):** răspunsuri pregătite la întrebările probabile ale juriului (drepturi, acord, cost, cine îl folosește luni).

## Radarul viral (sâmbătă 16:55)

- [x] **T1 (Cristian):** `trends.scan` pe conturile urmărite, cu scor, fără migrare (16:56). De adăugat în `structure`: class, region, recipe.
- [ ] **T2 (Cristian):** Apify pe hashtag-uri și căutări, RO + internațional, ultimele 7 zile, baseline pe creator, scoruri. Gata = 50+ clipuri cu scor în tabelă.
- [ ] **T3 (Cristian):** clasificarea cu Claude pentru top 20, după regulile din `02-plan.md`, cu propuneri doar pentru „format” și „trend”. Gata = 3 propuneri vizibile pe pagina Trenduri.
- [x] **T4 (Răzvan):** pagina Trenduri: lista cu scor, clasă, regiune, sursă, plus butonul „Folosește în brief”.
- [ ] **T5 (Cristian):** a doua citire după 4–6 ore, pentru velocity. Dacă nu încape până la predare, intră la „pașii următori”.

## Mini-proiect: clipping curat (sâmbătă 17:15, cerut de Dennis)

Problema văzută de Dennis în aplicație: pagina Clipuri pare plină de dubluri (8 momente × 3 variante = 24 de carduri cu același titlu și caption), clipurile din emisiune poartă eticheta „Generat cu AI”, iar unele cadre cu două persoane sunt centrate între ele și nu încadrează pe nimeni.

- [x] **CC1 (Răzvan, `web/`): Clipuri pe proiecte.** Un episod de clipping = un proiect (card mare: miniatura episodului, titlul, „8 momente · 24 de variante”, starea). În proiect, **un card pe moment**, cu variantele ca pastile în card (Headline / Clean / Signature), nu carduri separate. Clipurile din pipeline (scripturi) rămân un card pe clip, cu variantele tot în card. Filtru: Toate / Clipping / Generate cu AI. Gata = pe pagina Clipuri nu mai apar două carduri cu același titlu.
- [x] **CC2 (Răzvan, `web/`):** eticheta „Generat cu AI” doar când `clips.ai_label` e true; la clipping afișăm „Editat cu AI”.
- [x] **CC3 (Cristian, `montage/`): încadrarea cu două persoane.** Niciodată crop centrat între două fețe. Reguli: (1) două fețe care nu încap amândouă în 9:16 → presetul Headline (banda 16:9 cu amândoi, titlu sus), implicit pentru emisiuni; (2) în presetele 9:16 pline, crop pe **vorbitorul activ** (diarizarea din transcriere + fața cea mai apropiată de el), fix pe segment, mutat doar când se schimbă vorbitorul (reguli în `14-editing-clipping.md`, secțiunea 3); (3) QA: dacă în cadrul final nu e nicio față întreagă, varianta se reface pe Headline. Gata = niciun cadru fără față în cele 24 de variante.
- [x] **CC4 (Cristian, `worker/`): variante diferite cu adevărat.** Variantele se numesc după preset, nu A/B/C, și au hook diferit (Claude scrie 2–3 hook-uri pe moment) și prim cadru diferit. `clips.ai_label = false` pentru clipping (filmare reală, doar editată).
- [x] **CC5 (Cristian):** refacerea celor 24 de variante ale episodului de test după CC3 și CC4; vechile rămân în storage, dar ies din listă (status `replaced`).
