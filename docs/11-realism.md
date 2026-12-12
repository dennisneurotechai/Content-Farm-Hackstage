# Realismul: arma noastră

Decis de Dennis, sâmbătă 12 decembrie, 12:17: tot ce generăm trebuie să arate ca filmat sau fotografiat în realitate, cu aerul „plin”: lumină, atmosferă, materiale, defecte de aparat. Problema nu e modelul, e promptul. Fiecare aspect se stabilește explicit.

## Rețeta promptului (o aplică `pipeline/` automat; omul scrie liber)

Promptul de imagine sau de cadru se construiește din 9 blocuri, în ordinea asta, toate obligatorii:

| Bloc | Ce stabilește | Exemplu |
| --- | --- | --- |
| 1. Aparatul | Corp, obiectiv, diafragmă, ISO, timp de expunere, cum e ținut | „Raw unedited photo from a Sony A7 IV, Sigma 35mm f/1.4 at f/2, ISO 6400, 1/50s, handheld, vertical frame” |
| 2. Subiectul și acțiunea | Cine, vârstă, poziție, ce face, expresia | „A 32-year-old man… sits hunched on the lower steel bunk… staring at the floor, lips slightly parted” |
| 3. Ținuta, cu uzură | Haine reale, purtate, pete, cute, scame | „faded chambray shirt, sleeves rolled, collar frayed, a small coffee stain” |
| 4. Lumina, sursă cu sursă | Fiecare sursă: tip, temperatură, direcție, defecte; umbrele pe față | „caged fluorescent tube, 4000K, sick green cast, one end flickering; hard top light carving eye sockets; cold blue spill from the corridor; faint orange exit sign” |
| 5. Atmosfera | Aerul: umiditate, praf, fum, abur, particule în lumină, adâncime pierdută în ceață | „stale humid air, fine dust and smoke haze hanging in the light, visible particles in the beam, condensation on the wall” |
| 6. Texturile | Piele (pori, sebum, cicatrici, transpirație), materiale (vopsea cojită, rugină, murdărie, obiecte uzate) | „skin with pores, oily T-zone, acne scars, sweat on the temples; chipped teal paint, rust bleeding from bolts, a dented aluminium cup” |
| 7. Defectele de aparat | Zgomot în umbre, focus imperfect, aberație cromatică, vinietare, lumini arse | „luminance noise in the shadows, slight focus miss, mild chromatic aberration, natural vignetting, highlights clipped on the tube” |
| 8. Culoarea | Filmul sau grading-ul, cu abaterile lui | „Kodak Vision3 500T pushed one stop, muted greens and teals, skin a little sallow” |
| 9. Ce nu e | Interdicțiile care scot aspectul de randare | „Documentary photojournalism, real moment, not posed. Not a render, not CGI, not 3D, not an illustration, no plastic skin, no perfect symmetry” |

Reguli:
- **Lumina nu e niciodată perfectă** (Dennis, 12:24): nimic nu cade „frumos” peste tot. Lumină inegală, zone arse și zone moarte, tuburi stinse sau care pâlpâie, contre murdare, reflexii accidentale, umbre dure care taie fața. Lumina perfect distribuită e semnul principal de AI.
- **Nu** „cinematic film still in the style of…”: duce la aspect de randare. Stilul unei referințe (serial, film) se traduce în elemente concrete: paletă, haine, locuri, lumină.
- **Nimic perfect:** fiecare suprafață are uzură, fiecare lumină are un defect, fiecare piele are textură.
- **Lumina e motivată:** fiecare sursă există în scenă (tub, fereastră, semn de ieșire, lanternă), nu „lumină frumoasă” de nicăieri.
- **Pentru video** se adaugă: mișcarea camerei ținute în mână, respirația cadrului, sunetul ambiental sursă cu sursă (pași pe pasarelă metalică, picurat, bâzâitul tubului), apoi replicile.

## Finisajul fotografic (motorul nostru, automat)

După generare, `engine/` aplică pe fiecare imagine (`photo_finish` în `engine/app.py`):
- o mică pierdere de claritate, ca la un obiectiv real deschis;
- aberație cromatică ușoară spre margini;
- vinietare naturală;
- granulație de film, mai puternică în umbre, plus puțin zgomot de culoare;
- compresie JPEG reală.

Planșele de avatar rămân curate (sunt referință); cadrele-cheie și imaginile finale primesc finisajul. Se reglează din job: `input.finish` între 0 (fără) și 1 (implicit).

## Testele

| Fișier în `media/engine/test/` | Prompt | Verdict |
| --- | --- | --- |
| `coridor.jpg` | „cinematic film still in the style of…” | arată a desen (Dennis) |
| `detinut_realist_b.jpg`, `coridor_realist_a.jpg` | foto simplu | mult mai bun, încă puțin a randare (Dennis) |
| `detinut_realist_v2.jpg`, `coridor_realist_v2.jpg` | rețeta cu 9 blocuri | de judecat; urmează și cu finisajul foto |
