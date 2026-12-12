# Împărțirea: 8 micro-sisteme, 3 oameni

Execuția e la trei oameni: Dennis, Cristian, Răzvan. Iulian circulă printre mese (organizatori, materiale, juriu) și nu are task-uri de cod.

Fiecare micro-sistem are un singur proprietar, un folder și un „gata când”. Micro-sistemele vorbesc doar prin tabelele Supabase (`docs/02-plan.md`).

## Cristian: fundația și ieșirea (`supabase/`, `montage/`, `publish/`, VPS-ul lui)

**M1. Datele și coada de joburi**
- 10:00–11:00: schema completă din `docs/02-plan.md` și bucket-ul `media`; workerul pe VPS care ia joburile `queued`, le rulează, scrie statusul și costul.
- Gata când: un job pus din SQL trece singur din `queued` în `done`.

**M2. Montajul**
- 11:00–14:00: video, voce și muzica unui script → MP4 vertical 1080×1920 în `clips`, cu `timeline` completat.
- 14:00–18:00: subtitrări din replici, drop-ul muzicii pe cadrul ales, eticheta AI, variantele (alt hook, alt text, alt sunet).
- Noaptea: export XML Final Cut Pro 7 pentru Premiere.

**M3. Publicarea și cifrele**
- 14:00–18:00: Instagram prin API cu `is_ai_generated`; TikTok prin Blotato; link urmărit spre bilet.
- Seara: cifrele la fiecare oră în `metrics`.

## Răzvan: tot ce se vede (Claude Design, apoi `web/`)

**M4. Designul, înainte de cod**
- 10:00–11:15: proiect Claude Design în organizația Neurotech, partajat cu Dennis. Ecranele, în ordinea demo-ului: Avatare (crearea ghidată din `docs/09-avatar.md`: lista de poze de făcut, pachetul de planșe cu aprobare pe fiecare, vocea, acordul), distribuția „+ Avatar” cu rol și prezență în Brief, Brief nou, Storyboard (aprobare pe cadre), Clipuri (player, aprobă / respinge, modificare prin text, export Premiere), Cifre. Desktop pentru demo; pe mobil doar ecranul de aprobare.
- 11:15: Dennis aprobă designul.
- Capturile ecranelor aprobate intră în repo, în `docs/design/`, ca să le vadă și Claude-ul lui Cristian (nu e în organizație).

**M5. Interfața**
- 10:00–10:30: proiectul gol online pe Cloudflare Pages, conectat la Supabase.
- 11:15–14:00: ecranele Brief și Clipuri (formularul care pornește jobul, galeria cu statusul). Obligatoriu pentru poarta de la 14:00.
- 14:00–18:00: Avatare și Storyboard cu aprobare.
- Seara: Cifre și modificarea prin text.

## Dennis: creierul și producția (`pipeline/`, `engine/`)

**M6. Creierul creativ (Claude API)**
- **Pasul 0, interpretarea briefului (decis 10:30):** omul scrie ideea cum îi vine, fără prompt engineering („un clip cu Selly care evadează și ajunge la Beach, Please!”). Un model puternic (Claude Opus 5.5) înțelege ce vrea să obțină și o transformă într-un brief creativ complet: scopul, publicul, tonul, structura, cadrele, distribuția, referințele de rol, momentul muzicii, CTA-ul. Pune o întrebare doar dacă lipsește ceva esențial. Omul doar aprobă sau corectează în cuvinte simple. Prompturile tehnice pentru imagine și video le scrie tot sistemul, din brief-ul aprobat; omul nu le vede.
- 11:00–14:00: brief aprobat → storyboard în formatul din plan, salvat în `scripts`.
- Seara: documentarea temei și bucla de învățare din cifre.

**M7. Producția vizuală**
- 10:05–11:00: primele apeluri ElevenLabs scrise în `jobs`; `engine/` rescris pe Modal (`docs/07-motor-imagini.md`); planșa primului personaj.
- ~11:00: testul de model: același cadru cu replică în română pe Kling 4, Seedance 2.5, Veo 3.1. Decizia în `docs/DECISIONS.md`.
- 11:00–14:00: storyboard → imagine pe cadru (cu planșa ca referință) → video cu voce, în `assets`.

**M8. Avatarul și vocea** (specificația: `docs/09-avatar.md`)
- Prioritate: Qwen-Image-Edit-2511 în `engine/`, ca planșele să se facă pe GPU-ul nostru din poze reale.
- 14:00–18:00: pachetul avatarului (planșă generală + față + expresii + mâini + detalii + ținute), vocea, varianta hibridă cu Voice Changer; distribuția din brief intră în scenariu.
- Plus: pitch-ul și clipul-vedetă, noaptea.

Dacă Dennis rămâne în urmă la sincronul de la 12:00, M8 (fluxul de avatar în aplicație) trece la Răzvan.

## Predările între oameni

| De la | Către | Ce | Unde |
| --- | --- | --- | --- |
| Răzvan (formular) | Dennis | brief nou | `briefs` |
| Dennis | Răzvan | storyboard de aprobat | `scripts` |
| Dennis | Cristian | cadre video, voci | `assets` |
| Cristian | Răzvan | clip montat de aprobat | `clips` |
| Răzvan (aprobare) | Cristian | clip de publicat | `clips.status = approved` |
| Cristian | Răzvan, Dennis | cifre | `metrics` |

## Porțile

- 14:00: un clip pornit din formular și ieșit montat, fără intervenție de mână.
- 18:00: cel puțin 3 clipuri publicate pe contul de test.
- Duminică 07:00: îngheț. 10:00: predare.
