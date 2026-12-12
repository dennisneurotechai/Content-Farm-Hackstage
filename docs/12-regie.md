# Regia: regulile de director și de creative director pentru fiecare clip

Cerut de Dennis, sâmbătă 12 decembrie, 12:24. Creierul (`pipeline/`, Claude) aplică aceste reguli când scrie storyboard-ul și prompturile; montajul (`montage/`) le aplică la tăieturi și tranziții. Sursele sunt la final.

## 1. Principiul

Un model video pus să „facă ceva cinematic” scoate un clip plat și generic. Ce face diferența e să-l regizezi: fiecare cadru scris ca o fișă de cadru pentru operator, nu ca o descriere de atmosferă. O descriere de vibe nu e un cadru.

## 2. Fișa fiecărui cadru (în storyboard, câmp cu câmp)

Ordinea în prompt e fixă, pentru că modelele răspund mai bine când încep cu limbajul de cameră:

1. **Mărimea cadrului:** ECU (detaliu: ochi, mâini, tatuaj), CU (față), MCU (piept în sus), MS (talie în sus), cadru doi (two-shot), WS (tot corpul în spațiu), EWS (locul întreg).
2. **Subiectul și o singură acțiune:** o acțiune clară pe cadru. Mai multe acțiuni într-un clip de 5–8 s duc la tremur și deformări.
3. **Mișcarea camerei, una singură, legată de acțiune:** statică, push-in lent (apropiere), pull-out, tracking (urmărire), pan, tilt, handheld (din mână), crane. Mișcări suprapuse produc jitter; o direcție dominantă. Mișcarea are un capăt („…apoi se oprește”).
4. **Unghiul:** la nivelul ochilor (neutru), de jos (putere, amenințare), de sus (vulnerabilitate), olandez / înclinat (tensiune, rar), POV (subiectiv), peste umăr (în dialog).
5. **Obiectivul, cu motiv:** 24 mm (spațiu, viteză, perspectivă), 35 mm (energie naturală), 50 mm (perspectivă umană), 85 mm (compresie, intimitate), macro (textură, detaliu).
6. **Lumina:** sursele reale din scenă și raportul lumină-umbră (vezi `docs/11-realism.md`).
7. **Culoarea / grading-ul:** același pentru tot clipul (vezi „Limbajul vizual blocat”).
8. **Sunetul cadrului:** ambient sursă cu sursă, efecte, replicile.

## 3. Limbajul vizual blocat (o dată pe clip, nu pe cadru)

Înainte de cadre, creierul fixează pentru tot clipul: paleta, filmul / grading-ul, tipul de lumină, obiectivele permise, ritmul mișcărilor. Toate cadrele îl moștenesc. Așa clipul arată ca un singur film, nu ca 8 clipuri de la 8 operatori.

## 4. Gramatica cadrelor (cum se leagă între ele)

- **Stabilire, apoi apropiere:** o scenă nouă pornește de obicei dintr-un cadru larg care arată unde suntem, apoi coboară spre MS și CU. Când sari între mărimi, treci printr-o mărime intermediară (larg → mediu → aproape), nu direct de la larg la detaliu, decât intenționat (șoc).
- **Regula 180°:** în dialog, între două personaje e o axă invizibilă. Camera stă de o singură parte: cine e în stânga rămâne în stânga în toate cadrele. Dacă o traversăm, arătăm traversarea în cadru (camera se mișcă peste axă), altfel publicul crede că personajele și-au schimbat locurile.
- **Regula 30°:** între două cadre consecutive pe același subiect, unghiul se schimbă cu cel puțin 30° sau mărimea cadrului se schimbă clar. Altfel iese un jump cut neintenționat.
- **Shot / reverse shot:** dialogul se face alternând cadre peste umăr sau MCU pe fiecare personaj, respectând 180°; replicile importante primesc CU, reacțiile primesc cadre scurte.
- **Fiecare tăietură aduce informație nouă:** dacă un cadru nu spune ceva nou (o față, un detaliu, o reacție, un loc), nu intră.
- **Fiecare tăietură are un motiv:** o acțiune, o privire spre ceva din afara cadrului, un sunet, o replică, un beat al muzicii.
- **Privirea conduce tăietura:** personajul privește spre ceva → tăiem pe ce privește (eyeline match).
- **Continuitate:** aceleași haine, aceleași obiecte în mână, aceeași lumină și aceeași poziție între cadrele aceleiași scene. Planșa avatarului și cadrul-cheie de start garantează asta (vezi `docs/10-productie-video.md`).

## 5. Tăieturile și tranzițiile (în `montage/`)

| Tranziție | Ce face | Când o folosim |
| --- | --- | --- |
| Tăietură simplă (hard cut) | un cadru se termină, următorul începe | implicit, aproape tot timpul |
| Tăietură pe acțiune (cut on action) | tăiem în mijlocul unei mișcări și o continuăm în cadrul următor, din alt unghi | ușa care se deschide, saltul, mâna care întoarce șurubul: face montajul invizibil și dă viteză |
| Match cut | leagă două cadre prin aceeași formă, mișcare sau compoziție | tatuajul-hartă devine harta festivalului; cocorul de hârtie devine biletul; tunelul devine scena |
| J-cut | sunetul cadrului următor începe înaintea imaginii | anticipare: auzim marea / bass-ul festivalului înainte să ieșim din tunel |
| L-cut | sunetul cadrului anterior continuă peste cadrul nou | rămânem în emoție: replica „La mare.” se aude și peste cadrul cu toaleta desfăcută |
| Smash cut | trecere bruscă între două momente opuse, de obicei pe sunet | liniștea celulei → drop-ul piesei pe plajă |
| Jump cut | sare înainte în același cadru | doar intenționat, pentru ritm de vlog / UGC, niciodată din greșeală |
| Cutaway / insert | cadru scurt de detaliu în mijlocul scenei | ceasul care arată „4 minute”, mâna pe gratii, șurubul |

Fără fade-uri, wipe-uri sau efecte de tranziție decorative: în cinema tranziția e tăietura bine aleasă, nu efectul.

## 6. Ritmul pentru clipuri verticale (TikTok, Reels)

- **Primele 1–2 secunde decid.** Pe TikTok, privitorul hotărăște în aproximativ 1,5–1,7 s dacă rămâne. Primul cadru are deja mișcare și o întrebare (cârligul): fără intro lent, fără logo la început.
- **Structura:** cârlig (0–3 s), context (3–8 s), escaladare, plată (payoff), CTA. Promisiunea din cârlig se plătește în primele 10–15 secunde.
- **Ritmul tăieturilor:** pentru energie mare, un cadru nou la 1,5–3 secunde; pentru momente de emoție, un cadru ținut 3–5 secunde. Ritmul urmează muzica: tăieturile pe beat, drop-ul pe cadrul-cheie.
- **Durata:** 20–35 de secunde pentru completare maximă; mai lung doar dacă reține.
- **Text pe ecran și mișcare în primele 2 secunde** cresc reținerea; textul scurt, mare, în zona sigură (nu sub butoanele aplicației).
- **Bucla:** finalul se leagă vizual sau sonor de început, ca să se revadă.

## 7. Cum scrie creierul storyboard-ul (checklist automat)

Pentru fiecare clip, înainte să trimită ceva la generare, `pipeline/` verifică:
1. Limbajul vizual e blocat (paletă, film, obiective, lumină).
2. Primul cadru e cârligul, cu mișcare și cu o întrebare.
3. Fiecare cadru are fișa completă (mărime, o acțiune, o mișcare, unghi, obiectiv, lumină, sunet).
4. Mărimile alternează logic; nicio pereche consecutivă sub 30° pe același subiect.
5. Axa de 180° e respectată în dialog.
6. Fiecare tăietură are motivul notat și tipul (hard, pe acțiune, match, J, L, smash).
7. Drop-ul muzicii cade pe cadrul-cheie; ritmul tăieturilor urmează beat-ul.
8. Finalul plătește promisiunea din cârlig și are CTA-ul și eticheta AI.

## Surse

- Regula 180°, match on action, shot / reverse shot, regula 30°: Adobe, „What is the 180-degree rule”; Peter Donaldson, „Film Lexicon” (prin CUNY BMCC OpenLab); materiale de curs despre continuitate.
- Tipuri de tăieturi, J-cut / L-cut, match cut, smash cut: Vimeo Blog („Guide to film cuts”, „J-cuts vs L-cuts”), Artlist, Captions.ai, Storyblocks, Adorama.
- Prompting de regizor pentru modele video (mărime → mișcare → unghi → obiectiv → lumină → grading; o acțiune și o mișcare pe cadru; mișcările suprapuse produc jitter; limbajul vizual blocat o dată): invideo („Director-Level Prompting”), Figma („AI cinematography”), PixVerse, HighOnFilms (Seedance), Leonardo.ai (Kling), Luma.
- Realismul imaginilor (imperfecțiuni, lumină naturală, stil fotografic, nimic prea perfect): Cloudinary, Hedra, Luma, LensGo, PixelBin.
- Cârligul și ritmul pe TikTok / Reels: Opus Clip, MySocial, NestScale, Influencer Marketing Hub.
