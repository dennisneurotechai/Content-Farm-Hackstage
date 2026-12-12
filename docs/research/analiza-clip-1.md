# Analiza primului clip produs automat (scriptul a880b631, „Planul de pe piept”)

Sâmbătă 12 decembrie, 13:40. Clipul: `media/clips/0da21f85-3fbb-4fc6-a05f-00c0a5fc0263/A.mp4`, 23,4 s, 1080×1920, 7 cadre (tăieturi la 2,5 / 6,2 / 9,2 / 12,2 / 14,7 / 18,3 s). Ciornă: cadre-cheie Z-Image, video Veo 3.1 Fast 720p, montaj M2b, fără muzică.

## Ce merge
- Cârligul: în prima secundă cămașa se rupe și se vede harta tatuată; replica intră imediat.
- Lumina și textura arată fotografic: neon pâlpâitor, granulație, piele reală, nimic „randat”.
- Gramatica de regie se vede: spațiu → detaliu, J-cut pe cadrul 5 (basul intră înainte), smash pe cadrul 6 (liniște, apoi festivalul), bucla cu a doua hartă tatuată pe final.

## Ce trebuie reparat, pe ordinea impactului

| # | Problema | Unde | Cine | Reparația |
| --- | --- | --- | --- | --- |
| 1 | **Personajele nu sunt aceleași.** Deținutul are altă față în fiecare cadru; colegul din cadrul 2 nu e cel din cadrul 7; cămașa trece din albastru în gri și alb | toate | Dennis | Fișa de personaj automată: din `characters[].look` motorul face un portret de referință, apoi toate cadrele-cheie trec pe Qwen-Image-Edit cu portretul ca referință. Până atunci, aspectul fix copiat cuvânt cu cuvânt în fiecare prompt (făcut) |
| 2 | **Sunetul e prea încet și inegal:** clipul are -23,2 LUFS integrat (TikTok și Reels sună bine pe la -14), cadrele 3–5 stau la -29…-43 LUFS, aproape liniște | 6–15 s | Cristian | Normalizare la -14 LUFS, compresie pe dialog, pat de ambient continuu sub fiecare scenă (room tone) ca să nu existe găuri |
| 3 | **Lipsește muzica**, deci și drop-ul | tot | Iulian | Piesele organizatorilor în `media/music/` |
| 4 | **Eticheta AI apare de două ori** pe primul cadru (textul generat o conținea) | 0–2,5 s | Dennis | Reparat: textul generat nu mai conține eticheta și nici emoji |
| 5 | **Textul de sus acoperă fața** (cadrul 1: fruntea; cadrul 7: capul colegului) | 0–2,5, 18–23 s | Cristian | Textul se pune în zona fără față: detecție de față pe cadru și plasare sus sau jos, în zona sigură |
| 6 | **Subtitrările lipesc replici de la vorbitori diferiți** pe un rând („La mare? Noaptea? Exact noaptea.”) și au până la 3 rânduri pe final | 2,5–6, 18–23 s | Cristian + Dennis | Subtitrări sincronizate pe vorbire (transcriere pe lab, cu timpi pe cuvânt), cel mult 2 rânduri, o replică pe rând; în storyboard un singur vorbitor pe cadru (făcut) |
| 7 | **Lanterna frontală arde cadrul în alb** aproape 2 secunde | 10–11,5 s | Dennis + Cristian | În prompt: nicio lumină spre obiectiv (făcut). La montaj: cadrele arse (luminanță medie peste prag) se taie automat |
| 8 | **Acțiunea din cadrul 6 nu se citește:** iese din mulțime și se apleacă, pare că îi e rău, în loc să „iasă din nisip” | 14,7–18,3 s | Dennis | În prompt: acțiune clară, citibilă într-o secundă (făcut); pe final, Seedance pentru acțiuni grele |
| 9 | **Finalul se termină pe pieptul tăiat**, fără fața colegului și fără card de CTA | 20–23,4 s | Dennis + Cristian | Ultimul cadru se oprește pe față (făcut în prompt); montajul adaugă un card final scurt cu CTA și link (1–1,5 s), legat vizual de primul cadru pentru buclă |
| 10 | Ciornă: 720p, Veo Fast | tot | Dennis | Clipul bun pe `QUALITY=final` |

Nu am putut verifica automat replicile rostite (transcrierea locală nu are acces la modelul de recunoaștere); de verificat pe lab, unde Cristian poate rula transcrierea.
