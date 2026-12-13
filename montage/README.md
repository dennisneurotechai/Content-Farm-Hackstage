# montage/: montajul (Cristian)

Transformă cadrele unui script într-un clip vertical gata de postat, cu FFmpeg. Nu știe de Supabase: primește fișiere și date, întoarce fișiere. Îl cheamă `worker/` prin joburile `montage.render`, `montage.export_xml`, `edit.apply` și `clip.extract`.

| Fișier | Rol |
| --- | --- |
| `src/timeline.ts` | construiește `clips.timeline` din storyboard și din cadrele găsite (funcție pură) |
| `src/render.ts` | randează timeline-ul într-un MP4 9:16, cu sunetul normalizat în trei treceri |
| `src/ass.ts`, `src/srt.ts`, `src/burn.ts` | subtitrările: stilurile, fișierul `.srt`, arderea pe imagine |
| `src/audio.ts`, `src/music.ts`, `src/loudness.ts` | vocea, muzica cu drop pe cadrul ales, nivelul final |
| `src/placement.ts`, `src/analysis.ts` | unde stau textele ca să nu acopere fețele; analiza cadrelor |
| `src/clipping.ts`, `src/clip-cut.ts` | clipping din emisiuni: momentele, reîncadrarea 9:16, tăierea |
| `src/edits.ts` | editarea în text liber: din cuvintele omului în modificări de timeline |
| `src/premiere.ts` | pachetul pentru Premiere Pro (XML, media, subtitrări) |
| `py/` | analiza cu Whisper și detecția fețelor (Python, mediu propriu prin `py/setup.sh`) |

```bash
npm install
npm test
```
