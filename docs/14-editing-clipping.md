# Editing, clipping și radarul viral: brief pentru Cristian

Sâmbătă 12 decembrie, 17:05. Decizia lui Dennis: construim un sistem care funcționează pe bune, nu doar pentru eveniment. Regulile de editare vin din NeuroEdits, sistemul nostru de editare care rulează deja pentru clienți reali. Proprietar pe tot ce e aici: **Cristian** (`montage/`, `worker/`, `supabase/migrations/`). Răzvan face ecranele, iar Dennis pipeline-ul AI.

Ce ai deja și e bun: `clip-claude.ts` (alegerea momentelor cu schemă JSON), `snapMoments` pe cuvinte, crop pe mediana feței pe scenă, ducking, loudnorm în două treceri, `variants.ts`. Mai jos e doar ce lipsește sau ce se schimbă.

## 1. Cele trei module, un singur set de reguli

| Modul | Intrare | Ieșire | Job |
| --- | --- | --- | --- |
| **Radar viral** | hashtag-uri, căutări, conturi (RO + internațional) | `trends` cu scoruri și clasă | `trends.scan` |
| **Clipping** | episod de pe canalul lui Selly (link YouTube) sau upload | 5–15 clipuri verticale + variante | `clip.extract` → `clip.render` |
| **Montaj AI** | cadrele video ale pipeline-ului | clipul final | `montage.render` |

Toate trei folosesc aceleași reguli de editare (secțiunea 3) și aceleași preseturi (secțiunea 4).

## 2. Radarul viral (`trends.scan`): ce ai și ce adaugi

**Ce ai deja (16:56):** profilurile din `settings.trend_accounts`, prin yt-dlp, doar metadate, cu scorul 0–100 (viteză 40, outperformance 30, implicare 15, share și save 15) și sunetele comune. Contractul tău din `DECISIONS.md` rămâne. Fără migrare: tot ce e nou intră în `structure`.

**Ce adaugi:**
1. **Apify pentru ce nu merge cu yt-dlp:** `clockworks/tiktok-scraper` pe hashtag-uri și căutări din nișă, RO + internațional, ultimele 7 zile. Așa găsim trendurile întregului TikTok, nu doar pe lista urmărită. Tokenul stă în `worker/.env`.
2. **Baseline mai solid:** mediana pe ultimele 30 de clipuri ale fiecărui autor. Clipurile se compară doar la aceeași vârstă, iar cele sub 10 s se marchează (reluările umflă vizualizările). A doua citire după 4–6 ore dă viteza reală.
3. **Clasificare cu Claude** pe top 20 (transcriere + 3–4 cadre + cifre). Fără restricții pe date: decizia lui Dennis.
   - **personaj:** creatorul are mereu cifre mari (outlier mic). Ține de om; se notează, nu se propune.
   - **format:** outlier mare pe un cont obișnuit. Structura și hook-ul se refolosesc.
   - **trend:** același sunet sau aceeași structură la mai mulți creatori, în RO și afară, în aceeași săptămână.
   
   În `structure`: `class`, `region` și `recipe`, adică structura pe secunde (hook 0–2 s, corp, payoff), tipul de hook, sunetul și editarea folosită.
4. **Unde intră:**
   - în pagina Trenduri;
   - în brief-ul pipeline-ului (3 propuneri, doar format și trend);
   - **în clipping:** Claude primește formatele care merg acum și preferă momentele care se potrivesc cu ele.
5. **Limita de spus juriului:** watch time-ul și completion rate-ul nu se văd din exterior. Le avem doar pe conturile noastre, prin Blotato.

## 3. Regulile de editare NeuroEdits (măsurate, în prompturi și în cod)

**Tăieturi și ritm**
- Tăiem doar între fraze, niciodată în mijlocul unei fraze. Pauzele naturale de 0,2–0,4 s rămân.
- Un „ăăă” se scoate doar dacă are liniște de ambele părți. Dublele ratate se scot, rămâne ultima dublă bună. Vocea nu se accelerează niciodată.
- Prima tăietură vine la 0,6–1,0 s. Cadrele durează ~1,1–1,4 s, maximum ~2,8 s.
- Vorbitorul nu lipsește de pe ecran mai mult de ~3,5 s.
- Pe camera în mișcare (walk and talk, gimbal) nu tăiem pauze și nu facem zoom. Mișcarea se detectează automat, din fluxul optic al fundalului.

**Primele 3 secunde**
- Claude verifică dacă hook-ul dă un motiv clar de rămas. Dacă nu, mută la început cea mai puternică frază din moment, ca teaser de 1–2 s, apoi pornește clipul normal.
- În primele 2,5 s nu punem nimic peste gură.

**Subtitrări**
- Apar cu 2 cadre înainte de cuvânt, câte 1–3 cuvinte pe bucată, cu un singur aspect pe tot clipul.
- Nu stau niciodată peste fețe. Plasarea se face după față, cu suprapunere text–față măsurată (trebuie să fie 0).
- Rămân sub UI-ul aplicației: nimic deasupra y≈230 și coloana din dreapta liberă.
- Contrastul se măsoară sub fiecare subtitrare.

**Încadrare (head tracking)**
- Nu urmărim fața cadru cu cadru. Crop-ul e fix pe fiecare segment (mediana feței) și se mută doar pe tăieturi dure, niciodată la începutul unui zoom lin.
- Detectorul e YuNet, nu Haar. Netezire: interpolare, apoi mediană pe 9 cadre, apoi gaussian cu σ=4.
- Zoom: punch-in 1,20–1,32 pe ideile-cheie, zoom-out lin pe momentele emoționale.

**Sunet**
- Vocea: curățare (DeepFilterNet), EQ, compresie.
- Final: **−14 LUFS, vârf ≤ −1,5 dBTP** (acum ai −1, de schimbat).
- Muzica stă ~11 dB sub voce, cu ducking. Ultimul cuvânt nu se estompează.
- SFX doar pe mișcări vizibile, cu vârful aliniat pe momentul vizual. Fără whoosh pe fiecare tăietură, fără „laser”. La liste folosim fișiere variate.

**B-roll**
- Video e mai bun decât imagine. O imagine AI statică pusă ca B-roll e o eroare.
- Fiecare B-roll apare o singură dată pe clip.

**QA automat pe fișierul final** (dacă pică, se reface):
- re-transcrierea audio-ului final și comparația cuvânt cu cuvânt la fiecare tăietură (nu tăiem cuvinte);
- benzi de 10 cadre de fiecare parte a fiecărei tăieturi;
- vârfurile de diferență între cadre (peste 4,5× mediana și 3× media locală) care nu sunt tranziții voite;
- loudness și true peak pe fișierul livrat;
- față vs subtitrare în primele 2,5 s.

**Coperta:** cadrul cu cea mai bună expresie, extras **după** corecția de culoare. Titlul stă în zona liberă, fără să atingă fața.

## 4. Preseturile (le mapăm pe `subtitle_style` și `variants`)

Fonturile sunt Inter Tight 800 pentru text și Instrument Serif italic pentru cuvintele-cheie. Ambele au licență liberă (OFL); se instalează pe lab, în locul Noto Sans.

| Preset | Subtitrări | Restul | Merge cel mai bine la |
| --- | --- | --- | --- |
| **Signature** | cuvânt cu cuvânt, 1–4 cuvinte, Inter Tight 800, 76 px, alb; cuvintele-cheie în Instrument Serif italic, 98 px, #8DBBF6 | punch-in pe idei, grafică deasupra capului (y≈140–470), SFX variate, muzică cu drop pe hook | monolog, explicații |
| **Clean** | fraze de 2–6 cuvinte, karaoke (cuvântul rostit 100%, restul 50%), cuvintele-cheie subliniate cu #5A9CEE | zoom doar la început de propoziție, drift lent, 2–3 B-roll, whoosh foarte încet | orice, varianta sigură |
| **Headline** (letterbox) | banda de jos goală sau subtitrări scurte | video 16:9 centrat pe negru; sus un singur titlu-hook de 2–3 rânduri, scris de Claude (cea mai tare afirmație din clip); fără zoom, fără SFX | **podcast, emisiune, doi oameni, clipuri orizontale: deci episoadele lui Selly** |
| **Split** | 1–3 cuvinte, MAJUSCULE, contur negru, pe linia dintre jumătăți (y≈960), cuvintele-cheie galbene #FFD84D | sus B-roll sau reacție, jos vorbitorul | reacții, explicații cu imagini |

Corespondența cu ce ai: `word` = Signature, `karaoke` = Clean, `block` = Headline. Split e nou.

## 5. Clipping din episoadele lui Selly (`clip.extract` → `clip.render`)

1. **Intrare:** linkul episodului de pe canalul lui Selly (acord dat), descărcat cu yt-dlp, sau upload.
2. **Transcriere:** ElevenLabs Scribe (cel mai bun pe română, cu nume proprii), cu Whisper ca rezervă. Vorbitorii se separă (diarizare), ca să știm pe cine încadrăm.
3. **Alegerea momentelor** (`clip-claude.ts`, ce adaugi în prompt):
   - formatele din radar care merg acum, plus regula „primele 3 secunde”;
   - fiecare moment are sens de sine stătător, începe pe o frază care agață și se termină pe un payoff;
   - Claude poate lipi două bucăți din același episod pe aceeași temă (tăietura cade tot între fraze);
   - câmp nou `class`: amuzant / tensiune / citat / revelație / reacție.
4. **Editare:** implicit Headline (emisiune cu doi oameni). Monologurile lui Selly merg pe Signature sau Clean. Crop pe vorbitorul activ (diarizare + față), fix pe segment, mutat doar la schimbarea vorbitorului.
5. **Variante pentru testare:** 2–3 pe clip, cu alt hook, alt prim cadru și alt preset (`variants.ts`). Clipul câștigător după 24–48 de ore dă stilul permanent pentru canal.
6. **Aprobare în aplicație, apoi publicare prin Blotato:**
   - Instagram ca Trial Reels (`trial.graduationStrategy: SS_PERFORMANCE`);
   - TikTok privat la test.
   
   Cifrele revin în `metrics` și închid bucla cu radarul.

## 6. Montajul clipurilor AI (pipeline-ul lui Dennis)

Aceleași reguli. Diferențe:
- Clipurile generate cu AI păstrează eticheta AI. E și regula platformelor, nu doar a evenimentului.
- Subtitrările vin din replicile storyboard-ului; textul pe ecran apare doar pe hook și pe final.
- Clipul-vedetă care se generează acum (scriptul `e0ab45e0`, 8 cadre, Seedance cu sunet nativ, ploaie pe cadrele 5–7) se montează pe Clean, fără SFX peste sunetul nativ, cu muzica organizatorilor la −11 dB și drop pe cadrul 7.

## 7. Ordinea până la predare (îngheț 18:30, predare 20:00)

1. Clipping cap-coadă pe un episod Selly: 5 clipuri Headline + 1 variantă Clean, publicate privat. **Ăsta e demo-ul.**
2. Loudness −1,5 dBTP, fonturile Inter Tight și Instrument Serif, subtitrările fără fețe, testul primelor 3 secunde în prompt.
3. Radarul: o scanare RO + internațional, scoruri, clasificare top 20, 3 propuneri pe pagina Trenduri.
4. Dacă mai e timp: QA-ul automat pe tăieturi și a doua citire pentru velocity.

Fiecare pas: commit mic, plus o linie în `STATUS.md` (regula de aur).
