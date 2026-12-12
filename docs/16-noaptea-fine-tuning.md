# Noaptea de fine-tuning: 12 dec, 22:45 → 13 dec, 10:00

Ținta e ca până dimineață sistemul să facă singur, din aplicație, ce am făcut azi „de mână” pentru clipul-vedetă: alegi avatarul (Selly), scrii ideea, iar sistemul livrează un clip montat ca la un editor bun, în stilul artistului.

Bugetul: doar ElevenLabs, pe contul lui Cristian. Higgsfield nu se mai încarcă.

## 1. Fluxul „voiceover”, cap-coadă din aplicație (Dennis, `pipeline/`)

Ce a mers la clipul-vedetă devine format standard. Brief-ul primește formatul `voiceover`, pe lângă dialog.

| Pas | Ce face | Unde |
| --- | --- | --- |
| Regia | Claude scrie replicile voiceover-ului, cadrele fără dialog sub fiecare replică, unghiul, mișcarea și drop-ul muzicii | `pipeline/app.py`, scriptul `voiceover` |
| Cadre-cheie | Editare pe pozele reale ale artistului (fața rămâne pixel cu pixel, se schimbă doar decorul și hainele). Cadrele fără artist merg pe Z-Image | `keyframe.pro`, cu prompturi `Edit this real photo…` |
| Video | Kling 4 prin ElevenLabs (≈ 0,14 $/s), cu viteză reală, cameră din mână și fără slow-motion. Seedance intră automat dacă ElevenLabs îl deblochează | routerul `QUALITY=seedance` |
| Vocea | Regizorul de voce: momente pe emoții, tag-uri Eleven v3, 2 variante, alegere prin transcriere, pauze strânse, `timing.json` | `pipeline/voice.py` → job nou `voice.vo` |
| Muzica | Eleven Music, instrumental cu drop-ul la secunda cadrului de festival (doar pentru demo; la publicare, muzica organizatorilor) | job nou `music.generate` |
| Montajul | Tăieturi pe timpii reali ai replicilor, fără încetiniri sub 0,85×, SFX pe mișcări, logo la final, -14 LUFS | `pipeline/montage_vo.py` pe Modal → `clips` |

Fiecare pas se vede în aplicație pe pagina brief-ului, ca acum.

**Vocea pe contul lui Cristian:** clona lui Selly e pe contul lui Dennis (`yEQYjsT1KzyD3VNSiOVX`). Pe cheia lui Cristian trebuie refăcută o dată, cu `voice.py --mode clone`, iar id-ul nou se salvează pe avatar (`avatars.voice_id`).

## 2. Stilul de editing al artistului (Cristian, `worker/`, `montage/`)

Fiecare avatar primește un **stil de editing**, învățat din reel-urile reale ale artistului și ale brandului. Clipurile lui se montează automat în stilul ăsta.

**Sursele:** reel-urile de Instagram de la Beach, Please!, Nibiru și Selly. Le aducem cu Apify (`apify/instagram-reel-scraper`), doar metadatele și fișierele video publice.

**Ce măsurăm pe fiecare reel:**
- **Ritmul:** durata medie a cadrelor (`ffmpeg scdet`), câte tăieturi cad pe beat (beat tracking pe audio), primul cut.
- **Tranzițiile:** cut sec, whip pan, zoom-in, flash alb, glitch, match cut. Le recunoaște Claude, din 3 cadre luate în jurul fiecărei tăieturi.
- **Efectele sonore:** whoosh, riser, impact, scratch, record stop. Le recunoaște Claude din spectrul din jurul tăieturilor; ElevenLabs SFX le recreează după descriere.
- **Captions:** fontul (familia apropiată), mărimea, poziția, culoarea, contur sau cutie, cuvânt cu cuvânt sau pe frază, animația, emoji da sau nu. Claude le citește din cadre.
- **Culoarea:** contrast, saturație, temperatură, grain. Aproximăm un LUT simplu (`eq` + `colorbalance`).
- **Hook-ul:** ce se întâmplă în primele 1,5 s (text mare, zoom, sunet).
- **Final și CTA:** logo, card, text.

**Rezultatul:** un JSON `edit_style` pe avatar (coloană nouă `avatars.edit_style jsonb`; migrația o face Cristian), de forma:

```json
{
  "source_reels": 40,
  "cut_avg_s": 1.4, "cuts_on_beat": 0.7, "first_cut_s": 0.8,
  "transitions": {"cut": 0.6, "whip": 0.15, "zoom_in": 0.15, "flash": 0.1},
  "sfx": ["whoosh_short", "impact_low", "riser_1s"],
  "captions": {"font": "Inter ExtraBold", "size": 64, "position": "lower_third", "case": "upper",
               "style": "word_by_word", "box": false, "outline": 6, "highlight": "#FFE14D"},
  "color": {"contrast": 1.08, "saturation": 1.12, "temperature": "warm", "grain": 0.04},
  "hook": "zoom + text mare în 0,5 s",
  "ending": "logo + CTA bilete"
}
```

`montage_vo.py` (Dennis) și presetele NeuroEdits din `montage/` (Cristian) citesc `edit_style` dacă există. Dacă nu există, folosesc presetul implicit.

**În aplicație (Răzvan):** pe fișa avatarului apare secțiunea „Stilul de editing”, cu 3–4 cifre (ritm, tranziții, captions) și reel-urile din care a fost învățat.

## Împărțirea pe doi (Răzvan a plecat, 22:40; refăcută la 22:46)

Lucrăm pe aceeași țintă: un brief scris în aplicație iese clip bun, în stilul artistului. Cristian se ocupă de cum **sună și curge** clipul, Dennis de cum **arată** și de creierul care îl produce singur. Se întâlnesc în două locuri: vocea gata, cu `timing.json`, și `edit_style` pe avatar.

| | Dennis (cu Claude) | Cristian (cu Claude) |
| --- | --- | --- |
| Partea | Fluxul cap-coadă din aplicație: regia vizuală, cadrele-cheie cu fața reală, video, controlul automat al calității (fața, mișcarea, fizica), muzica cu drop, orchestrarea joburilor până la `clips` | **Vocea** (reclonarea curată a lui Selly pe contul în uz, regizorul de voce, tag-urile v3, `timing.json`) și **stilul de editing** (reel-uri → `edit_style` → montaj și clipping) |
| Fișiere | `pipeline/app.py`, `engine/` | `pipeline/voice.py` (preluat de la Dennis la 22:46), `pipeline/montage_vo.py` (împreună: Cristian adaugă `edit_style`), `worker/`, `montage/`, `publish/`, `supabase/migrations/` |
| `web/` (Răzvan lipsește) | Formularul de brief: formatul „voiceover” și avatarul | Fișa avatarului: vocea și „Stilul de editing” |
| Contractul | Cere vocea printr-un job `voice.vo` (input: replicile, contextul, `avatar_id`; output: `vo.mp3`, `timing.json`, `regie_voce.json`) | Livrează jobul `voice.vo`, care rulează `voice.py direct` pe vocea din `avatars.voice_id` |

**Testul de modele video (Cristian, în ElevenLabs Creative, primele 30 de minute):** aceleași 3 cadre-cheie, pe mai multe modele, pentru calitate și cost. Rezultatul intră în `docs/10-productie-video.md`, iar câștigătorul în routerul din `pipeline/app.py` (îl pune Dennis).

**Ce îi cere Dennis lui Cristian, la început (migrația):**
- `avatars.voice_id text`: clona vocii artistului pe contul ElevenLabs în uz.
- `avatars.edit_style jsonb`: forma e cea din secțiunea 2.
- `briefs.format text` (`dialogue` | `voiceover`, implicit `dialogue`), dacă nu există deja un câmp pentru asta.

**Ce îi dă Dennis lui Cristian:** `pipeline/montage_vo.py` citește `edit_style`. Câmpurile pe care le aplică le scrie Dennis în fișier: `cut_avg_s`, `transitions`, `sfx`, `captions`, `color`. Dacă Cristian adaugă câmpuri noi, le trece întâi în secțiunea 2 a acestui document.

**Punctele de întâlnire (fiecare spune în `docs/STATUS.md` unde e):**

| Ora | Ce trebuie să fie gata |
| --- | --- |
| 23:30 | Migrația lui Cristian; Kling 4 testat; clona lui Selly pe contul lui Cristian |
| 01:30 | Primul brief voiceover cap-coadă din aplicație, oricât de urât (Dennis). Primul `edit_style` pentru Selly, din reel-urile lui (Cristian) |
| 04:00 | Montajul voiceover aplică `edit_style`; clipping-ul aplică `edit_style` |
| 07:00 | Al doilea brief, idee nouă, fără nicio intervenție; ce iese prost devine listă de reparat |
| 09:30 | Îngheț: doar reparații. 10:05: stop cod |

## 3. Ordinea

1. Kling 4 pe cheia lui Cristian, testat pe un cadru (Dennis).
2. Clona lui Selly pe contul lui Cristian (Dennis).
3. Joburile `voice.vo`, `music.generate` și montajul pe Modal (Dennis).
4. Scraper-ul de reel-uri, analiza și `edit_style` (Cristian).
5. Fișa avatarului cu stilul de editing (Cristian, în locul lui Răzvan).
6. Un brief nou din aplicație, cap-coadă, fără nicio intervenție (toți).
