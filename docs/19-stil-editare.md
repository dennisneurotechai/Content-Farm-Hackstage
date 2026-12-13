# Stilul de editare învățat din reel-uri

Cristian, 13 dec. Implementarea secțiunii 2 din `docs/16-noaptea-fine-tuning.md`.

## Ideea

Stilul de editare stă în creierul regizorului, nu în promptul video. Din reel-urile reale ale lui Selly, Nibiru și Beach, Please! iese un profil de editare pe sursă: ritmul, trecerile, sunetul și textul, începutul și finalul. Profilul nu schimbă cum se generează cadrele. Regizorul îl primește ca manual de stil și îl dozează pe fiecare idee:

| Povestea | Doza (`editing.style_dose`) | Ce păstrează |
| --- | --- | --- |
| Hype, anunț de festival, bilete, lansare cu energie | `full` | Tot: tăieturi pe beat, zoom-uri, efecte, sfx pe tăieturi |
| Poveste, moment emoțional | `light` | Doar subtitrările, culoarea și finalul; restul e calm |
| Stilul ar strica explicit clipul | `none` | Nimic, cu motivul în `style_reason` |

## Cum s-a măsurat

Scriptul e `worker/stil/stil.py` și se rulează de mână pe lab: `tmp/voce/.venv/bin/python stil/stil.py tot`. Reel-urile descărcate rămân în `worker/tmp/stil/`, care e în gitignore. Nu ajung nici în repo, nici în bucket.

| Pas | Ce face | Unealta |
| --- | --- | --- |
| `aduce` | Ultimele 10 reel-uri publice de la @selly, @nibiru.universe, @beachplease. Conturile sunt confirmate pe nibiru.net și beach-please.ro | Apify `instagram-reel-scraper` |
| `masoara` | Tăieturile, cadrul median, prima tăietură, tempo-ul, tăieturile pe beat (±0,12 s), loviturile de sunet pe tăieturi | ffmpeg scdet (prag 0,30), librosa |
| `claude` | Claude Opus 5.5 vede începutul, perechile înainte/după de la 6 tăieturi și finalul. Numește trecerile, subtitrările, hook-ul, finalul și culoarea | 1,09 $ pentru 30 de reel-uri, scris în `jobs` (`style.analyze`) |
| `profil` | Profilul pe sursă și frecvența fiecărui pattern | `edit_profiles`, `edit_patterns`, `avatars.edit_style` (Selly) și copia în `worker/stil/profiluri/` |

## Ce a ieșit (13 dec, 10 reel-uri pe sursă)

| Sursa | Cadrul median | Pe beat | Trecerile | Subtitrări | Culoarea |
| --- | --- | --- | --- | --- | --- |
| Nibiru | 1,2 s (tăieturi rapide) | 45% | cut sec 68%, flash 13%, zoom-in și whip pan câte 6% | fără | contrast și saturație mari, caldă |
| Selly | 6,2 s | 51% | cut sec 87%, restul rar | fără | normală, caldă |
| Beach, Please! | 14,8 s (interviuri, aftermovie) | 50% | cut sec 81%, match cut și zoom-out câte 5% | fără | contrast mare, caldă, grain |

- În catalog au intrat 21 dintre cele 24 de patternuri posibile. Lista e în `edit_patterns`, cu frecvența pe sursă.
- Subtitrările lipsesc în aproape toate reel-urile analizate, deci profilul nu impune un stil de subtitrare.
- Un eșantion de 10 reel-uri e mic. Profilul e un punct de pornire, nu o lege. Se reface oricând cu `stil.py tot` și `REELS` mai mare.

## Ce se aplică azi în clip și ce e doar regie

| Pattern | Unde are efect azi |
| --- | --- |
| Subtitrare cuvânt cu cuvânt, pe fraze, cuvânt colorat | În montaj: stilurile `word`, `block`, `karaoke` din `montage/` |
| Efecte sonore pe tăieturi | În montaj: steagul `sfx` și `sfx.generate` |
| Ritmul, trecerile (zoom, whip, flash, glitch, match cut, shake, speed ramp), hook-ul, finalul, textul peste imagine | Doar în planul regizorului (`regie.json`: `beats[].transition_out`, `editing`, `hook`, `call_to_action`). Montajul nu le randează încă automat |

## Unde se vede

- **Brief nou:** secțiunea „Stilul de editare” are bife pe cele patru familii, plus presetări pe sursă („Ca la Selly / Nibiru / Beach, Please!”). Presetarea bifează patternurile pe care sursa le folosește în cel puțin 40% din reel-uri (`PRESET_MIN`).
- **Detaliile brief-ului:** apar stilurile bifate și materialele de referință.
- **Regizorul:** `brief-claude.ts` primește stilurile bifate, toate profilurile și imaginile de referință.
