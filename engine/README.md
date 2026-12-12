# engine/: motorul nostru de imagini (Modal)

Proprietar: Dennis. Specificația: `docs/07-motor-imagini.md`, `docs/09-avatar.md`, `docs/10-productie-video.md`.

## Ce face

Ia din `jobs` doar tipurile lui și le generează pe GPU-ul nostru:

| `jobs.type` | Model | GPU | `input` |
| --- | --- | --- | --- |
| `image.t2i` | Z-Image Turbo | L40S | `prompt`, `width?` (864), `height?` (1536), `seed?`, `lora?`, `out_path?` |
| `image.edit` | Qwen-Image-Edit-2511 | H100 | `prompt`, `refs[]` (căi în `media`), `width?`, `height?`, `seed?`, `steps?` (40), `cfg?` (4.0), `negative?`, `out_path?` |
| `avatar.sheet` | Qwen-Image-Edit-2511 | H100 | ca `image.edit`, plus `avatar_id`, `kind` (sheet_general, sheet_face…), `label`; scrie rândul în `avatar_assets` (status `pending`) |
| `keyframe` | Qwen-Image-Edit-2511 | H100 | ca `image.edit`, plus `script_id?`, `shot_index?`, `role` (start / end) |

Rezultatul în `jobs.output`: `path`, `url`, `width`, `height`, `seed`, `gpu_seconds`. `cost_usd` = secunde GPU × prețul de listă Modal (de verificat pe factură).

## Pornire

- Cron la fiecare minut + endpointul `kick` (POST), apelat de `pipeline/` imediat după ce scrie joburi.
- GPU-ul pornește doar dacă există joburi în coadă și se oprește singur după 1–2 minute fără lucru. Câte un singur container per model, deci fără costuri dublate.

## Instalare (o dată, Dennis, de pe MacBook)

1. Modal → Secrets → Custom, nume `content-farm-supabase`: `SUPABASE_URL` = `https://docfztvbvctrnqzhnsqt.supabase.co`, `SUPABASE_SERVICE_ROLE_KEY` = cheia service_role din Supabase (Settings → API Keys). Cheia se pune doar acolo.
2. Din rădăcina repo-ului: `python3 -m modal deploy engine/app.py`. Notează URL-ul endpointului `kick` din ieșire și pune-l în `pipeline/.env` ca `ENGINE_KICK_URL`.
3. Test: un job din SQL Editor, apoi `python3 -m modal run engine/app.py::drain_once`:

```sql
insert into jobs (type, input, provider, model)
values ('image.t2i', '{"prompt": "vertical cinematic still, empty prison corridor at night, teal fluorescent light, 35mm grain"}', 'engine', 'z-image-turbo');
```

Prima pornire descarcă modelele în volumul `content-farm-models` (câteva minute); următoarele pornesc în zeci de secunde.

## Netestat încă

Codul e scris și compilat, dar nu rulat: Qwen-Image-Edit-2511 pe H100 (memorie, timp pe imagine, parametrii `true_cfg_scale` și dimensiunile) se confirmă la primul job real. Rezultatul se trece în `docs/STATUS.md`.
