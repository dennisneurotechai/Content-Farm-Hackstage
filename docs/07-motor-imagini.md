# Motorul nostru de imagini: ce reconstruim la 10:00

Motorul de imagini al Neurotech există și merge (testat vineri, 11 decembrie). Intră în Content Farm din prima oră. **Codul lui nu se aduce**: regula 5.2 spune că codul scris înainte de eveniment nu se poate folosi. Îl rescriem la eveniment, în folderul `engine/`, după descrierea de mai jos. Cu Claude Code durează 20–30 de minute, pentru că toate deciziile grele sunt deja luate și testate. La predare îl declarăm.

## Ce face

Generează imagini pe GPU-ul nostru, pe Modal, la cost de câțiva cenți pe imagine, în loc de aproximativ 0,18 $ cât costă o imagine prin ElevenLabs. GPU-ul pornește doar când are de lucru.

## Cum e construit (deciziile testate)

| Piesă | Alegerea | De ce |
| --- | --- | --- |
| Model text → imagine | `Tongyi-MAI/Z-Image-Turbo` | Licență Apache-2.0, realist, 9 pași, fără guidance (`guidance_scale=0`) |
| Bibliotecă | `diffusers` (din GitHub, ca să aibă `ZImagePipeline`), `torch`, `transformers`, `accelerate`, `peft`, `safetensors`, `sentencepiece`, `Pillow` | Toate open-source, permise |
| GPU | Modal, L40S, în `bfloat16`; se oprește după 60 s fără lucru | Testat: 6,5 s pe imagine, aproximativ 40 s cu pornirea la rece |
| Greutățile modelului | Volum Modal (`/models`, `HF_HOME=/models/hf`) | Nu se descarcă la fiecare pornire |
| Format | 864×1536 (vertical 9:16), JPEG calitate 92, fără metadate | Gata pentru cadre verticale |
| Seed | Din rând; același seed + același prompt = aceeași imagine | Reproductibil |
| Max text prompt | `max_sequence_length=1024` dacă pipeline-ul îl acceptă | Prompturi lungi de stil |
| LoRA per personaj | Câmp opțional cu calea fișierului `.safetensors`; se încarcă înainte de generare, rândurile se grupează pe LoRA | Fața consistentă la volum |

## Cum primește lucru: prin tabela `jobs`

Nu mai are coadă proprie. Ia joburile din tabela comună `jobs` a proiectului (`docs/02-plan.md`):

- Rândurile cu `type='image'`, `provider='engine'`, `status='queued'`. În `input`: prompt, seed, lățime, înălțime, LoRA opțional, imagini de referință opționale.
- Le revendică atomic printr-o funcție SQL (`update ... set status='running' ... where id in (select ... for update skip locked) returning *`). Joburile blocate în `running` de peste 30 de minute se reiau, maximum 3 încercări.
- Urcă imaginea în bucket-ul `media`, la `assets/<script_id>/shot-<n>/`, și scrie `output` (URL), `cost_usd` (secunde de GPU × prețul L40S) și `status='done'` sau `failed` cu eroarea.
- Pornire: cron Modal la fiecare minut (nu la 15, ca vinerea), plus un endpoint web pe care `pipeline/` îl apelează imediat după ce scrie joburi, ca să nu aștepte cron-ul.
- Cheile: secretul Modal `content-farm-supabase` cu URL-ul și cheia service_role a proiectului **nou** de HackStage. Le pune Dennis în dashboard-ul Modal.

## Piesa nouă: fișa de avatar dintr-o poză reală

Z-Image face imagini doar din text. Pentru planșa unui personaj pornind de la poze reale adăugăm un model de editare cu referință:

- **Model:** `Qwen-Image-Edit-2511` (Apache-2.0, aproximativ 24 GB în fp8, încape pe L40S).
- **Intrare:** 1–5 poze reale. Cu o singură poză, fața din față iese fidel, dar profilul și trei sferturile sunt ghicite. Cu 3 poze (față, profil, trei sferturi) e mult mai sigur.
- **Ieșire:** planșa: față, profil, trei sferturi, corp întreg, fundal neutru. Omul aprobă, apoi se salvează în `avatars.sheet_url`.
- **Volum:** din planșă plus poze se poate antrena un LoRA Z-Image (câțiva euro, o singură dată). De acolo, cadrele cu acea față se fac ieftin pe motorul nostru.
- **Netestat încă.** Până trece testul, planșa se face prin ElevenLabs (Gemini 3 Pro Image sau Flux 2 Pro, cu mai multe referințe), ca să nu blocheze poarta de la 14:00.

## Cine ce folosește

| Ce | Unde |
| --- | --- |
| Imagini de stil, fundaluri, cadre fără personaj, ciorne | Motorul nostru |
| Cadre cu personaj, după ce există LoRA-ul sau planșa testată | Motorul nostru |
| Planșa de avatar, până trece testul Qwen-Image-Edit | ElevenLabs |
| Video, voce, lip-sync | ElevenLabs |

În pitch: „Imaginile le generăm pe GPU-ul nostru. Plătim modele mari doar pentru video.” E o cifră de cost pe care o putem măsura și arăta.

## Realismul: cum se scrie promptul (testat 12:15)

Promptul „cinematic film still in the visual style of…” scoate imagini care arată a desen sau a randare 3D. Cu descriere de **fotografie reală** iese realist (testat: `engine/test/detinut_realist_b.jpg`, `coridor_realist_a.jpg`). Regula pentru orice prompt trimis motorului (o aplică `pipeline/` automat):

1. **Începe cu aparatul:** „Raw photo taken on a Sony A7 IV, 35mm f/1.8, handheld” sau „Candid smartphone photo, iPhone 15 Pro main camera, vertical”.
2. **Scena, apoi lumina reală:** „harsh overhead fluorescent light with a green cast”, „available light only”.
3. **Imperfecțiunile:** „visible skin pores, uneven skin tone, sweat, fabric wrinkles and lint, scratched paint, rust stains, puddles”.
4. **Defectele de aparat:** „high ISO noise / sensor noise, slightly underexposed, slight motion blur, unedited”.
5. **Ce nu e:** „not a render, not a 3D model, not an illustration, no CGI”.
6. **Stilul serialului** se dă prin elemente concrete (paletă, haine, locuri), nu prin „in the style of the TV series”, care împinge spre aspect de film randat.
