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

## 3. Ordinea

1. Kling 4 pe cheia lui Cristian, testat pe un cadru (Dennis).
2. Clona lui Selly pe contul lui Cristian (Dennis).
3. Joburile `voice.vo`, `music.generate` și montajul pe Modal (Dennis).
4. Scraper-ul de reel-uri, analiza și `edit_style` (Cristian).
5. Fișa avatarului cu stilul de editing (Răzvan).
6. Un brief nou din aplicație, cap-coadă, fără nicio intervenție (toți).
