# Rețeta standard de execuție (13 dec, 04:00)

Ce face sistemul, pas cu pas, când primește o idee și un avatar real (Selly). Fiecare regulă vine dintr-un test făcut azi-noapte; testul e trecut lângă ea.

## 1. Regia (Claude)

- Ideea devine storyboard: replici, cadre, cine apare, ce obiecte apar (`shot.props`), tipul cadrului (vorbit la cameră sau fără vorbit).
- Promptul de imagine rămâne **scurt**: trimite la referințe și descrie scena, lumina și camera. Nu descrie fața în cuvinte. Testul `ed/J` (prompt JSON cu geometria feței) a dat alt om.

## 2. Cadrul-cheie (Nano Banana Pro pe Kie)

- **Identitatea:** planșele avatarului (`sheet_detail`, `sheet_face`, `sheet_general`). Testul `ed/AV` a ieșit cel mai aproape de avatar; pozele de telefon au calitate prea slabă ca model.
- **Look-ul:** un cadru real din clipurile artistului (`LOOK_REF`): cameră de cinema, 50 mm, lumină moale, contrast blând. Texturile pielii nu se cer în prompt (testul cu ploaia și pori a ieșit HDR și fals).
- **Recuzita:** fiecare obiect din `shot.props` intră cu poza lui ca referință („reproduce exact, nu redesena”).

## 3. Video fără vorbit (Wan 3.0 pe Kie, 0,08 $/s)

- **Modul cu referințe:** cadrul-cheie + pozele reale ale artistului + portretul din planșă + obiectele. Testul `Selly_wan_referinte` (03:50) a ținut fața cel mai bine când se întoarce spre cameră. Cu doar primul cadru, fața se pierdea la întoarcere.
- **Promptul:** un moment real, mișcare simplă, viteză normală, fără slow-motion, cameră de cinema ținută ușor în mână.
- Seedance 2.5 (0,32 $/s) doar la `QUALITY=final`.

## 4. Cadru vorbit (vocea artistului)

- **Vocea:** Eleven v4 pe clona artistului (`avatars.voice_id`), cu tag-uri de ton puse de regizor. V3 sună urât pe clona lui Selly.
- **Imaginea care vorbește:** OmniHuman 1.5 pe Kie, la 1080 (0,95 $ pe 7,6 s).
- **De încercat la următorul brief:** imaginea pentru OmniHuman să fie frame-ul din clipul Wan cu referințe în care artistul se uită în cameră, nu cadrul-cheie de pe Nano Banana (acolo fața a semănat cel mai bine).

## 5. Montajul

- Tăieturile pe timpii reali ai replicilor (`timing.json`), fără încetiniri sub 0,85×, muzica cu drop pe cadrul ales, efectele sonore pe mișcări, logoul la final, -14 LUFS.
- Stilul de editing al artistului (`avatars.edit_style`, partea lui Cristian) e aplicat de regizor după tipul ideii: întreg la hype și anunțuri, doar captions, culoare și final la povești.

## Recuzita (biletul Beach, Please! și alte obiecte recurente)

- **Tabela `props`:** `id`, `name`, `description`, `image_url` (calea din bucket-ul `media`), `aliases`. A fost creată prin SQL la 04:00, cu RLS pentru `authenticated`.
- **Pe brief, `briefs.props uuid[]`:** obiectele alese pentru clip; dacă e gol, regizorul vede toată biblioteca.
- **Regizorul** primește lista (`recuzita`) și trece în `shot.props` obiectele vizibile în fiecare cadru.
- **Cadrul-cheie și video-ul** primesc automat poza fiecărui obiect ca referință.
- **Cristian:** ecranul de recuzită în aplicație (urci poza, scrii numele și o descriere scurtă) și alegerea obiectelor pe brief; migrația în `supabase/migrations/`.

## Continuitatea: fișa și inspectorul (13 dec, 06:40)

De ce se schimbau hainele, locul și mâinile: fiecare cadru-cheie era o generare separată, iar ținuta și decorul existau doar ca text scris de regizor, diferit de la un cadru la altul. Modelul video nu are nicio vină aici: Wan și Seedance animă ce primesc.

- **Fișa de continuitate.** Ținuta stă o singură dată în `characters[].look`, locurile (cel mult două) în `locations`, iar fiecare cadru are `location_id`. Sistemul le lipește în fiecare prompt (`continuity_text`); regizorul nu le mai rescrie.
- **Cadrul-mamă.** Primul cadru cu artistul se face singur și trece prin inspector. Restul pornesc din el: aceeași față și aceeași ținută peste tot, același loc doar pentru cadrele din locul lui.
- **Inspectorul** (`qc_keyframes`). Claude compară fiecare cadru cu cadrul-mamă, planșa și recuzita. Praguri: față 7, ținută 8, mâini 7, loc 7, obiect 7. Respins: o editare țintită («schimbă doar asta»), apoi o regenerare; după două încercări decide omul.
- **Video.** Doar din cadrul-cheie aprobat, cadre de 2,5–4 s, mișcare mică. Deriva feței crește cu secundele și cu mișcarea, deci tăiem înainte să apară.
- **De făcut după eveniment:** nota de față măsurată (similaritate InsightFace cu planșa, din `faceswap.py`), inspector și pe video (3 cadre din fiecare clip), LoRA pe avatar.
