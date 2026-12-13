# Regizorul brief-ului (`brief.direct`)

La fiecare brief nou, trigger-ul `t_brief_direct` (migrarea `20261213020000_brief_regizor`) pune jobul `brief.direct`.
Workerul de pe lab (`worker/src/handlers/brief-direct.ts`) îl dă lui Claude (`DIRECT_CLAUDE` în `worker/src/constants.ts`),
în rolul unui regizor și scenarist cu experiență foarte mare, și salvează rezultatul în `media/briefs/<id>/regie.json`.
Calea intră în `briefs.direction_url`; pagina `/briefuri/:id/detalii` arată titlul, logline-ul și linkul.

## Fișierul `regie.json`

| Cheie | Ce conține |
| --- | --- |
| `version` | Versiunea formatului (`DIRECTION.version`) |
| `brief_id`, `generated_at`, `model` | Brief-ul, ora generării, modelul Claude |
| `input` | Datele omului, neschimbate: `idea`, `goal` (`song` / `tickets` / `other`), `goal_note`, `ticket_url`, `language`, `format`, `cast` (nume, rol, referință internă, cât apare), `edit_styles` (stilurile bifate, cu eticheta), `style_manual` (profilurile Selly / Nibiru / Beach, Please!), `refs` (referințele, cu URL public) |
| `direction.title`, `direction.logline` | Titlul de lucru și povestea într-o frază |
| `direction.interpretation` | Ce cere de fapt brief-ul, scopul, publicul, cum măsurăm reușita |
| `direction.creative_concept` | Premisa, genul, tonul, arcul emoțional, de ce merge |
| `direction.format` | Platforma, `aspect_ratio`, `duration_s`, limba, felul narațiunii |
| `direction.hook` | Primele 2 secunde: imaginea, textul de pe ecran, sunetul |
| `direction.beats[]` | Bătăile în ordine: timp, scop, acțiune, replică sau voce din off, text pe ecran, cadrul (`size`, `angle`, `lens`, `movement`, `light`), sunet, tranziția spre următoarea |
| `direction.characters[]` | Fiecare personaj: rol, cât apare, direcția de joc, costum și look, arcul |
| `direction.visual_language` | Paleta, lumina, camera, obiectivele, textura, locațiile |
| `direction.sound_design` | Muzica, momentul de drop, efectele, direcția vocii |
| `direction.editing` | Ritmul, tăieturile, tranzițiile, subtitrările; din versiunea 2: `style_dose` (`full` = stilul întreg, la hype și anunțuri; `light` = doar subtitrări, culoare, final, la povești; `none`), `styles_applied` (id-urile din `edit_patterns` aplicate efectiv), `style_reason` (de ce așa) |
| `direction.references_use[]` | Din versiunea 2: fiecare referință urcată (`name`) și cum intră în clip (`how`) |
| `direction.call_to_action` | Textul, unde apare, linkul (`url` poate fi null) |
| `direction.caption` | Descrierea postării și hashtag-urile |
| `direction.compliance[]` | Regulile respectate: acord, etichetă AI, muzică și logo-uri doar oficiale |
| `direction.risks[]`, `direction.open_questions[]` | Ce poate ieși prost și ce ar întreba regizorul omul |

Descrierile sunt în română; replicile, textul de pe ecran, îndemnul și descrierea postării sunt în limba clipului.
Schema completă e `DIRECTION_SCHEMA` din `worker/src/brief-claude.ts`; `checkDirection` verifică fiecare cheie înainte de salvare.
