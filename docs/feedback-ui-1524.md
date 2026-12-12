# Feedback pe interfață, Dennis, sâmbătă 12 decembrie, 15:24

Pentru Răzvan. Se aplică pe toate ecranele, pe mobil și pe desktop, după `docs/05-standard-neurotech.md`. Corecturile mici din artifactul de design le facem la final.

## Peste tot
1. **Bara de sus fixă:** „Content Farm”, clopoțelul și avatarul de profil nu se derulează cu pagina (sticky, liquid glass la scroll).
2. **„Content Farm” în SF Pro**, weight 600, tracking ușor negativ (literele puțin mai strânse), ca la noi de obicei.
3. **Butonul de profil din dreapta sus** e cerc perfect, nu pastilă deformată.
4. **Fără descrieri sub titlurile paginilor.** Doar titlul.
5. **Butonul „+ …” pe același rând cu titlul, în dreapta** (ex. „Avatare” … „+ Avatar”).
6. **Zero scroll lateral pe mobil.** Filtrele (Toate / De aprobat / Respinse / Eșuate etc.) nu ies din ecran: dacă nu încap pe un rând, devin o iconiță de filtru cu dropdown. Tabelele late (Joburi) devin listă de carduri pe mobil, cu detaliile într-o pagină secundară.
7. **Căutarea pe toată lățimea**, sub titlu.
8. **Fără texte care se rup pe două rânduri unde nu trebuie**, mai ales în ecranul clipului: titluri, statusuri și etichete pe un rând (trunchiere cu „…” unde e nevoie).
9. Meniul de jos rămâne cum e: îi place.

## Avatare
10. **Cardul de avatar redesenat, cu poza de profil** (din `avatars.sheet_url`, portretul generat) în loc de inițiale. Eticheta „Persoană reală” nu mai iese din card.
11. **Pagina avatarului** arată pozele sursă și toate planșele (`avatar_assets`: `source_photo`, `sheet_detail` = portret, `sheet_face`, `sheet_general`, `sheet_expressions`), mari, cu deschidere pe tot ecranul.
12. **Bug: pagina „Acordul” iese albă.** La fel filtrul din pagina asemănătoare. De reparat (probabil `consent` e JSON cu alte câmpuri decât așteaptă ecranul: `cine`, `cum`, `data`, `ce_e_permis`, `pana_cand`, `regula`).

## Brief-uri și clipuri
13. **Informațiile din brief redesenate** să fie eficiente: subiect, obiectiv, distribuție (poze rotunde + rol), statusul și costul. Restul într-o pagină secundară.
14. **Ecranul de producție al unui brief = un storyline vizual pe pași:** Storyboard (aprobat) → Cadre-cheie (miniaturi) → Video pe cadru → Montaj final → Publicare. Fiecare pas cu starea lui, imaginile / clipurile lui și costul.
15. **Ecranul clipului**: textul și informațiile reașezate, fără rânduri rupte.

## Pagini noi (de desenat întâi în Claude Design)
16. **Trenduri / Internet Intelligence:** ce prinde acum pe TikTok și Reels (sunete, formate, hook-uri), cu sursa.
17. **Clipping din emisiuni:** link YouTube sau upload de episod → momentele bune → clipuri verticale în mai multe stiluri → aprobare → publicare (vezi `docs/02-plan.md`).
18. **Scurtmetraj AI:** brief → storyboard lung → producție pe scene.
19. **Setări:** de desenat complet.
