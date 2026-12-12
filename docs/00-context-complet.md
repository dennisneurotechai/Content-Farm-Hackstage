# HackStage 2026: contextul complet al echipei Neurotech AI

Document de pornire pentru orice chat nou despre HackStage. Rezumă tot ce s-a decis până sâmbătă, 12 decembrie, 06:40. Sursa de adevăr pentru cod e repo-ul `content-farm` (fișierul `CLAUDE.md` și folderul `docs/`). Ce se decide după ora asta se scrie în `docs/DECISIONS.md` din repo.

## 1. Rezultatul pe care îl urmărim

Să câștigăm HackStage (10.000 €) cu un prototip care merge live, cap-coadă, în fața juriului:

- un **brief** (artist sau festival, scop, link de bilet) devine, automat, **clipuri verticale ultrarealiste** cu personaje consistente, voce în română și muzică;
- omul **aprobă și editează** (prin prompt sau în Premiere Pro);
- clipurile se **publică** pe un cont de test și au **cifre reale** (vizualizări, utilizări ale sunetului, clicuri spre bilet) până duminică dimineață;
- finalul demo-ului: **clipul-vedetă** „evadarea spre Beach, Please!”, făcut de sistem, la nivelul reel-ului AI cu Pablo Escobar postat de Selly.

Mesajul către juriu: fiecare pas se poate face și azi de mână, cu tool-uri separate. Noi le legăm într-un singur flux, de la avatar la postare, automat, mai repede și mult mai ieftin, cu omul care aprobă tot.

## 2. Evenimentul

- **Organizatori:** Global Records, Selly, Beach, Please!, Nibiru. hackstage.ai, regulament la hackstage.ai/rules.
- **Loc:** HALO Events Center, Bulevardul Expoziției (lângă Romexpo), București. Check-in sâmbătă de la 08:00. Tichetul echipei: HS-MJR84W, 4 locuri confirmate.
- **Construcție:** sâmbătă 10:00 → duminică 10:00. Predare duminică la 10:00 (link la prototip, repo cu acces de citire pentru juriu, lista tool-urilor AI și ce parte e făcută cu AI). Demo de la 11:00: maximum 4 minute plus 3 de întrebări, doar pentru finaliștii aleși de echipa de evaluare care trece pe la mese.
- **Challenge:** „Jackpot”: conținut UGC automat pentru artiști și piesele lor (TikTok, Instagram). Campania de bilete pentru festival e al doilea caz.
- **Punctaj:** Impact 30%, Funcționalitate 25%, Originalitate 20%, Aplicabilitate 15%, Prezentare 10%. 12 jurați, note de la 1 la 4.

**Reguli care ne schimbă munca:**
- 5.2: doar cod scris la eveniment; ideile, planurile și cercetarea se pot aduce; bibliotecile open-source sunt permise.
- 9.1: fără muzică, imagini, voci, nume sau mărci ale altora, în afară de materialele organizatorilor.
- 9.2: chip sau voce reale generate cu AI doar pentru artiștii Global Records; conținutul AI se etichetează.
- 9.5: doar date fictive.
- 8.4: proiectul rămâne al nostru; organizatorul are 12 luni opțiunea de licență cu 1.000 €.

**Juriul:** poziția „Human First” a Global Records (acord, transparență, artistul decide). Măsoară TikTok în „uses”, nu doar vizualizări (Alex Coțofană). Durerea lor: promovarea moare la câteva zile după lansare. Bălașa, Iordache și Dan Oros investesc în echipe.

## 3. Sistemul: Content Farm

**Cei 11 pași:**
1. Avatar digital: din poze sau descriere → planșa personajului, fișa, vocea; aprobare de om.
2. Brief.
3. Trend: 3 formate care merg acum.
4. Documentare: fișa temei (ce recunoaște publicul, ce transformăm, ce evităm), aprobată.
5. Scenariu: storyboard pe cadre.
6. Imagini: primul cadru al fiecărei scene, cu planșa personajului ca referință.
7. Video și voce: sunet nativ din modelul video, apoi Voice Changer spre vocea avatarului.
8. Montaj și variante: subtitrări, muzică cu drop, alt hook, alt text, alt sunet.
9. Aprobare și editare: prin prompt, plus export XML Final Cut Pro 7 pentru Premiere.
10. Publicare prin modulul nostru: Instagram direct, cu eticheta AI; TikTok prin Blotato până la audit.
11. Cifre și învățare: ce a prins intră în următorul scenariu.

**Tehnic:**
- Interfața: React + Vite + TypeScript pe Cloudflare Pages.
- Baza de date: Supabase, eu-central-1, proiect nou creat la eveniment. Părțile comunică prin tabele: `avatars`, `briefs`, `trends`, `research_sheets`, `scripts`, `jobs`, `assets`, `clips`, `edits`, `posts`, `metrics` și bucket-ul `media`.
- Montajul: FFmpeg.
- AI:
  - **Claude API** pentru documentare și scenariu.
  - **Motorul nostru de imagini** (Z-Image Turbo pe Modal), rescris la eveniment în `engine/`, care ia joburile din `jobs`.
  - **ElevenLabs API** pentru video, voce și lip-sync, plus imagine ca rezervă. Video: pentru finale Kling 4, Seedance 2.5 sau Veo 3.1, ales în prima oră pe primul cadru cu replică în română; Veo 3.1 Fast sau Lite pentru ciorne; Sync Lipsync, OmniHuman. Voce: Voice Design, Voice Changer, clonare doar cu acord.
  - **Higgsfield** doar ca rezervă. fal.ai nu mai e în plan.

## 4. Echipa și cine ce deține

| Om | Rol | Folderul lui |
| --- | --- | --- |
| Dennis Borșos | Căpitan, AI și pitch | `pipeline/`, `engine/` |
| Cristian Iosub | Backend, infrastructură, securitate | `supabase/migrations/`, `montage/`, `publish/` |
| Răzvan Filote | Interfață și testare | `web/` |
| Iulian Stoia | Circulă printre mese: organizatori, materiale, juriu. Fără task-uri de cod | |

Execuția e la trei oameni: Dennis, Cristian, Răzvan. Împărțirea pe micro-sisteme: `docs/08-impartire.md`. Fiecare scrie doar în folderul lui. Contractele (tabelele) le schimbă doar Cristian, după anunț în `docs/DECISIONS.md`.

## 5. Task-urile, pe scurt

Lista completă, cu criteriile de „gata”, e în `docs/03-tasks.md` din repo.

- **08:00–10:00, fără cod:** întrebările către organizatori (Dennis, Iulian); cheile ElevenLabs, Anthropic și Modal (Dennis); proiectul Supabase gol (Cristian); proiectul Cloudflare (Răzvan); materialele organizatorilor (Iulian).
- **10:00–11:00, scheletul:**
  - S1 (Cristian): schema;
  - S2 (Răzvan): interfața online;
  - S3 (Dennis): primele apeluri la Claude și ElevenLabs, scrise în `jobs`;
  - S5 (Dennis): planșa primului personaj;
  - S6 (Dennis): `engine/` rescris;
  - S4 (Cristian): montajul de bază.
- **11:00–14:00:** brief → scenariu → imagini → video → montaj, automat. **Poarta de la 14:00:** primul clip cap-coadă.
- **14:00–18:00:** avatarul în aplicație, fișa de avatar pe motorul nostru (B1b), vocea hibridă, variantele, ecranele, publicarea. **Poarta de la 18:00:** cel puțin 3 clipuri publicate.
- **18:00–22:00:** cifre, documentare, bucla de învățare, lotul de demo.
- **Noaptea:** editare prin prompt, export Premiere, clipul-vedetă, al doilea brief.
- **Duminică 06:00–10:00:** îngheț la 07:00, pitch repetat, video de rezervă, predarea.

## 6. Clipul-vedetă

Evadare din închisoare care se termină la Beach, Please!: 30–40 de secunde, personaje fictive.
- **Referințe recunoscute, fără brandul serialului:** tatuajul cu planuri (aici, harta festivalului), toaleta desfăcută spre tunel, cocorul origami dintr-un bilet, macheta pe biroul gardianului, celule de beton în lumină rece.
- **Stil:** desaturat, teal și galben bolnăvicios; cămăși chambray albastru-deschis, geci bleumarin; plaja de la final în culori calde.
- **Storyboard:** 8 cadre, în `docs/04-hero-clip.md`. Logo-ul și piesa doar din materialele organizatorilor.

## 7. Ce am aflat înainte (testele de vineri)

- **Costuri prin ElevenLabs:** Kling 3 Pro ≈ 0,10 $/s, Veo 3.1 ≈ 0,24 $/s, o imagine Gemini 3 Pro ≈ 0,18 $. E mai ieftin decât direct de la sursă (Kling 0,168 $/s, Veo 0,40 $/s), iar creditele sunt deja plătite.
- **Motorul nostru:** 6,5 s pe imagine, câțiva cenți.
- **`aspect_ratio` 9:16** se trimite ca parametru: din prompt e ignorat.
- **Stilul** se numește explicit în prompt; promptul nu se publică.
- **Personaje consistente:** fiecare cadru pornește de la planșa personajului. Doar din text iese alt om de fiecare dată.
- **O față reală** cere 3–5 poze bune (sau 15–20 pentru un LoRA), nu una mică.
- **Fără avatar,** calitatea nu ajunge la nivelul cerut.
- **Netestate încă:** româna și buzele pe un clip cu avatar; varianta hibridă cu Voice Changer; Qwen-Image-Edit pentru fișa de avatar.

## 8. Cum lucrăm sincron

- **Repo-ul** GitHub privat `content-farm` (contul dennisneurotechai) e singura sursă de adevăr. Îl creează Dennis la 10:00, iar primul commit e pachetul de context.
- **Claude-ul fiecăruia:** fiecare lucrează cu Claude Code pe planul lui; Cristian are planul lui x20. La fiecare sesiune lipește promptul de start din `docs/00-start.md`.
- **Regula de aur:** orice schimbare se scrie în `docs/STATUS.md` în același commit; deciziile care îi ating pe alții merg și în `docs/DECISIONS.md`.
- **Ritmul:** commit cel puțin la 30 de minute; sincron de 5 minute la fiecare două ore; un blocaj de peste 20 de minute se anunță imediat.
- **Cheile:** le introduce doar Dennis, în dashboard-uri. Niciodată în repo sau în chat.

## 9. Demo-ul de 4 minute

| Minut | Ce arătăm |
| --- | --- |
| 0:00–0:30 | Problema |
| 0:30–2:30 | Live: avatar, brief, storyboard, clipuri, aprobare, publicare |
| 2:30–3:15 | Cifrele reale și costul pe clip, apoi clipul-vedetă |
| 3:15–3:45 | Controlul omului, eticheta AI, acordul |
| 3:45–4:00 | Cine îl folosește luni |

Fraze: „AI-ul face munca repetitivă. Artistul rămâne artist și aprobă tot.” „Nu vindem vizualizări. Facem ca oameni reali să folosească piesa și să ajungă la bilet.”

Plasa de siguranță: video demo înregistrat, lotul generat noaptea, hotspot.

## 10. Întrebări deschise (la check-in)

1. Avatarul lui Selly, cu acordul lui semnat la eveniment: e permis, dat fiind că 9.2 vorbește doar de artiști Global Records?
2. Fața și vocea unui membru al echipei, cu acord: e permis?
3. Ce materiale primim (piese, logo-uri, poze de artiști) și când?
4. Ce cont putem folosi pentru publicare?
5. Motorul nostru de imagini, rescris aici de la zero pe baza alegerilor de atunci: e în regulă?

## 11. Unde e totul

- **Repo `content-farm`:** `CLAUDE.md`, plus în `docs/`:
  - `00-start` (pornirea);
  - `01-context` (eveniment, juriu, reguli);
  - `02-plan` (pași, tabele, ore, demo);
  - `03-tasks` (task-urile);
  - `04-hero-clip` (clipul-vedetă);
  - `05-standard-neurotech` (standardul de lucru);
  - `06-descoperiri` (testele de vineri);
  - `07-motor-imagini` (motorul nostru);
  - `STATUS` și `DECISIONS`.
- **Documentul Claude** „HackStage: planul de construcție Content Farm”, cu diagramele.
- **Proiectul NeuroTech AI Agency:** copii ale fișierelor de mai sus (`claude/hackstage-*`), cercetarea despre juriu și call-urile din 28 noiembrie și 2 decembrie.

## 12. Regulile lui Dennis pentru orice Claude

- Răspunsuri în română, directe, scurte pentru telefon.
- Parolele și cheile le introduce Dennis, nu Claude.
- Ștergerile sau anulările doar cu confirmarea lui; nu se șterg postări publicate.
- Fața sau vocea unei persoane reale doar cu acord explicit (și, la HackStage, doar în limitele regulii 9.2).
- Fără piese de la terți descărcate.
- Mesajele gata de trimis: fără emoji.
