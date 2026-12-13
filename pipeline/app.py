"""
Content Farm, creierul și producția (pipeline/), pe Modal. Scris la HackStage, sâmbătă 12 decembrie 2026.

Ce face, la fiecare minut (sau imediat, prin `kick`), mutând fiecare brief / script cu un pas mai departe:

  1. brief `new`            → Claude scrie storyboard-ul regizat (docs/12-regie.md, docs/11-realism.md)
                              → `scripts` (status `draft`), brief `scripted`. Routerul pune pe fiecare cadru
                              modelul video și costul estimat (shot.route), ca Răzvan să le arate în Storyboard.
  2. script `approved`      → câte un cadru-cheie pe cadru, pe motorul nostru (`keyframe` cu planșele ca
     (sau `draft` cu            referințe; `image.t2i` dacă nimeni din cadru nu are planșă) → script `keyframes`
      AUTO_APPROVE=1)
  3. toate cadrele-cheie    → câte un job `video.generate` pe cadru (ElevenLabs flows/video, start frame =
     gata                      cadrul-cheie, replicile în română în prompt, sunet nativ) → script `videos`
  4. toate video-urile      → `assets` (kind video) + jobul `montage.render` pentru workerul lui Cristian
     gata                      → script `montage`. Clipul apare în `clips` ca `draft`, omul îl aprobă în web/.

Joburile `video.generate` sunt ale acestui fișier (WORKER_ID `pipeline-modal`); `keyframe`, `image.*` sunt
ale lui engine/; `montage.*`, `publish.*` ale workerului de pe lab.

Secretul Modal `content-farm-supabase` ține toate cheile: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
ANTHROPIC_API_KEY, ELEVENLABS_API_KEY. Variabile opționale în același secret:
ELEVENLABS_VIDEO_API_KEY (cheia contului ElevenLabs cu Seedance 2.5 deblocat, doar pentru flows/video);
  AUTO_APPROVE=1    storyboard-ul trece direct în producție (poarta de 14:00); fără el, așteaptă `approved`
  QUALITY=draft     toate cadrele pe Veo 3.1 Fast 720p (ieftin); `veo` = Veo 3.1 1080p pe tot; `final` = routerul complet

Comenzi: python3 -m modal deploy pipeline/app.py
         python3 -m modal run pipeline/app.py::step_once     # un pas, cu jurnal
"""
import base64
import json
import os
import re
import time

UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


def real_ids(ids) -> list[str]:
    """Doar id-uri de avatar reale; Claude poate pune nume („coleg”) pentru personajele fără fișă."""
    return [i for i in ids or [] if isinstance(i, str) and UUID.match(i)]

import modal

APP_NAME = "content-farm-pipeline"
WORKER_ID = "pipeline-modal"
BUCKET = "media"
CLAUDE_MODEL = "claude-opus-5-5"
EL_API = "https://api.elevenlabs.io/v1"
KEYFRAME_W, KEYFRAME_H = 864, 1536

# Tarifele măsurate în testul de vineri / sâmbătă (docs/10-productie-video.md), $ pe secundă, preț întreg.
# API-ul ElevenLabs nu întoarce costul pe generare; îl calculăm din tarif și îl marcăm ca atare în jobs.output.
RATE_USD_PER_S = {
    "bytedance-seedance-v2-fast": 0.30,  # nemăsurat încă, estimare
    "bytedance-seedance-v2.5": 0.62,
    "veo-3.1-generate-001": 0.24,
    "veo-3.1-fast-generate-001": 0.12,
    # Seedance 2.5 prin API-ul Higgsfield (decizia de la 17:40). Estimare până citim costul real din consola Higgsfield.
    "hf-seedance-2.5": 0.20,
    "kling-4": 0.14,  # măsurat vineri: ≈ 0,85 $ pe 6 s
    # Kie.ai (12 dec, 23:55): costul real vine din creditsConsumed (1 credit ≈ 0,005 $); acestea sunt doar estimări
    "kie-seedance-2.5": 0.17,
    "kie-wan-3": 0.08,
}
KIE_API = "https://api.kie.ai/api/v1"
KIE_MODELS = {"kie-seedance-2.5": "bytedance/seedance-2-5", "kie-wan-3": "wan/3-0-video"}
HF_API = "https://api.higgsfield.ai"

app = modal.App(APP_NAME)
# content-farm-elevenlabs (13 dec, Cristian): cheia ElevenLabs a contului lui Cristian, pentru voce și video;
# fiind a doua în listă, bate cheile ElevenLabs vechi din content-farm-supabase (verificat cu amprenta cheii)
secrets = [modal.Secret.from_name("content-farm-supabase"), modal.Secret.from_name("content-farm-elevenlabs")]
image = modal.Image.debian_slim(python_version="3.11").pip_install("requests", "fastapi[standard]", "pillow")


# ───────────── Supabase (REST) ─────────────
def _sb():
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return url, {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}


def db(method: str, table: str, params: dict | None = None, body=None, prefer: str = "return=representation"):
    import requests
    url, h = _sb()
    r = requests.request(method, f"{url}/rest/v1/{table}", params=params, json=body,
                         headers={**h, "Prefer": prefer}, timeout=30)
    if r.status_code >= 400:
        raise RuntimeError(f"{method} {table}: {r.status_code} {r.text[:300]}")
    return r.json() if r.text else None


def rpc(name: str, args: dict):
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/rest/v1/rpc/{name}", json=args, headers=h, timeout=30)
    r.raise_for_status()
    return r.json() if r.text else None


def take(table: str, row_id: str, from_status: str, to_status: str) -> bool:
    """Mută atomic un rând dintr-un status în altul; False dacă l-a luat deja altcineva."""
    rows = db("PATCH", table, {"id": f"eq.{row_id}", "status": f"eq.{from_status}"}, {"status": to_status})
    return bool(rows)


def public_url(path: str) -> str:
    url, _ = _sb()
    return path if path.startswith("http") else f"{url}/storage/v1/object/public/{BUCKET}/{path}"


def upload(path: str, data: bytes, content_type: str):
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/storage/v1/object/{BUCKET}/{path}", data=data,
                      headers={**h, "Content-Type": content_type, "x-upsert": "true"}, timeout=300)
    r.raise_for_status()


def thumb_path(path: str) -> str:
    """Miniatura unei imagini: același drum, cu `_thumb.webp` în loc de extensie (convenția pentru web/)."""
    return path.rsplit(".", 1)[0] + "_thumb.webp"


def make_thumb(path: str, data: bytes, width: int = 720):
    """Planșele 4K au 10–15 MB și încarcă greu pagina Avatare; web/ afișează miniatura WebP (~60 KB), originalul doar la zoom."""
    import io
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=80, method=4)
    upload(thumb_path(path), buf.getvalue(), "image/webp")


def list_music() -> list[str]:
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/storage/v1/object/list/{BUCKET}", json={"prefix": "music/", "limit": 50},
                      headers=h, timeout=30)
    if r.status_code >= 400:
        return []
    return [f"music/{o['name']}" for o in r.json() if o.get("name") and "." in o["name"]]


def kick_engine():
    try:
        modal.Function.from_name("content-farm-engine", "drain_once").spawn()
    except Exception as e:  # cron-ul motorului îl ia oricum în cel mult un minut
        print("kick engine:", e)


# ───────────── 1. Creierul: brief → storyboard regizat ─────────────
SYSTEM = """Ești regizorul și creative directorul Content Farm. Scrii storyboard-ul unui clip vertical 9:16 \
pentru TikTok și Reels, ultrarealist, cu personaje consistente. Răspunzi doar prin unealta `storyboard`.

REGIA (docs/12-regie.md):
- Limbajul vizual se blochează o dată pe clip: paletă, film / grading, tipul de lumină, obiectivele permise. Toate cadrele îl moștenesc.
- Primul cadru e cârligul: mișcare din prima secundă și o întrebare. Fără intro lent, fără logo.
- Structura: cârlig (0–3 s), context (3–8 s), escaladare, plată, CTA. Finalul se leagă de început (buclă).
- Fiecare cadru: o mărime (ECU, CU, MCU, MS, two-shot, WS, EWS), o singură acțiune, o singură mișcare de cameră care are un capăt, un unghi, un obiectiv cu motiv (24 mm spațiu, 35 mm energie, 50 mm uman, 85 mm intimitate, macro textură).
- Gramatica: o scenă nouă pornește larg, apoi coboară prin mărimi intermediare; regula 180° în dialog; regula 30° între cadre consecutive pe același subiect; shot / reverse shot pentru replici; tăiem acolo unde privește personajul; fiecare tăietură aduce informație nouă și are un motiv.
- Tranziții: hard cut implicit; cut on action, match cut, J-cut, L-cut, smash cut doar cu motiv. Fără fade-uri decorative.
- Ritm: 1,5–3 s pe cadru la energie, 3–5 s la emoție; tăieturile pe beat, drop-ul muzicii pe cadrul-cheie. Total 20–35 s.

REALISMUL (docs/11-realism.md) pentru `image_prompt`, în engleză, ca descrierea unei fotografii reale, în 9 blocuri:
1 camera, obiectiv, diafragmă, ISO; 2 subiectul și acțiunea; 3 hainele purtate, cu urme de folosire; 4 lumina sursă cu sursă, cu direcție și temperatură de culoare; 5 atmosfera (praf, abur, fum, aer „plin”); 6 texturile (piele cu pori, imperfecțiuni, materiale uzate); 7 defectele de cameră (granulație, motion blur ușor, focus imperfect); 8 culoarea / filmul; 9 negative: not a render, not CGI, not an illustration, no plastic skin, no perfect symmetry.
- Lumina nu e niciodată perfectă: inegală, zone arse și zone moarte, tuburi stinse sau care pâlpâie, umbre dure peste față, temperaturi de culoare amestecate. Lumina distribuită frumos peste tot e semnul de AI.
- Nu scrie „cinematic film still in the style of…”, nu numi filme, seriale, branduri sau persoane reale în prompturi.
- Personajele din distribuție apar după descrierea lor fizică din fișa avatarului; `role_reference` e doar ghid intern de personaj și nu apare niciodată în text, replici sau prompturi.

`motion_prompt`, în engleză: acțiunea unică, mișcarea unică de cameră cu capătul ei, ce se aude (ambient sursă cu sursă). Fără muzică în cadru (muzica se pune la montaj). Replicile NU se scriu aici, sunt în `dialogue`.
`sfx` descrie sunetul cadrului în română (pentru om); `sfx_prompt` e același sunet în engleză, concret și scurt (sursă, distanță, ritm), pentru generatorul de efecte sonore (ex. „distant metal door slam, buzzing fluorescent tube, dripping water, small concrete cell”). Fără muzică și fără voci în `sfx_prompt`.
Replicile, textul pe ecran și CTA-ul sunt în limba brief-ului (implicit română), scurte, naturale, cu diacritice corecte.
`kind`: ambient (fără personaj care vorbește), action, dialogue (o replică sau mai multe), documentary (narațiune).
Lecțiile primului clip (13:35):
- Personajele din distribuție (cu `avatar_id`) sunt oameni reali, cu acord: în `characters` folosești ca `id` chiar `avatar_id`-ul lor și numele lor, iar `look` descrie doar ce poartă și starea lor în poveste (haine, murdărie, rupturi), nu fața, vârsta sau corpul; identitatea vine din poza lor de referință. În `image_prompt` îi numești „the man from the reference photo (Nume)” și copiezi doar hainele.
- Personajele trebuie să arate la fel în toate cadrele: în `characters` scrii o singură dată, în engleză, aspectul fix al fiecărui personaj (față, vârstă, păr, barbă, ochelari, corp, tatuaje) și hainele lui, iar în fiecare `image_prompt` în care apare îl copiezi CUVÂNT CU CUVÂNT. Hainele se schimbă doar dacă povestea o cere (murdărie, rupturi) și scrii explicit ce s-a schimbat.
- Un singur vorbitor pe cadru și cel mult o replică de 2–7 cuvinte; dialogul se face cu shot / reverse shot, nu cu doi oameni care vorbesc în același cadru.
- Replicile artistului din distribuție se spun cu vocea lui reală, clonată, și fața lui animată pe cadrul-cheie: cadrul lui de replică e plan mediu sau prim-plan, privește spre cameră sau ușor lateral, gura vizibilă, fără mișcare de cameră. Replica lui poate avea până la 15 cuvinte și începe cu un tag de ton în engleză între paranteze drepte (ex. [calm], [excited], [whispers], [laughs]), care dă intonația, nu se citește.
- `on_screen_text` doar pe cârlig și pe ultimul cadru, cel mult 6 cuvinte; nu scrii niciodată eticheta AI (montajul o pune singur) și nu folosești emoji.
- Nicio lumină care bate direct în obiectiv (lanternă frontală, spot spre cameră): arde cadrul în alb. Sursa e lateral sau din spate.
- Acțiunea fiecărui cadru e una clară și citibilă într-o secundă; evită gesturi ambigue (aplecat, mâini care manevrează obiecte mici).
- Ultimul cadru se termină pe fața sau pe obiectul-cheie, nu pe un detaliu tăiat, și lasă loc sus pentru CTA.

Regulile evenimentului: doar personajele din distribuție; muzică, logo-uri și nume doar din materialele organizatorilor; tot conținutul se etichetează ca AI."""

SHOT_SCHEMA = {
    "type": "object",
    "required": ["index", "kind", "duration_s", "avatar_ids", "character_ids", "size", "angle", "lens", "camera_move",
                 "action", "image_prompt", "motion_prompt", "dialogue", "on_screen_text", "sfx", "sfx_prompt", "cut_in"],
    "properties": {
        "index": {"type": "integer"},
        "kind": {"type": "string", "enum": ["ambient", "action", "dialogue", "documentary"]},
        "duration_s": {"type": "number", "minimum": 2, "maximum": 8},
        "avatar_ids": {"type": "array", "items": {"type": "string"}, "description": "doar id-urile din distribuție (uuid)"},
        "location_id": {"type": "string", "description": "id-ul locului din `locations` în care se petrece cadrul"},
        "props": {"type": "array", "items": {"type": "string"},
                  "description": "id-urile obiectelor de recuzită (din `recuzita`) care apar vizibil în cadru; [] dacă niciunul"},
        "character_ids": {"type": "array", "items": {"type": "string"}, "description": "id-urile din `characters` care apar în cadru"},
        "size": {"type": "string"}, "angle": {"type": "string"}, "lens": {"type": "string"},
        "camera_move": {"type": "string"}, "action": {"type": "string"},
        "image_prompt": {"type": "string"}, "motion_prompt": {"type": "string"},
        "end_frame_prompt": {"type": "string", "description": "doar când contează unde se termină cadrul"},
        "dialogue": {"type": "array", "items": {"type": "object", "required": ["avatar_id", "line"],
                                               "properties": {"avatar_id": {"type": "string"},
                                                              "line": {"type": "string"}}}},
        "on_screen_text": {"type": "string"}, "sfx": {"type": "string"},
        "vo": {"type": "string", "description": "mod voiceover: fraza din vocea artistului care se aude peste acest cadru, "
                                                "cu un tag de ton în engleză la început; \"\" dacă peste cadru nu se vorbește"},
        "sfx_prompt": {"type": "string", "description": "efectele sonore ale cadrului, în engleză, pentru ElevenLabs Sound Effects"},
        "cut_in": {"type": "object", "required": ["type", "motive"],
                   "properties": {"type": {"type": "string", "enum": ["hard", "on_action", "match", "j_cut",
                                                                     "l_cut", "smash", "jump", "insert"]},
                                  "motive": {"type": "string"}}},
    },
}
STORYBOARD_TOOL = {
    "name": "storyboard",
    "description": "Storyboard-ul regizat al clipului, în formatul docs/02-plan.md.",
    "input_schema": {
        "type": "object",
        "required": ["title", "hook", "characters", "visual_language", "duration_s", "shots", "cta", "caption"],
        "properties": {
            "title": {"type": "string"}, "hook": {"type": "string"},
            "characters": {"type": "array", "items": {"type": "object", "required": ["id", "name", "look"],
                           "properties": {"id": {"type": "string"}, "name": {"type": "string"},
                                          "look": {"type": "string", "description": "aspectul fix, în engleză, copiat în fiecare image_prompt"}}}},
            "visual_language": {"type": "object", "required": ["palette", "film", "lenses", "light"],
                                "properties": {k: {"type": "string"} for k in ["palette", "film", "lenses", "light"]}},
            "duration_s": {"type": "number"},
            "locations": {"type": "array", "items": {"type": "object", "required": ["id", "description"],
                          "properties": {"id": {"type": "string"},
                                         "description": {"type": "string", "description": "locul fix, în engleză: spațiul, obiectele mari, culorile, lumina, ora"}}}},
            "music": {"type": "object", "properties": {"asset": {"type": "string"},
                                                       "drop_at_shot": {"type": "integer"}}},
            "shots": {"type": "array", "minItems": 3, "maxItems": 10, "items": SHOT_SCHEMA},
            "cta": {"type": "object", "required": ["text"], "properties": {"text": {"type": "string"}}},
            "caption": {"type": "string"},
        },
    },
}


# Modul voiceover (Dennis, 05:00): fără replici pe cameră și fără lipsync; vocea clonată a artistului povestește peste imagini.
STORY_MODE = os.environ.get("STORY_MODE", "voiceover")
VO_RULES = """

MODUL VOICEOVER (obligatoriu pentru acest clip; are prioritate peste regulile despre replici de mai sus):
- Nimeni nu vorbește în cadru: `dialogue` e mereu [] și `kind` nu e niciodată dialogue. Povestea o spune vocea artistului din off.
- Fiecare cadru are în `vo` fraza care se aude peste el, în limba brief-ului: 4–12 cuvinte, naturală, la persoana întâi, ca un artist care vorbește fanilor. Începe cu un tag de ton în engleză între paranteze drepte ([calm], [excited], [whispers], [laughs], [confident]), care dă intonația și nu se citește. Frazele, citite una după alta, fac un text fluent de 45–70 de cuvinte. Ultimul cadru poate avea `vo` gol (doar CTA și muzică).
- Coerența artistului e totul: îl arătăm cu fața în cel mult jumătate din cadre. Primul cadru cu el e cadrul-mamă: plan mediu, față clară, lumină moale, ținuta completă. În celelalte cadre cu el folosești aceeași ținută, cuvânt cu cuvânt, și același loc sau același moment al zilei.
- Restul cadrelor nu-i arată fața: mâinile lui (cu obiectul-cheie), el din spate sau din profil îndepărtat, detalii, locul, mulțimea, scena. Așa clipul rămâne coerent.
- Cadrele sunt scurte (2,5–4 s), cu o singură mișcare mică și lentă de cameră, fără întoarceri bruște ale capului, fără schimbări de expresie mari.
- Maximum două locuri în tot clipul, iar ținuta se schimbă doar dacă se schimbă locul și povestea o cere.
- `on_screen_text` doar pe ultimul cadru (CTA scurt); subtitrările vocii le pune montajul.
- CONTINUITATEA (13 dec, 06:30): în `locations` scrii cele cel mult două locuri, fiecare o singură dată, în engleză (spațiul, obiectele mari, culorile, lumina, ora), iar fiecare cadru primește `location_id`. Ținuta artistului stă doar în `characters[].look`: piesă cu piesă, cu culoare, material și detalii (guler, fermoar, lanț, ceas, inele), fără variante. Sistemul le lipește singur în fiecare cadru, deci în `image_prompt` NU mai descrii hainele și nici decorul, doar acțiunea, încadrarea și lumina cadrului.
- ȚINUTA ARTISTULUI (07:15): dacă în distribuție are `tinuta_fixa`, în `characters[].look` o copiezi exact, cuvânt cu cuvânt, fără nimic adăugat (fără rucsac, lanțuri, ceasuri sau haine în plus). E stilul lui real și sistemul o impune oricum.
- ÎNCADRAREA ARTISTULUI (06:50): în cadrele în care i se vede fața, el e în plan mediu (MS) sau prim-plan (MCU), cu fața spre cameră sau la trei sferturi, ochii deschiși, expresie firească; niciodată din profil, cu capul dat pe spate sau cu fața mică în cadru. Cadrele largi îl arată din spate.
- În `image_prompt` NU scrii: granulație, ISO, motion blur, focus moale, pori, transpirație, culori de film (color negative, lifted blacks, desaturated), HDR, vignetă. Doar încadrarea, acțiunea și lumina (sursă, direcție, oră).
- Mâinile: cel mult o mână în cadru, nemișcată, care ține obiectul mare și întreg; fără degete care manevrează obiecte mici, fără mâini împreunate, fără gesturi spre cameră. În `image_prompt` nu ceri pori, transpirație sau textură de piele."""


def list_props(brief: dict) -> list[dict]:
    """Recuzita disponibilă: obiectele alese pe brief (brief.props), altfel toate obiectele din bibliotecă."""
    try:
        ids = brief.get("props") or []
        q = {"select": "id,name,description,image_url"}
        if ids:
            q["id"] = f"in.({','.join(ids)})"
        return db("GET", "props", q) or []
    except Exception:  # tabela încă lipsește: storyboard-ul merge mai departe fără recuzită
        return []


def prop_refs(prop_ids: list) -> list[tuple[str, str]]:
    if not prop_ids:
        return []
    rows = db("GET", "props", {"id": f"in.({','.join(prop_ids)})", "select": "id,name,image_url"}) or []
    return [(r["name"], r["image_url"]) for r in rows if r.get("image_url")]


def claude_storyboard(brief: dict, cast: list[dict], music: list[str]) -> dict:
    import requests
    user = {
        "brief": {k: brief.get(k) for k in ["subject", "goal", "goal_note", "theme", "language", "ticket_url"]},  # goal_note: scopul scris la goal = "other" (13 dec)
        "distributie": cast,
        # obiectele recurente cu poza lor (ex.: biletul Beach, Please!); când un cadru le arată, le trece în shot.props
        "recuzita": [{"id": p["id"], "nume": p["name"], "descriere": p.get("description")} for p in list_props(brief)],
        "muzica_disponibila": music,
        "limite": {"cadre": "4–8", "durata_totala_s": "20–35", "durata_cadru_s": "2–8"},
    }
    r = requests.post("https://api.anthropic.com/v1/messages", timeout=300, headers={
        "x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01",
        "content-type": "application/json"}, json={
        "model": CLAUDE_MODEL, "max_tokens": 16000, "system": SYSTEM + (VO_RULES if STORY_MODE == "voiceover" else ""),
        "tools": [STORYBOARD_TOOL], "tool_choice": {"type": "auto"},
        "messages": [{"role": "user", "content": "Scrie storyboard-ul și trimite-l prin unealta `storyboard` (doar prin ea, fără text):\n" +
                      json.dumps(user, ensure_ascii=False, indent=1)}]})
    if r.status_code >= 400:
        raise RuntimeError(f"Claude {r.status_code}: {r.text[:300]}")
    data = r.json()
    block = next((b for b in data["content"] if b["type"] == "tool_use"), None)
    if not block:  # modelul nu acceptă tool_choice forțat; îi cerem în prompt să folosească unealta
        raise RuntimeError("Claude nu a folosit unealta storyboard: " + json.dumps(data["content"])[:300])
    usage = data.get("usage", {})
    # Opus: 5 $ / M intrare, 25 $ / M ieșire (de verificat pe factură)
    cost = usage.get("input_tokens", 0) / 1e6 * 5 + usage.get("output_tokens", 0) / 1e6 * 25
    return block["input"], round(cost, 4), usage


AI_LABEL = re.compile(r"\s*[·|\-–]?\s*con[țt]inut generat (cu|de) ai\.?", re.I)
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]")


def clean_text(t: str | None) -> str:
    """Eticheta AI o pune montajul; emoji nu folosim (standardul Neurotech)."""
    t = EMOJI.sub("", t or "")
    return re.sub(r"\s{2,}", " ", AI_LABEL.sub("", t)).strip(" ·")


def route(shot: dict, cast_by_id: dict, quality: str) -> dict:
    """Routerul de modele (docs/10-productie-video.md). Întoarce lanțul de modele: primul care merge câștigă."""
    d = float(shot.get("duration_s") or 5)
    speakers = {l.get("avatar_id") for l in shot.get("dialogue") or []}
    if quality == "draft":
        chain, res = ["veo-3.1-fast-generate-001"], "720p"
    elif quality == "seedance":  # Seedance 2.5: întâi prin contul ElevenLabs al lui Cristi (dacă e cheia), apoi Higgsfield (Dennis, 20:40)
        # Seedance dacă ElevenLabs îl deblochează, altfel Kling 4 (mai ieftin, ≈ 0,14 $/s); Higgsfield doar ultima rezervă
        # rețeta de la 02:00: Wan 3.0 pe Kie (0,08 $/s) implicit; Seedance 2.5 (0,32 $/s) doar ca rezervă sau cu QUALITY=final
        chain, res = (["kie-wan-3", "kie-seedance-2.5"] if os.environ.get("KIE_API_KEY") else []) + \
            ["bytedance-seedance-v2.5", "veo-3.1-lite-generate-001"], "720p"
    elif quality == "final":
        chain, res = ["kie-seedance-2.5", "kie-wan-3", "veo-3.1-lite-generate-001"], "720p"
    elif quality == "veo":  # Veo 3.1 complet pe toate cadrele (Dennis, 14:51)
        chain, res = ["veo-3.1-generate-001", "veo-3.1-fast-generate-001"], "1080p"
    elif shot.get("kind") in ("dialogue", "documentary") or len(shot.get("dialogue") or []) > 1:
        chain, res = ["bytedance-seedance-v2.5", "veo-3.1-generate-001"], "1080p"
    else:
        chain, res = ["bytedance-seedance-v2-fast", "veo-3.1-fast-generate-001"], "1080p"
    first = chain[0]
    return {"chain": chain, "model": first, "resolution": res, "duration_s": d,
            "est_cost_usd": round(RATE_USD_PER_S[first] * d, 2),
            "voice_from": [cast_by_id[s]["name"] for s in speakers if s in cast_by_id]}


def handle_new_briefs(quality: str, auto: bool, log: list):
    for brief in db("GET", "briefs", {"status": "eq.new", "order": "created_at", "limit": "3"}):
        if not take("briefs", brief["id"], "new", "scripting"):
            continue
        try:
            cast_in = brief.get("cast") or []
            ids = [c["avatar_id"] for c in cast_in if c.get("avatar_id")]
            avatars = {a["id"]: a for a in db("GET", "avatars", {
                "id": f"in.({','.join(ids)})", "select": "id,name,description,personality,sheet_url,wardrobe"})} if ids else {}
            cast = [{"avatar_id": c["avatar_id"], "name": avatars.get(c["avatar_id"], {}).get("name"),
                     "descriere_fizica": avatars.get(c["avatar_id"], {}).get("description"),
                     "personalitate": avatars.get(c["avatar_id"], {}).get("personality"),
                     "rol": c.get("role"), "role_reference_intern": c.get("role_reference"),
                     "prezenta": c.get("presence"),
                     # ținuta fixă a artistului (stilul lui real); regizorul n-o inventează (Dennis, 07:15)
                     "tinuta_fixa": avatars.get(c["avatar_id"], {}).get("wardrobe")} for c in cast_in if c.get("avatar_id")]
            sb, cost, usage = claude_storyboard(brief, cast, list_music())
            cast_by_id = {c["avatar_id"]: c for c in cast}
            by_name = {(c.get("name") or "").strip().lower(): c["avatar_id"] for c in cast}
            for ch in sb.get("characters") or []:
                aid = ch["id"] if ch.get("id") in cast_by_id else by_name.get((ch.get("name") or "").strip().lower())
                if aid:
                    ch["avatar_id"] = aid  # artist real: identitatea vine din poza lui, nu din descriere
                    if cast_by_id[aid].get("tinuta_fixa") and not brief.get("costume"):
                        ch["look"] = cast_by_id[aid]["tinuta_fixa"]  # aceeași ținută în tot clipul, cea a avatarului
            for i, shot in enumerate(sb["shots"], 1):
                shot["index"] = i
                shot["avatar_ids"] = [a for a in real_ids(shot.get("avatar_ids")) if a in cast_by_id]
                shot["route"] = route(shot, cast_by_id, quality)
            for shot in sb["shots"]:
                shot["on_screen_text"] = clean_text(shot.get("on_screen_text"))
            sb["caption"] = clean_text(sb.get("caption"))
            sb["cta"]["url"] = brief.get("ticket_url")
            sb["cta"]["ai_label"] = True
            sb["est_cost_usd"] = round(sum(s["route"]["est_cost_usd"] for s in sb["shots"]), 2)
            sb["quality"] = quality
            if STORY_MODE == "voiceover":
                sb["mode"] = "voiceover"
                for shot in sb["shots"]:
                    shot["dialogue"] = []
            status = "approved" if auto else "draft"
            script = db("POST", "scripts", body={"brief_id": brief["id"], "storyboard": sb, "status": status})[0]
            db("POST", "jobs", body={"type": "script.write", "status": "done", "provider": "anthropic",
                                    "model": CLAUDE_MODEL, "cost_usd": cost, "script_id": script["id"],
                                    "input": {"brief_id": brief["id"]}, "output": {"usage": usage},
                                    "worker_id": WORKER_ID}, prefer="return=minimal")
            db("PATCH", "briefs", {"id": f"eq.{brief['id']}"}, {"status": "scripted"}, prefer="return=minimal")
            log.append(f"brief {brief['id'][:8]} → script {script['id'][:8]} ({len(sb['shots'])} cadre, "
                       f"~{sb['est_cost_usd']} $ video, {status})")
        except Exception as e:
            db("PATCH", "briefs", {"id": f"eq.{brief['id']}"}, {"status": "failed"}, prefer="return=minimal")
            log.append(f"brief {brief['id'][:8]} eșuat: {e}")


# ───────────── 2. Cadrele-cheie pe motorul nostru ─────────────
CHAR_PROMPT = ("Reference photo of one person for a film casting sheet. {look} Standing, three-quarter body, facing the "
               "camera, neutral expression, arms relaxed, the whole face and the clothes clearly visible. Plain light grey "
               "wall, soft window light from the left, natural skin with pores, real fabric. Shot on a 50mm lens, f/4, "
               "sharp focus on the eyes. Not a render, not CGI, not an illustration, no plastic skin.")


def shot_chars(shot: dict, chars: dict) -> list[str]:
    ids = shot.get("character_ids") or [a for a in shot.get("avatar_ids") or [] if a in chars]
    return [c for c in ids if c in chars]


def handle_approved_scripts(auto: bool, log: list):
    """approved → characters: câte un portret de referință pe personajul fictiv (fișa de personaj automată)."""
    statuses = "(approved,draft)" if auto else "(approved)"
    # cele mai noi întâi: scripturile de clipping ale lui Cristian (draft, fără route) nu mai blochează coada
    for script in db("GET", "scripts", {"status": f"in.{statuses}", "order": "created_at.desc", "limit": "30",
                                        "select": "id,status,storyboard"}):
        shots = (script.get("storyboard") or {}).get("shots") or []
        if not shots or not all(s.get("image_prompt") and s.get("route") for s in shots):
            continue  # scripturi scrise de mână sau de probele altora: nu sunt ale pipeline-ului
        if not take("scripts", script["id"], script["status"], "characters"):
            continue
        chars = (script["storyboard"].get("characters") or [])
        rows = [{"type": "image.t2i", "provider": "engine", "script_id": script["id"],
                 "input": {"prompt": CHAR_PROMPT.format(look=c["look"]), "width": KEYFRAME_W, "height": KEYFRAME_H,
                           "seed": 4242 + i, "finish": 0.3, "role": "character", "character_id": c["id"],
                           "out_path": f"scripts/{script['id']}/characters/{c['id']}.jpg"}}
                for i, c in enumerate(chars) if c.get("look") and not c.get("avatar_id")]
        if rows:
            db("POST", "jobs", body=rows, prefer="return=minimal")
            kick_engine()
        log.append(f"script {script['id'][:8]}: {len(rows)} portrete de personaj în coadă")


# Look-ul fotografic (Dennis, 01:00): un cadru real din clipurile artistului ca referință; texturile nu se cer în prompt
LOOK_REF = os.environ.get("LOOK_REF", "engine/test/ref_look.jpg")
LOOK_TEXT = ("a frame from a music video shot on a cinema camera with a 50mm lens at f/2, soft natural light, gentle "
             "contrast, natural muted colors, shallow depth of field, slightly soft. Natural skin exactly like a real "
             "photo: no retouching, no added pores, no sweat, no shine, no HDR, no over-sharpening.")
# Planșele avatarului (portretul, fața din toate unghiurile, corpul) țin identitatea cel mai bine (testul ed/AV, 03:35);
# pozele reale de la eveniment doar dacă avatarul nu are planșe
IDENTITY_KINDS = ["sheet_detail", "sheet_face", "sheet_general", "source_photo"]  # portretul pro + pozele reale (planșele 4K ar umfla cererea la zeci de MB)


def identity_refs(avatar_id: str, per_person: int, kinds: list = None) -> list[str]:
    """Referințele de identitate ale unui avatar real: portretul, planșa feței și pozele reale de la eveniment."""
    kinds = kinds or IDENTITY_KINDS
    assets = db("GET", "avatar_assets", {"avatar_id": f"eq.{avatar_id}", "kind": f"in.({','.join(kinds)})",
                                         "select": "kind,url", "order": "created_at"})
    ordered = sorted(assets, key=lambda a: kinds.index(a["kind"]))
    return [a["url"] for a in ordered if a.get("url")][:per_person]


IDENTITY_PROMPT = """You are a casting director and portrait photographer. The images all show the same real man.
Describe his appearance so precisely that an image model can redraw him without seeing the photos. Cover, in this order:
face shape and proportions; forehead and hairline; hair (color, length, texture, how it is styled); eyebrows (shape,
thickness, color); eyes (shape, size, color, lids, spacing); nose (bridge, tip, nostrils); cheeks and cheekbones;
mouth and lips; chin and jaw; FACIAL HAIR exactly (where it grows and where the skin is shaved, density, length,
color; say explicitly which areas have NO beard); ears; skin (tone, undertone, texture, any marks, moles, scars);
apparent age; build and neck. Only what is visible and certain, no guesses, no flattery, no name.
Answer in English, one dense paragraph of 120-180 words, no headings, ready to paste into an image prompt."""


def avatar_identity(avatar_id: str, refresh: bool = False) -> str:
    """Descrierea micro-trăsăturilor unui avatar real, scrisă o dată de Claude din pozele lui și păstrată pe avatar."""
    import requests
    a = (db("GET", "avatars", {"id": f"eq.{avatar_id}", "select": "id,identity"}) or [{}])[0]
    if a.get("identity") and not refresh:
        return a["identity"]
    urls = [public_url(u) for u in identity_refs(avatar_id, 5)]
    if not urls:
        return ""
    content = [{"type": "image", "source": {"type": "url", "url": u}} for u in urls]
    content.append({"type": "text", "text": "Describe this man."})
    r = requests.post("https://api.anthropic.com/v1/messages", timeout=180, headers={
        "x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={"model": CLAUDE_MODEL, "max_tokens": 800, "system": IDENTITY_PROMPT,
              "messages": [{"role": "user", "content": content}]})
    r.raise_for_status()
    text = "".join(b.get("text", "") for b in r.json()["content"]).strip()
    db("PATCH", "avatars", {"id": f"eq.{avatar_id}"}, {"identity": text}, prefer="return=minimal")
    return text


@app.function(image=image, secrets=secrets, timeout=600)
def identity_build(avatar_id: str = "", refresh: bool = True):
    """Rulare manuală: python3 -m modal run app.py::identity_build --avatar-id <id> (gol = toate avatarele reale)."""
    ids = [avatar_id] if avatar_id else [a["id"] for a in db("GET", "avatars", {"select": "id"})]
    for i in ids:
        t = avatar_identity(i, refresh)
        print(i, (t[:400] + "…") if t else "(fără poze reale)")


def continuity_text(sb: dict, shot: dict, labels: dict, people: list) -> str:
    """Fișa de continuitate, lipită de sistem la fiecare cadru: aceeași ținută și același loc, cuvânt cu cuvânt."""
    looks = {c.get("avatar_id") or c["id"]: c for c in sb.get("characters") or []}
    out = ""
    for a in people:
        look = (looks.get(a) or {}).get("look")
        if look:
            out += (f" WARDROBE LOCK: {labels.get(a, 'the man')} wears exactly this in every frame of the video, "
                    f"same pieces, colors, fit and accessories, nothing added or removed: {look}")
    loc = next((l for l in sb.get("locations") or [] if l.get("id") == shot.get("location_id")), None)
    if loc:
        out += f" LOCATION LOCK (identical in every frame shot here): {loc['description']}"
    return out


def handle_character_scripts(log: list):
    """characters → keyframes. Oamenii reali: Nano Banana Pro cu până la 10 referințe (portret, planșa feței, poze reale).
    În prompt nu apar numele reale (filtrul Google blochează persoanele cunoscute): PERSOANA A, PERSOANA B."""
    for script in db("GET", "scripts", {"status": "eq.characters", "limit": "5"}):
        cjobs = [j for j in script_jobs(script["id"], ["image.t2i"]) if j["input"].get("role") == "character"]
        if any(j["status"] in ("queued", "running") for j in cjobs):
            continue
        if not take("scripts", script["id"], "characters", "keyframes"):
            continue
        sb = script["storyboard"]
        portraits = {j["input"]["character_id"]: j["output"]["path"] for j in cjobs if j["status"] == "done"}
        looks = {c["id"]: c for c in sb.get("characters") or []}
        ids = sorted({a for s in sb["shots"] for a in real_ids(s.get("avatar_ids"))}
                     | {c["avatar_id"] for c in looks.values() if c.get("avatar_id")})
        avs = {a["id"]: a for a in db("GET", "avatars", {
            "id": f"in.({','.join(ids)})", "select": "id,name,sheet_url"})} if ids else {}
        labels = {}
        for a in ids:
            labels[a] = f"PERSON {chr(65 + len(labels))}"
        rows = []
        for s in sb["shots"]:
            people = []
            for a in real_ids(s.get("avatar_ids")):
                if a not in people:
                    people.append(a)
            for c in shot_chars(s, looks):
                if looks[c].get("avatar_id") and looks[c]["avatar_id"] not in people:
                    people.append(looks[c]["avatar_id"])
            fictional = [c for c in shot_chars(s, looks) if not looks[c].get("avatar_id") and portraits.get(c)]
            per = max(3, 10 // max(1, len(people) + len(fictional)))
            refs, parts = [], []
            for a in people:
                # doar planșele avatarului (testul ed/AV): pozele de telefon amestecate cu planșele trag fața în altă parte
                r = (identity_refs(a, per, ["sheet_detail", "sheet_face", "sheet_general"]) or identity_refs(a, per)
                     or ([avs[a]["sheet_url"]] if avs.get(a, {}).get("sheet_url") else []))
                if r:
                    parts.append(f"images {len(refs) + 1}-{len(refs) + len(r)} all show {labels[a]}, one real man")
                    refs += r
            for c in fictional:
                parts.append(f"image {len(refs) + 1} shows {looks[c].get('name') or c}")
                refs.append(portraits[c])
            for name, url in prop_refs(s.get("props")):  # obiectul exact (bilet, logo, produs), din poza lui
                refs.append(url)
                parts.append(f"image {len(refs)} is the exact {name}: reproduce it exactly, same shape, colors, logo "
                             f"and text, never redesign it")
            refs = refs[:7]  # Nano Banana pe Kie primește cel mult 8 imagini: a 8-a e referința de look, altfel se pierdea
            look = sb.get("look_ref") or LOOK_REF
            if look and refs:
                refs.append(look)
                parts.append(f"image {len(refs)} is only a reference for the photographic look")
            prompt = s["image_prompt"]
            for a in people:  # numele reale ies din prompt, rămân etichetele
                n = avs.get(a, {}).get("name") or ""
                for pat in (f"the man from the reference photo ({n})", f"({n})", n):
                    if n:
                        prompt = prompt.replace(pat, labels[a])
            ident = ""  # fără descrierea feței în cuvinte (03:18, 06:45): textul bate imaginile și dă alt om
            prompt += continuity_text(sb, s, labels, people)
            if refs:
                prompt = (f"Reference images: {'; '.join(parts)}. {ident} Create a NEW photograph in which every PERSON is "
                          f"exactly the same man as in his reference images: identical face shape, eyes, nose, mouth, "
                          f"eyebrows, hairline and haircut, skin, age, facial hair, ears and build. Do not beautify, "
                          f"do not change ethnicity or age, do not copy the reference backgrounds or clothes. "
                          f"Photographic look: {LOOK_TEXT} New photo: {prompt}")
            base = {"prompt": prompt, "width": KEYFRAME_W, "height": KEYFRAME_H, "seed": s["index"] * 101,
                    "script_id": script["id"], "shot_index": s["index"], "role": "start",
                    "t2i_prompt": s["image_prompt"],
                    "out_path": f"scripts/{script['id']}/shot-{s['index']}/start.jpg"}
            if refs:
                rows.append({"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image",
                             "max_attempts": 200,
                             "input": {**base, "refs": refs, "aspect_ratio": "9:16", "resolution": "2K",
                                       "identity": True}})
            else:
                rows.append({"type": "image.t2i", "input": base})
        anchor = anchor_row(script, sb) if sb.get("mode") == "voiceover" else None
        if anchor:
            # rețeta de la 06:50: întâi portretul-ancoră (față spre cameră, plan mediu, ținuta clipului); toate cadrele pornesc din el
            sb["master_shot"], sb["anchor"] = 0, True
            sb["pending_kf"] = rows
            db("PATCH", "scripts", {"id": f"eq.{script['id']}"}, {"storyboard": sb}, prefer="return=minimal")
            rows = [anchor]
        elif sb.get("mode") == "voiceover":
            # cadrul-mamă: primul cadru cu artistul se face singur; celelalte așteaptă și pornesc din el (aceeași față, aceleași haine)
            master = next((r for r in rows if r["type"] == "keyframe.pro" and r["input"].get("identity")), None)
            if master:
                rest = [r for r in rows if r is not master]
                sb["master_shot"] = master["input"]["shot_index"]
                sb["pending_kf"] = rest
                db("PATCH", "scripts", {"id": f"eq.{script['id']}"}, {"storyboard": sb}, prefer="return=minimal")
                rows = [master]
        for r in rows:  # câte unul: PostgREST cere aceleași chei pe toate rândurile unui insert
            db("POST", "jobs", body={"provider": "engine", **r, "script_id": script["id"]}, prefer="return=minimal")
        n_ref = sum(1 for r in rows if r["type"] == "keyframe.pro")
        log.append(f"script {script['id'][:8]}: {len(rows)} cadre-cheie în coadă ({n_ref} cu identitatea completă)")
        kick_engine()


# ───────────── 3. Animarea: ElevenLabs flows/video ─────────────
def script_jobs(script_id: str, types: list[str]) -> list[dict]:
    return db("GET", "jobs", {"script_id": f"eq.{script_id}", "type": f"in.({','.join(types)})",
                              "select": "id,type,status,input,output,error", "order": "created_at"})


def handle_keyframed_scripts(log: list):
    for script in db("GET", "scripts", {"status": "eq.keyframes", "limit": "5"}):
        jobs = [j for j in script_jobs(script["id"], ["keyframe", "keyframe.pro", "image.t2i"])
                if j["input"].get("role") != "character"]
        if script["storyboard"].get("pending_kf"):
            if QC_ON and qc_keyframes(script, jobs, log):
                continue  # cadrul-mamă respins se reface întâi: restul cadrelor pornesc doar dintr-un cadru-mamă bun
            release_from_master(script, jobs, log)
            continue
        for j in jobs:
            if j["type"] == "keyframe.pro" and j["status"] == "failed" and j["input"].get("identity"):
                # cadru cu oameni reali: fără rezervă care pierde fața; o reîncercare cu promptul simplificat, apoi stop
                if not j["input"].get("retry"):
                    inp = {**j["input"], "retry": 1, "prompt": j["input"]["prompt"].split(" New photo: ")[0]
                           + " New photo: a cinematic film still, " + re.sub(r"\b(prison|inmate|tattoo\w*|shirt open\w*|chest)\b",
                                                                              "", j["input"]["t2i_prompt"], flags=re.I)}
                    db("POST", "jobs", body={"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image",
                                            "max_attempts": 200, "script_id": script["id"], "input": inp},
                       prefer="return=minimal")
                    db("PATCH", "jobs", {"id": f"eq.{j['id']}"}, {"type": "keyframe.failed"}, prefer="return=minimal")
                    log.append(f"cadrul {inp.get('shot_index')}: blocat ({(j.get('error') or '')[:80]}), reîncercat simplificat")
                    j["status"] = "replaced"
                continue
            if j["type"] in ("keyframe", "keyframe.pro") and j["status"] == "failed":
                # rezerva: dacă Qwen pică, cadrul se face pe Z-Image, fără referințe, ca să nu se oprească clipul
                inp = {k: v for k, v in j["input"].items() if k != "refs"}
                inp["prompt"] = inp.get("t2i_prompt") or inp["prompt"]
                db("POST", "jobs", body={"type": "image.t2i", "provider": "engine", "script_id": script["id"],
                                        "input": {**inp, "fallback_of": j["id"]}}, prefer="return=minimal")
                db("PATCH", "jobs", {"id": f"eq.{j['id']}"}, {"type": "keyframe.failed"}, prefer="return=minimal")
                log.append(f"cadrul {inp.get('shot_index')}: Qwen a eșuat ({(j.get('error') or '')[:120]}), refăcut pe Z-Image")
                j["status"] = "replaced"
                kick_engine()
        jobs = [j for j in jobs if j["status"] != "replaced"]
        if any(j["status"] == "failed" for j in jobs):
            db("PATCH", "scripts", {"id": f"eq.{script['id']}"}, {"status": "failed"}, prefer="return=minimal")
            log.append(f"script {script['id'][:8]}: un cadru-cheie a eșuat")
            continue
        if QC_ON and not script["storyboard"].get("keyframes_approved") and qc_keyframes(script, jobs, log):
            continue  # un cadru a fost respins și se reface, sau mai sunt cadre de inspectat
        if not jobs or any(j["status"] != "done" for j in jobs):
            continue
        if any(j["input"].get("identity") for j in jobs) and not script["storyboard"].get("keyframes_approved"):
            # cadre cu oameni reali: animarea pornește doar după ce omul aprobă cadrele-cheie (Dennis, 18:38)
            if take("scripts", script["id"], "keyframes", "hold"):
                log.append(f"script {script['id'][:8]}: cadrele-cheie gata, așteaptă aprobarea (hold)")
            continue
        if not take("scripts", script["id"], "keyframes", "videos"):
            continue
        frames = {}
        for j in jobs:
            frames.setdefault(j["input"]["shot_index"], {})[j["input"].get("role", "start")] = j["output"]["path"]
        rows, talks = [], []
        for s in script["storyboard"]["shots"]:
            f = frames.get(s["index"], {})
            people = list(dict.fromkeys(real_ids(s.get("avatar_ids"))))
            speaker = next((d["avatar_id"] for d in s.get("dialogue") or [] if d.get("avatar_id") in people
                            and has_voice(d["avatar_id"])), None)
            if speaker and f.get("start"):
                # replica artistului: vocea lui (v4) + OmniHuman pe cadrul-cheie, nu vocea inventată de modelul video
                talks.append({"type": "talk.generate", "provider": "kie", "script_id": script["id"], "avatar_id": speaker,
                              "max_attempts": 200,  # fiecare verificare la Kie consumă o încercare
                              "input": {"shot_index": s["index"], "avatar_id": speaker, "image": f["start"],
                                        "line": " ".join(d["line"] for d in s["dialogue"] if d.get("avatar_id") == speaker),
                                        # fără acțiunea cadrului (08:45: „pe plajă” l-a făcut să plece din cadru)
                                        "prompt": "A real man talking straight to the camera, staying in place, facing the "
                                                  "lens the whole time, small natural head movements and expressions, "
                                                  "normal speed; he does not turn away or walk."}})
                continue
            refs, who = [], []
            for a in people:  # pozele reale ale fiecărei persoane: modelul îi știe fața din toate unghiurile
                # doar portretele din planșe (test 04:55): pozele de telefon îi schimbau hainele (geaca bleumarin) în video
                r = identity_refs(a, 2, ["sheet_face", "sheet_detail"])
                if r:
                    who.append(f"images {len(refs) + 2}-{len(refs) + 1 + len(r)} show only the face of the same person; "
                               f"his clothes, place and light come only from image 1")
                    refs += r
            for name, url in prop_refs(s.get("props")):
                refs.append(url)
                who.append(f"image {len(refs) + 1} is the exact {name}, keep its shape, colors, logo and text exactly")
            if script["storyboard"].get("mode") == "voiceover":
                refs = []  # doar cadrul-cheie aprobat (test 05:00: referințele schimbau hainele și fața în timpul cadrului)
            prompt = video_prompt(s, script["storyboard"])
            if refs:
                prompt = (f"Image 1 is the first frame: the place, the light, the camera and the look of the whole "
                          f"video. {'; '.join(who)}: his face must be exactly this face at every angle. "
                          f"Start exactly on image 1. {prompt}")
            rows.append({"type": "video.generate", "provider": "elevenlabs", "script_id": script["id"],
                         "max_attempts": 200, "input": {"shot_index": s["index"], "start": f.get("start"),
                                                        "end": f.get("end"), "route": s["route"],
                                                        "refs": refs[:9], "prompt": prompt}})
        if rows:
            db("POST", "jobs", body=rows, prefer="return=minimal")
        if talks:
            db("POST", "jobs", body=talks, prefer="return=minimal")
        log.append(f"script {script['id'][:8]}: {len(rows)} cadre la animat, {len(talks)} replici vorbite")


# ───────────── 2b. Inspectorul de continuitate (13 dec, 06:30) ─────────────
# Fiecare cadru-cheie gata e comparat de Claude cu cadrul-mamă, cu planșa avatarului și cu recuzita. Dacă fața, ținuta,
# mâinile, locul sau obiectul nu se potrivesc, cadrul e respins și refăcut: întâi o editare țintită a cadrului
# («repară doar asta»), apoi o regenerare cu corecția în prompt. După QC_MAX încercări rămâne cel mai nou, marcat, iar
# omul decide la aprobare. Orice eroare a inspectorului lasă cadrul să treacă (nu oprește clipul). QC=0 îl oprește.
QC_ON = os.environ.get("QC", "1") == "1"
QC_MAX = int(os.environ.get("QC_MAX", "2"))
QC_MIN = {"cast": 8, "face": 8, "outfit": 8, "hands": 7, "background": 7, "props": 7}
QC_SYSTEM = """You are the continuity supervisor of a film shoot. You compare a CANDIDATE frame with reference images \
and decide whether it can be cut next to them without the viewer noticing a change. You compare only visible features \
between the images; you never name or identify anyone. Score each criterion 0-10, or null when it cannot be judged \
(e.g. no face visible, no hands visible, no prop expected, no reference for it):
- cast: exactly the people the shot expects are in frame. If the shot expects NO person and anyone (or any hand) is visible, score 0. If it expects the man and he is missing, score 0. Otherwise 10.
- face: judged first against the MASTER frame, then the identity reference: same face shape, hairline, haircut, eyebrows, eyes, nose, mouth, facial hair (where it grows and where it is shaved), ears, skin tone and apparent age as the identity references. 10 = clearly the same man, 6 = a look-alike, 3 = a different man.
- outfit: the same garments, colors, fit, layers and accessories (chain, watch, rings, glasses, cap) as the MASTER frame and the wardrobe text. Any changed, added or missing piece is at most 5.
- hands: every visible hand has five natural fingers, plausible anatomy and a natural grip; nothing fused, doubled or melted.
- background: the same place, objects, light direction, time of day and color palette as the MASTER frame when both are in the same location; null when the locations differ and there is no location text.
- props: each prop looks exactly like its reference image: shape, colors, logo and text, readable and not redesigned.
Also list `artifacts`: any other tell-tale AI defect (plastic skin, HDR glow, warped text, extra limbs).
Answer with one JSON object only, no prose:
{"cast": n, "face": n|null, "outfit": n|null, "hands": n|null, "background": n|null, "props": n|null, "artifacts": ["..."],
 "fix": "one precise instruction in English for an image editor, naming only what must change and what it must become; empty if nothing"}"""


def qc_img(path: str) -> dict:
    """Miniatura (720 px) ajunge pentru comparație și ține cererea mică; cadrele 2K întregi depășesc limita de imagine."""
    return {"type": "image", "source": {"type": "url", "url": public_url(thumb_path(path))}}


def inspect_keyframe(sb: dict, job: dict, master_path: str | None) -> dict:
    """Întoarce {scores, pass, fix, artifacts}. Cadrul-mamă e comparat doar cu planșele; restul și cu cadrul-mamă."""
    import requests
    inp = job["input"]
    shot = next((s for s in sb["shots"] if s["index"] == inp.get("shot_index")), {})
    people = list(dict.fromkeys(real_ids(shot.get("avatar_ids"))))
    content = [{"type": "text", "text": "CANDIDATE frame:"}, qc_img(job["output"]["path"])]
    same_loc = True
    if master_path and master_path != job["output"]["path"]:
        m = next((s for s in sb["shots"] if s["index"] == sb.get("master_shot")), {})
        same_loc = m.get("location_id") == shot.get("location_id")
        content += [{"type": "text", "text": "MASTER frame (approved; the outfit reference"
                     + (", same location" if same_loc else ", but a DIFFERENT location: background is judged only "
                        "against the location text") + "):"}, qc_img(master_path)]
    for a in people:
        for r in identity_refs(a, 2, ["sheet_detail", "sheet_face"]):
            content += [{"type": "text", "text": "Identity reference (face only; ignore its clothes and background):"},
                        qc_img(r)]
    for name, url in prop_refs(shot.get("props")):
        content += [{"type": "text", "text": f"Prop reference, the exact {name}:"},
                    {"type": "image", "source": {"type": "url", "url": public_url(url)}}]
    artists = people or [c["avatar_id"] for c in sb.get("characters") or [] if c.get("avatar_id")]
    expect = "the man (or the part of him the shot describes)" if people else "NO person at all"
    content.append({"type": "text", "text": f"Shot: {shot.get('size')}, {shot.get('action')}. Expected in frame: {expect}."
                    f"{continuity_text(sb, shot, {}, artists)} Score the CANDIDATE now."})
    r = requests.post("https://api.anthropic.com/v1/messages", timeout=120, headers={
        "x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={"model": CLAUDE_MODEL, "max_tokens": 700, "system": QC_SYSTEM,
              "messages": [{"role": "user", "content": content}]})
    r.raise_for_status()
    data = r.json()
    text = "".join(b.get("text", "") for b in data["content"])
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise RuntimeError(f"inspectorul nu a răspuns cu JSON ({data.get('stop_reason')}): {text[:160]}")
    res = json.loads(m.group(0))
    scores = {k: res.get(k) for k in QC_MIN}
    failed = [k for k, v in scores.items() if isinstance(v, (int, float)) and v < QC_MIN[k]]
    u = data.get("usage", {})
    return {"scores": scores, "failed": failed, "pass": not failed, "fix": (res.get("fix") or "").strip(),
            "artifacts": res.get("artifacts") or [],
            "cost_usd": round(u.get("input_tokens", 0) / 1e6 * 5 + u.get("output_tokens", 0) / 1e6 * 25, 4)}


def qc_keyframes(script: dict, jobs: list, log: list) -> bool:
    """Inspectează cadrele-cheie gata și neinspectate (cel mult 3 pe pas). True = mai e de așteptat (inspecții sau refaceri)."""
    sb = script["storyboard"]
    done = [j for j in jobs if j["type"] == "keyframe.pro" and j["status"] == "done" and (j.get("output") or {}).get("path")]
    mj = next((j for j in done if j["input"].get("shot_index") == sb.get("master_shot")), None)
    master_path = mj["output"]["path"] if mj else None
    todo = [j for j in done if "qc" not in j["output"] and not j["input"].get("anchor_of")]  # ancora o judecă omul
    busy = False
    for j in todo[:3]:
        inp, n = j["input"], int(j["input"].get("qc_try") or 0)
        try:
            qc = inspect_keyframe(sb, j, master_path)
        except Exception as e:  # inspectorul nu oprește niciodată clipul
            qc = {"pass": True, "error": str(e)[:200]}
        qc["try"] = n
        out = {**j["output"], "qc": qc}
        if qc["pass"] or n >= QC_MAX or not qc.get("fix"):
            qc["final"] = True
            db("PATCH", "jobs", {"id": f"eq.{j['id']}"}, {"output": out}, prefer="return=minimal")
            j["output"] = out
            log.append(f"inspector, cadrul {inp.get('shot_index')}: {'trecut' if qc['pass'] else 'lăsat omului'} "
                       f"{json.dumps(qc.get('scores') or qc.get('error'))}")
            continue
        # respins: se reface. Prima oară editare țintită pe cadrul respins; a doua oară regenerare cu corecția în prompt
        base = inp.get("out_base") or inp["out_path"].rsplit(".", 1)[0]
        new = {**inp, "qc_try": n + 1, "qc_fix": qc["fix"], "out_base": base, "out_path": f"{base}-r{n + 1}.png",
               "prompt_orig": inp.get("prompt_orig") or inp["prompt"], "refs_orig": inp.get("refs_orig") or inp.get("refs") or []}
        if n == 0:
            shot = next((s for s in sb["shots"] if s["index"] == inp.get("shot_index")), {})
            refs, parts = [j["output"]["path"]], ["image 1 is the photo to correct"]
            if master_path and master_path != j["output"]["path"]:
                refs.append(master_path)
                parts.append(f"image {len(refs)} is an approved frame of the same video: " + (
                    "the same man and exactly his clothes and accessories" if real_ids(shot.get("avatar_ids")) else
                    "use it only for the place and light; the man in it must NOT appear in the corrected photo"))
            for a in dict.fromkeys(real_ids(shot.get("avatar_ids"))):
                r = identity_refs(a, 2, ["sheet_detail", "sheet_face"])
                if r:
                    parts.append(f"images {len(refs) + 1}-{len(refs) + len(r)} show his real face")
                    refs += r
            for name, url in prop_refs(shot.get("props")):
                refs.append(url)
                parts.append(f"image {len(refs)} is the exact {name}")
            new["refs"] = refs[:8]
            new["prompt"] = (f"Reference images: {'; '.join(parts)}. Edit image 1 and return the same photograph: same "
                             f"framing, pose, place, light, colors and photographic look, pixel for pixel wherever possible. "
                             f"Change ONLY this: {qc['fix']} Everything else stays untouched. Natural skin like a real "
                             f"photo, no retouching, no HDR.")
        else:
            new["refs"] = new["refs_orig"]
            new["prompt"] = f"{new['prompt_orig']} CRITICAL, the previous attempt failed on this: {qc['fix']}"
        db("POST", "jobs", body={"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image",
                                "max_attempts": 200, "script_id": script["id"], "input": new}, prefer="return=minimal")
        db("PATCH", "jobs", {"id": f"eq.{j['id']}"}, {"type": "keyframe.rejected", "output": out}, prefer="return=minimal")
        db("POST", "jobs", body={"type": "keyframe.qc", "status": "done", "provider": "anthropic", "model": CLAUDE_MODEL,
                                "cost_usd": qc.get("cost_usd") or 0, "script_id": script["id"], "worker_id": WORKER_ID,
                                "input": {"shot_index": inp.get("shot_index"), "try": n}, "output": qc},
           prefer="return=minimal")
        j["status"] = "replaced"
        busy = True
        log.append(f"inspector, cadrul {inp.get('shot_index')}: respins ({', '.join(qc['failed'])}), refăcut: {qc['fix'][:140]}")
    return busy or len(todo) > 3


def has_voice(avatar_id: str) -> bool:
    return bool((db("GET", "avatars", {"id": f"eq.{avatar_id}", "select": "voice_id"}) or [{}])[0].get("voice_id"))


def release_from_master(script: dict, jobs: list, log: list):
    """Faza a doua a cadrelor-cheie în modul voiceover: după cadrul-mamă, restul cadrelor îl primesc ca referință,
    ca artistul să aibă aceeași față, păr și ținută, iar locul aceeași lumină și culori."""
    sb = script["storyboard"]
    mj = next((j for j in jobs if j["input"].get("shot_index") == sb.get("master_shot")), None)
    if not mj or mj["status"] in ("queued", "running"):
        return
    if mj["status"] != "done":  # cadrul-mamă a eșuat: restul pleacă așa cum erau, ca să nu se oprească clipul
        rows = sb["pending_kf"]
    elif sb.get("anchor"):
        rows = [from_anchor(sb, r, mj["output"]["path"]) for r in sb["pending_kf"]]
    else:
        # 13 dec, 06:55: fiecare cadru e ALTĂ FOTOGRAFIE DIN ACEEAȘI ȘEDINȚĂ, pornită din cadrul-mamă (imaginea 1), nu o
        # poză nouă din planșe + text. Testul 6a335171: cu planșele primele și descrierea feței în cuvinte, fața și ceasul
        # se schimbau de la cadru la cadru, iar cadrul fără om îl copia pe om din cadrul-mamă.
        mpath = mj["output"]["path"]
        loc_of = {s["index"]: s.get("location_id") for s in sb["shots"]}
        names = [c.get("name") for c in sb.get("characters") or [] if c.get("avatar_id") and c.get("name")]
        rows = []
        for r in sb["pending_kf"]:
            inp = dict(r["input"])
            shot = next((s for s in sb["shots"] if s["index"] == inp.get("shot_index")), {})
            people = list(dict.fromkeys(real_ids(shot.get("avatar_ids"))))
            same = loc_of.get(shot.get("index")) == loc_of.get(sb.get("master_shot"))
            desc = re.sub(r"the man from the reference photo(\s*\([^)]*\))?", "the man from image 1",
                          inp.get("t2i_prompt") or inp["prompt"])
            for n in names:  # numele reale nu ajung la modelul de imagine
                desc = desc.replace(f"({n})", "").replace(n, "the man from image 1")
            refs, parts = [mpath], []
            if people:
                for a in people:
                    face = identity_refs(a, 1, ["sheet_detail"])
                    if face:
                        refs += face
                        parts.append(f"Image {len(refs)} is a close portrait of the same man, only to check the fine detail "
                                     f"of his face; ignore its clothes, light and background.")
                who = ("It shows the SAME man as image 1: identical face, head shape, hairline, haircut and hair volume, "
                       "eyebrows, eyes, nose, mouth, facial hair, skin tone, age and build, and exactly the same clothes "
                       "and accessories (same shirt, t-shirt, trousers, chain, the same watch on the same wrist). "
                       "Do not beautify, slim, age or restyle him.")
            else:
                who = ("NO person, no hand and no body part appears anywhere in this photo: the man from image 1 is not "
                       "in it.")
            for name, url in prop_refs(shot.get("props")):
                refs.append(url)
                parts.append(f"Image {len(refs)} is the exact {name}: reproduce it exactly, same shape, colors, logo and "
                             f"text, never redesign it.")
            place = ("It is taken in the SAME place as image 1, in the same minute: the same sky, sun position, light, "
                     "colors, sand and the same objects where they stand in image 1; only the camera position and "
                     "framing change." if same else
                     "It is taken in a DIFFERENT place, described below; keep only the photographic look of image 1.")
            inp["refs"] = refs[:8]
            inp["prompt"] = (f"Image 1 is an approved photograph from a film shoot. {' '.join(parts)} Create ANOTHER "
                             f"photograph from the same shoot, taken by the same camera a moment later. {who} {place} "
                             f"Natural skin exactly like a real photo, no retouching, no HDR. The new photograph: {desc}"
                             f"{continuity_text(sb, shot, {}, people)}")
            inp["from_master"] = True
            rows.append({"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image",
                         "max_attempts": 200, "input": {**inp, "aspect_ratio": "9:16", "resolution": "2K"}})
    for r in rows:
        db("POST", "jobs", body={"provider": "engine", **r, "script_id": script["id"]}, prefer="return=minimal")
    sb.pop("pending_kf", None)
    db("PATCH", "scripts", {"id": f"eq.{script['id']}"}, {"storyboard": sb}, prefer="return=minimal")
    log.append(f"script {script['id'][:8]}: cadrul-mamă gata, {len(rows)} cadre pornite din el")


# ───────────── Rețeta cadrelor-cheie (06:50, testată: ancora + birou + plajă, același om și aceleași haine) ─────────────
ANCHOR_TAIL = (" Shot on a cinema camera, 50mm lens, face in sharp focus, natural colors, natural skin exactly like a real "
               "photo, no retouching, no HDR, no grain. Light only from real sources in the scene, mostly one window from "
               "the side: uneven, one side of the face clearly darker, deep natural shadows, nothing evenly lit. "
               "A real lived-in place with small imperfections, not a clean render.")
# finisaj foto pe video, după generare (nu atinge identitatea): moliciune de obiectiv, culori reale, granulație
REAL_FINISH = ("gblur=sigma=0.45,eq=contrast=1.04:saturation=0.88,"
               "colorbalance=rs=0.015:bs=-0.02:rh=0.02:bh=-0.025,noise=c0s=8:c1s=3:c2s=3:allf=t+u,vignette=angle=PI/6")
# ce strică fața când apare în promptul regizorului: granulație, blur, focus moale, pori, culori de film, ochi închiși
BAD = re.compile(r"[^.]*\b(grain|ISO \d+|motion blur|soft focus|focus a touch soft|pores|sweat|color negative|"
                 r"lifted blacks|desaturated|film stock|chromatic|vignett\w*|halation|HDR)\b[^.]*\.?", re.I)
FIX = [(r"\beyes (half[- ])?closed\b|\bclosed eyes\b", "eyes open"), (r",?\s*\bexhal\w*\b", ""),
       (r",?\s*\bhead tilted back\b", ""), (r"\bin profile\b", "three-quarters toward the camera")]


def clean_shot_prompt(p: str, names: list) -> str:
    p = re.sub(r"the man from the reference photo(\s*\([^)]*\))?", "PERSON A", p or "", flags=re.I)
    for n in names:
        if n:
            p = re.sub(rf"\b{re.escape(n)}\b", "PERSON A", p)
    p = re.sub(r"(\d)\.(\d)", r"\1§\2", p)  # f/2.0 nu e sfârșit de propoziție
    p = BAD.sub("", p)
    p = re.sub(r"\b(Not a render|no plastic skin|no perfect symmetry)[^.]*\.?", "", p, flags=re.I)
    for pat, rep in FIX:
        p = re.sub(pat, rep, p, flags=re.I)
    return re.sub(r"\s{2,}", " ", p.replace("§", ".")).strip()


def anchor_row(script: dict, sb: dict) -> dict | None:
    """Portretul-ancoră al artistului: față spre cameră, plan mediu, ținuta clipului, lumina primului loc."""
    shots = sb["shots"]
    a = next((x for s_ in shots for x in real_ids(s_.get("avatar_ids"))), None)
    if not a:
        return None
    refs = identity_refs(a, 3, ["sheet_detail", "sheet_face", "sheet_general"])
    if not refs:
        return None
    look = next((c.get("look") for c in sb.get("characters") or [] if c.get("avatar_id") == a or c.get("id") == a), "")
    first = next((s_ for s_ in shots if a in (s_.get("avatar_ids") or [])), shots[0])
    loc = next((l["description"] for l in sb.get("locations") or [] if l.get("id") == first.get("location_id")), "")
    av = (db("GET", "avatars", {"id": f"eq.{a}", "select": "face_note,wardrobe"}) or [{}])[0]
    upper = (av.get("wardrobe") or look or "").split(",")[0]  # în portret se vede doar partea de sus; fără ceas, fără adjective
    beard = f" ({av['face_note']})" if av.get("face_note") else ""
    refs.append(LOOK_REF)
    # promptul ancorei v3 (07:35), verificat: același om ca planșa și aceeași haină
    prompt = (f"Images 1-{len(refs) - 1} show the same real man, PERSON A: copy his face, head shape, hairline, haircut, "
              f"eyebrows, eyes, nose, mouth, facial hair{beard}, ears, skin tone, age and build exactly. Ignore the "
              f"backgrounds of images 1-{len(refs) - 1}. Image {len(refs)} is only a reference for the photographic look. "
              f"New photo: medium close-up portrait of PERSON A, head and shoulders, facing the camera straight on, "
              f"relaxed neutral expression, eyes open looking into the lens, face in sharp focus and well lit. "
              f"He wears {upper}. Plain, softly lit neutral background, out of focus. Soft daylight. Shot on a cinema "
              f"camera, 50mm lens at f/2.8, natural colors, natural skin exactly like a real photo, no retouching, "
              f"no HDR, no grain.")
    return {"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image", "max_attempts": 200,
            "input": {"prompt": prompt, "refs": refs, "aspect_ratio": "9:16", "resolution": "2K", "identity": True,
                      "shot_index": 0, "role": "start", "anchor_of": a,
                      "out_path": f"scripts/{script['id']}/anchor.png"}}


def from_anchor(sb: dict, r: dict, apath: str) -> dict:
    """Un cadru de poveste pornit din ancoră: imaginea 1 = el și hainele lui, planșele = fața, promptul scurt și curat."""
    inp = dict(r["input"])
    shot = next((s_ for s_ in sb["shots"] if s_["index"] == inp.get("shot_index")), {})
    people = list(dict.fromkeys(real_ids(shot.get("avatar_ids"))))
    names = [c.get("name") for c in sb.get("characters") or [] if c.get("avatar_id")]
    body = clean_shot_prompt(shot.get("image_prompt") or inp.get("t2i_prompt") or "", names)
    artists = [c["avatar_id"] for c in sb.get("characters") or [] if c.get("avatar_id")]
    lock = continuity_text(sb, shot, {a: "PERSON A" for a in artists}, people or artists)
    refs = [apath]
    if people:
        face = identity_refs(people[0], 2, ["sheet_detail", "sheet_face"])
        fn = (db("GET", "avatars", {"id": f"eq.{people[0]}", "select": "face_note"}) or [{}])[0].get("face_note")
        head = (f"Image 1 is PERSON A in this video: copy his face, hair, facial hair{f' ({fn})' if fn else ''} and his "
                f"exact clothes from it. "
                + (f"Images 2-{1 + len(face)} show the same man's real face: keep the face identical to them; ignore "
                   f"their backgrounds and clothes. " if face else ""))
        refs += face
    else:
        head = ("Image 1 shows the man of this video and his exact clothes: if any part of him is visible (hands, "
                "sleeves, back), it matches image 1; do not show his face unless the shot describes it. ")
    for name, url in prop_refs(shot.get("props")):
        refs.append(url)
        head += f"Image {len(refs)} is the exact {name}: reproduce it exactly, never redesign it. "
    prompt = f"{head}New photo: {body}{lock}{ANCHOR_TAIL}"
    return {"type": "keyframe.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image", "max_attempts": 200,
            "input": {**{k: v for k, v in inp.items() if k not in ("width", "height", "seed")}, "prompt": prompt,
                      "refs": refs[:8], "aspect_ratio": "9:16", "resolution": "2K", "identity": bool(people)}}


def video_prompt(shot: dict, sb: dict) -> str:
    lines = " ".join(f'Character says in Romanian, clearly and naturally: \"{d["line"]}\"'
                     for d in shot.get("dialogue") or [])
    vl = sb.get("visual_language") or {}
    # rețeta de realism (Dennis, 02:00): o mișcare simplă și reală, viteză normală, cameră de cinema, look-ul primului cadru
    if sb.get("mode") == "voiceover":  # nimeni nu vorbește; mișcare mică, omul și hainele nu se schimbă
        return (f"A real moment from a music video, filmed on a cinema camera with a 50mm lens, handheld with a very "
                f"slight natural sway. {shot['motion_prompt']} Small, calm, natural movement at normal real-life speed; "
                f"no one speaks, mouth closed or relaxed. The person, face, hair, clothes, place, light and colors stay "
                f"exactly as in the first frame for the whole shot; nothing new appears. Natural skin, no retouching. "
                f"Sound: {shot.get('sfx') or 'natural room tone'}. No music, no voices. Vertical 9:16.").strip()
    return (f"A real moment from a music video, filmed on a cinema camera with a 50mm lens, handheld with a very slight "
            f"natural sway. {shot['motion_prompt']} {lines} Everything moves at normal real-life speed like ordinary "
            f"footage, no slow motion, no dramatic camera move. Light and colors stay exactly as in the first frame. "
            f"Keep the face, hair, facial hair, body and clothes exactly as in the first frame. Natural skin, no "
            f"retouching. Sound: {shot.get('sfx') or 'natural room tone'}. No music. Vertical 9:16.").strip()


def el(method: str, path: str, body=None):
    import requests
    r = requests.request(method, f"{EL_API}{path}", json=body, timeout=120,
                         headers={"xi-api-key": (os.environ.get("ELEVENLABS_VIDEO_API_KEY") if path.startswith("/flows/video")
                                                 else None) or os.environ["ELEVENLABS_API_KEY"],
                                  "Content-Type": "application/json"})
    return r.status_code, (r.json() if r.text and r.headers.get("content-type", "").startswith("application/json")
                           else {"raw": r.text[:300]})


def img_ref(path: str) -> dict:
    import requests
    data = requests.get(public_url(path), timeout=60).content
    mime = "image/png" if path.lower().endswith(".png") else "image/jpeg"
    return {"type": "inline_base64", "content_base64": base64.b64encode(data).decode(), "mime_type": mime}


_HF_AUTH = {}  # varianta de autentificare care a mers (o dată găsită, rămâne)


def _hf_variants():
    clean = lambda v: (v or "").strip().strip('"').strip("'").strip()
    kid, sec, one = clean(os.environ.get("HF_API_KEY_ID")), clean(os.environ.get("HF_API_KEY_SECRET")), clean(os.environ.get("HF_API_KEY"))
    pair = one or f"{kid}:{sec}"
    out = []
    for base in ("https://api.higgsfield.ai", "https://platform.higgsfield.ai"):
        out += [(base, {"Authorization": f"Key {pair}"}),
                (base, {"hf-api-key": kid, "hf-secret": sec}),
                (base, {"Authorization": f"Bearer {sec or one}"}),
                (base, {"Authorization": f"Key {sec}"})]
    return out


def hf(method: str, path: str, body=None):
    """API-ul Higgsfield. Încearcă variantele de autentificare și de bază (docs diferă între api. și platform.)
    până găsește una care nu dă 401/403; un 401 nu pornește nicio generare, deci încercarea nu costă."""
    import requests, uuid
    variants = [_HF_AUTH["v"]] if _HF_AUTH.get("v") else _hf_variants()
    last = None
    for base, auth in variants:
        h = {**auth, "Content-Type": "application/json"}
        if method == "POST":
            h["Idempotency-Key"] = str(uuid.uuid4())
        url = path if path.startswith("http") else f"{base}{path}"
        r = requests.request(method, url, json=body, headers=h, timeout=120)
        if r.status_code in (401, 403):
            last = f"{r.status_code}: {r.text[:150]}"
            continue
        _HF_AUTH["v"] = (base, auth)
        if r.status_code >= 300:
            raise RuntimeError(f"Higgsfield {r.status_code} ({base}): {r.text[:300]}")
        return r.json()
    raise RuntimeError(f"Higgsfield: nicio variantă de autentificare nu merge, ultima {last}")


def hf_submit(inp: dict, d: float, resolution: str) -> str:
    """Seedance 2.5 image-to-video pe Higgsfield: cadrul-cheie e primul cadru (și încadrarea 9:16), sunet nativ."""
    body = {"image_url": public_url(inp["start"]), "prompt": inp["prompt"],
            "duration": max(4, min(30, round(d))), "resolution": resolution, "generate_audio": True}
    if inp.get("end"):
        body["end_image_url"] = public_url(inp["end"])
    res = hf("POST", "/bytedance/seedance-2.5/image-to-video", body)
    return res["request_id"]


def hf_poll(request_id: str) -> dict:
    """Întoarce {status, content_url, error} în forma pe care o așteaptă handle_video_jobs."""
    res = hf("GET", f"/requests/{request_id}/status")
    st = res.get("status")
    if st == "completed":
        return {"status": "completed", "content_url": (res.get("video") or {}).get("url")}
    if st in ("failed", "nsfw", "canceled"):
        return {"status": "failed", "failure_reason": st, "error_message": json.dumps(res)[:300]}
    return {"status": "generating"}


def kie(method: str, path: str, body=None) -> dict:
    import requests
    r = requests.request(method, f"{KIE_API}{path}", json=body, timeout=120,
                         headers={"Authorization": f"Bearer {os.environ['KIE_API_KEY']}", "Content-Type": "application/json"})
    res = r.json()
    if res.get("code") != 200:  # Kie întoarce erorile cu HTTP 200 și `code` în corp
        raise RuntimeError(f"kie {res.get('code')}: {res.get('msg')}")
    return res.get("data") or {}


def kie_submit(model: str, inp: dict, d: float) -> str:
    """Image-to-video pe Kie.ai: cadrul-cheie e primul cadru, 9:16, 720p (cel mai bun raport calitate/cost)."""
    refs = inp.get("refs") or []
    body = {"model": KIE_MODELS[model], "input": {"prompt": inp["prompt"], "duration": max(4, min(30, round(d))),
                                                  "aspect_ratio": "9:16"}}
    if refs:
        # modul cu referințe: cadrul-cheie (scena) + pozele reale ale avatarului, ca modelul să-i știe fața din toate unghiurile.
        # Nu se poate combina cu first_frame_url; promptul spune care imagine e scena de început și care e persoana.
        body["input"]["reference_image_urls"] = [public_url(inp["start"])] + [public_url(r) for r in refs][:9]
    else:
        body["input"]["first_frame_url"] = public_url(inp["start"])
        if inp.get("end"):
            body["input"]["last_frame_url"] = public_url(inp["end"])
    if model == "kie-wan-3":
        body["input"].update({"resolution": "720P", "audio": True})
    else:  # Seedance 2.5 cu prim-cadru acceptă doar „adaptive”; cadrul-cheie e deja 9:16
        body["input"].update({"resolution": "720p", "generate_audio": True})
        if not refs:
            body["input"]["aspect_ratio"] = "adaptive"
    return kie("POST", "/jobs/createTask", body)["taskId"]


def kie_poll(task_id: str) -> dict:
    d = kie("GET", f"/jobs/recordInfo?taskId={task_id}")
    if d.get("state") == "success":
        urls = json.loads(d.get("resultJson") or "{}").get("resultUrls") or []
        return {"status": "completed", "content_url": urls[0] if urls else None,
                "credits": d.get("creditsConsumed")}
    if d.get("state") == "fail":
        return {"status": "failed", "failure_reason": d.get("failCode"), "error_message": d.get("failMsg")}
    return {"status": "generating"}


def submit_video(inp: dict) -> tuple[str, str, float]:
    """Încearcă modelele din lanțul routerului; un model refuzat (422/403/404) nu costă nimic."""
    r = inp["route"]
    errors = []
    for model in r["chain"]:
        d = r["duration_s"]
        if model.startswith("kie-"):
            try:
                return model, "kie:" + kie_submit(model, inp, d), max(4, min(30, round(d)))
            except Exception as e:
                errors.append(f"{model}: {e}")
                continue
        if model.startswith("hf-"):
            try:
                return model, "hf:" + hf_submit(inp, d, r["resolution"]), max(4, min(30, round(d)))
            except Exception as e:
                errors.append(f"{model}: {e}")
                continue
        if model.startswith("veo"):
            d = min((4, 6, 8), key=lambda x: (x < d, abs(x - d)))
        if model.startswith("kling"):
            d = max(3, min(30, round(d)))
        body = {"model_id": model, "prompt": inp["prompt"], "duration_secs": d, "resolution": r["resolution"],
                "generate_audio": True, "start_frame": img_ref(inp["start"])}
        body["aspect_ratio"] = "auto" if model.startswith("bytedance") else "9:16"
        if inp.get("end"):
            body["end_frame"] = img_ref(inp["end"])
        code, res = el("POST", "/flows/video", body)
        if code < 300 and res.get("id"):
            return model, res["id"], d
        errors.append(f"{model}: {code} {json.dumps(res)[:200 if code != 422 else 2500]}")
    raise RuntimeError(" | ".join(errors))


def handle_video_jobs(log: list):
    import requests
    for _ in range(20):
        job = (rpc("claim_job", {"p_worker": WORKER_ID, "p_types": ["video.generate"]}) or [None])[0]
        if not job:
            break
        inp, out = job["input"], job.get("output") or {}
        try:
            if not out.get("generation_id"):
                model, gen_id, d = submit_video(inp)
                out = {"generation_id": gen_id, "model": model, "duration_s": d, "submitted_at": time.time()}
            if out["generation_id"].startswith("kie:"):
                res = kie_poll(out["generation_id"][4:])
            elif out["generation_id"].startswith("hf:"):
                res = hf_poll(out["generation_id"][3:])
            else:
                code, res = el("GET", f"/flows/video/{out['generation_id']}")
            status = res.get("status")
            if status == "failed":
                raise RuntimeError(f"{res.get('failure_reason')}: {res.get('error_message')}")
            if status != "completed":
                # încă se generează: înapoi în coadă peste 20 s, cu generation_id păstrat (nu se mai plătește o dată)
                db("PATCH", "jobs", {"id": f"eq.{job['id']}"},
                   {"status": "queued", "worker_id": None, "output": out, "model": out["model"],
                    "run_after": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 20))},
                   prefer="return=minimal")
                continue
            video = requests.get(res["content_url"], timeout=300).content
            path = f"scripts/{job['script_id']}/shot-{inp['shot_index']}/video.mp4"
            upload(path, video, "video/mp4")
            db("POST", "assets", body={"script_id": job["script_id"], "shot_index": inp["shot_index"], "kind": "video",
                                      "url": path, "meta": {"model": out["model"], "duration_s": out["duration_s"],
                                                            "generation_id": out["generation_id"]}},
               prefer="return=minimal")
            cost = round(RATE_USD_PER_S.get(out["model"], 0) * float(out["duration_s"]), 4)
            if res.get("credits") is not None:  # Kie dă costul real
                cost = round(float(res["credits"]) * 0.005, 4)
            db("PATCH", "jobs", {"id": f"eq.{job['id']}"}, {"model": out["model"]}, prefer="return=minimal")
            rpc("finish_job", {"p_id": job["id"], "p_output": {**out, "path": path,
                                                                "cost_source": "kie_credits" if res.get("credits") is not None else "estimare" if out["model"].startswith("hf-") else "tarif",
                                                                "seconds": round(time.time() - out["submitted_at"])},
                               "p_error": None, "p_cost_usd": cost})
            log.append(f"cadrul {inp['shot_index']} animat ({out['model']}, {cost} $)")
        except Exception as e:
            db("PATCH", "jobs", {"id": f"eq.{job['id']}"}, {"status": "failed", "error": str(e)[:3000],
                                                           "output": out or None}, prefer="return=minimal")
            log.append(f"cadrul {inp.get('shot_index')} eșuat: {str(e)[:200]}")


# ───────────── Avatarul de calitate maximă: Nano Banana Pro (gemini-3-pro-image) prin ElevenLabs ─────────────
# Decis de Dennis la 15:24: avatarul e baza a tot, deci planșele se fac la calitate maximă, chiar dacă costă mai mult.
# Job `avatar.sheet.pro` (al pipeline-ului): input = {avatar_id, kind, label, prompt, refs[], aspect_ratio, resolution,
# out_path, replace}. Cu `replace: true`, planșele vechi de același tip ale avatarului se șterg (rânduri și fișiere).
IMAGE_RATE_USD = {"1K": 0.12, "2K": 0.18, "4K": 0.30}  # din creditele măsurate vineri; de confirmat pe factură

AVATAR_PACK = [
    ("sheet_detail", "portret de profil", "3:4", "2K",
     "Professional profile photo of exactly this person, head and shoulders, facing the camera, relaxed natural "
     "expression, eyes sharp."),
    ("sheet_face", "planșa feței", "16:9", "4K",
     "Head-and-shoulders identity reference sheet of exactly this person, four photos side by side on one plain light "
     "grey background, left to right: front, three-quarter left, left profile, right profile. Same lighting in all four."),
    ("sheet_general", "planșa generală", "16:9", "4K",
     "Full-body identity reference sheet of exactly this person, four photos side by side on one plain light grey "
     "background, left to right: front, three-quarter, side profile, back. Whole body visible head to shoes."),
    ("sheet_expressions", "planșa expresiilor", "3:2", "4K",
     "Expression reference sheet of exactly this person, six head-and-shoulders photos in a 3x2 grid on a plain light "
     "grey background: neutral, warm smile, laughing, serious, surprised, talking mid-sentence."),
]
PACK_STYLE = (" Identity must match the reference photos exactly: face shape, eyes, eyebrows, nose, lips, ears, "
              "hairline and haircut, facial hair, skin tone and marks, and only the accessories visible in the "
              "references. Same clothes as in the references. Soft natural window light, true-to-life colors, "
              "tack-sharp focus, high detail, natural skin texture with pores, no retouching, no beautification, no "
              "blur. Photorealistic photograph shot on a full-frame camera with an 85mm lens. Not a render, not CGI, "
              "not an illustration.")


def queue_avatar_pack(avatar_id: str) -> int:
    av = db("GET", "avatars", {"id": f"eq.{avatar_id}", "select": "id,name,description,refs"})[0]
    srcs = [a["url"] for a in db("GET", "avatar_assets", {"avatar_id": f"eq.{avatar_id}", "kind": "eq.source_photo",
                                                       "select": "url", "order": "created_at"})] or av.get("refs") or []
    slug = srcs[0].split("/")[1] if srcs else avatar_id
    rows = [{"type": "avatar.sheet.pro", "provider": "elevenlabs", "model": "gemini-3-pro-image", "avatar_id": avatar_id,
             "max_attempts": 200,
             "input": {"avatar_id": avatar_id, "kind": kind, "label": label, "aspect_ratio": ar, "resolution": res,
                       "refs": srcs[:10], "replace": True,
                       "prompt": f"{prompt} Person: {av.get('description') or av['name']}.{PACK_STYLE}",
                       "out_path": f"avatars/{slug}/sheets/pro_{kind}.jpg"}}
            for kind, label, ar, res, prompt in AVATAR_PACK]
    db("POST", "jobs", body=rows, prefer="return=minimal")
    return len(rows)


def delete_objects(paths: list[str]):
    import requests
    url, h = _sb()
    if paths:
        requests.delete(f"{url}/storage/v1/object/{BUCKET}", json={"prefixes": paths}, headers=h, timeout=60)


def handle_avatar_pro_jobs(log: list):
    import requests
    for _ in range(10):
        job = (rpc("claim_job", {"p_worker": WORKER_ID, "p_types": ["avatar.sheet.pro", "keyframe.pro"]}) or [None])[0]
        if not job:
            break
        inp, out = job["input"], job.get("output") or {}
        try:
            # cadrele-cheie merg pe Nano Banana Pro prin Kie dacă există cheia (mai ieftin, altă moderare); planșele rămân pe ElevenLabs
            use_kie = job["type"] == "keyframe.pro" and os.environ.get("KIE_API_KEY") and inp.get("img_provider") != "elevenlabs"
            if not out.get("generation_id"):
                if use_kie:
                    # modelul de imagine: nano-banana-pro implicit; IMG_MODEL sau input.img_model = nano-banana-3 (test A/B, 07:30)
                    m = inp.get("img_model") or os.environ.get("IMG_MODEL", "nano-banana-3")  # testul A/B 07:45: NB3 ține fața și corpul mai bine
                    body = {"prompt": inp["prompt"],
                            "image_input": [public_url(p) for p in inp.get("refs", [])[:(14 if m == "nano-banana-3" else 8)]],
                            "aspect_ratio": inp.get("aspect_ratio", "9:16"), "resolution": inp.get("resolution", "2K")}
                    if m == "nano-banana-pro":
                        body["output_format"] = "png"
                    tid = kie("POST", "/jobs/createTask", {"model": m, "input": body})["taskId"]
                    out = {"generation_id": "kie:" + tid, "submitted_at": time.time(), "model": "kie-" + m}
                else:
                    body = {"model_id": "gemini-3-pro-image", "prompt": inp["prompt"],
                            "aspect_ratio": inp.get("aspect_ratio", "3:4"), "resolution": inp.get("resolution", "2K"),
                            "images": [img_ref(p) for p in inp.get("refs", [])[:10]]}
                    code, res = el("POST", "/flows/image", body)
                    if code >= 300 or not res.get("id"):
                        raise RuntimeError(f"flows/image {code}: {json.dumps(res)[:300]}")
                    out = {"generation_id": res["id"], "submitted_at": time.time()}
            if out["generation_id"].startswith("kie:"):
                res = kie_poll(out["generation_id"][4:])
                if res.get("status") == "completed":
                    res["content_mime_type"] = "image/png"
            else:
                code, res = el("GET", f"/flows/image/{out['generation_id']}")
            if res.get("status") == "failed":
                raise RuntimeError(f"{res.get('failure_reason')}: {res.get('error_message')}")
            if res.get("status") != "completed":
                db("PATCH", "jobs", {"id": f"eq.{job['id']}"},
                   {"status": "queued", "worker_id": None, "output": out,
                    "run_after": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 10))},
                   prefer="return=minimal")
                continue
            data = requests.get(res["content_url"], timeout=300).content
            mime = res.get("content_mime_type") or "image/png"
            path = inp["out_path"].rsplit(".", 1)[0] + (".png" if "png" in mime else ".jpg")
            if job["type"] == "keyframe.pro":
                upload(path, data, mime)
                make_thumb(path, data)
                kf_cost = (round(float(res["credits"]) * 0.005, 4) if res.get("credits") is not None
                           else IMAGE_RATE_USD.get(inp.get("resolution", "2K"), 0.18))
                rpc("finish_job", {"p_id": job["id"], "p_output": {**out, "path": path, "url": public_url(path),
                                                                    "cost_source": "kie_credits" if res.get("credits") is not None else "tarif"},
                                   "p_error": None, "p_cost_usd": kf_cost})
                log.append(f"cadrul-cheie {inp.get('shot_index')} gata (Nano Banana Pro)")
                continue
            if inp.get("replace"):
                old = db("GET", "avatar_assets", {"avatar_id": f"eq.{inp['avatar_id']}", "kind": f"eq.{inp['kind']}",
                                                  "select": "id,url"})
                delete_objects([o["url"] for o in old if o["url"] != path])
                if old:
                    db("DELETE", "avatar_assets", {"id": f"in.({','.join(o['id'] for o in old)})"}, prefer="return=minimal")
            upload(path, data, mime)
            make_thumb(path, data)
            db("POST", "avatar_assets", body={"avatar_id": inp["avatar_id"], "kind": inp["kind"], "label": inp["label"],
                                             "url": path, "status": "approved",
                                             "qc": {"model": "gemini-3-pro-image", "resolution": inp.get("resolution")}},
               prefer="return=minimal")
            if inp["kind"] == "sheet_detail":  # portretul devine poza de profil și referința pentru cadre
                db("PATCH", "avatars", {"id": f"eq.{inp['avatar_id']}"}, {"sheet_url": path}, prefer="return=minimal")
            cost = IMAGE_RATE_USD.get(inp.get("resolution", "2K"), 0.18)
            rpc("finish_job", {"p_id": job["id"], "p_output": {**out, "path": path, "url": public_url(path),
                                                                "cost_source": "tarif"},
                               "p_error": None, "p_cost_usd": cost})
            log.append(f"avatar {inp['avatar_id'][:8]}: {inp['label']} gata ({inp.get('resolution')})")
        except Exception as e:
            db("PATCH", "jobs", {"id": f"eq.{job['id']}"}, {"status": "failed", "error": str(e)[:900],
                                                           "output": out or None}, prefer="return=minimal")
            log.append(f"planșă eșuată: {str(e)[:200]}")


# ───────────── 4. Montajul ─────────────
def handle_video_scripts(log: list):
    for script in db("GET", "scripts", {"status": "eq.videos", "limit": "5"}):
        jobs = script_jobs(script["id"], ["video.generate", "talk.generate"])
        if any(j["status"] == "failed" for j in jobs):
            db("PATCH", "scripts", {"id": f"eq.{script['id']}"}, {"status": "failed"}, prefer="return=minimal")
            log.append(f"script {script['id'][:8]}: un cadru video a eșuat")
            continue
        if not jobs or any(j["status"] != "done" for j in jobs):
            continue
        if not take("scripts", script["id"], "videos", "montage"):
            continue
        if (script.get("storyboard") or {}).get("mode") == "talk":
            talk_render.spawn(script["id"])  # cadrele vorbite (OmniHuman) cu vocea lor, montate pe Modal
            log.append(f"script {script['id'][:8]}: montajul cadrelor vorbite pornit (Modal)")
            continue
        if (script.get("storyboard") or {}).get("mode") == "voiceover":
            vo_render.spawn(script["id"])  # montajul pe vocea artistului, aici pe Modal
            log.append(f"script {script['id'][:8]}: montajul cu voiceover pornit (Modal)")
            continue
        db("POST", "jobs", body={"type": "montage.render", "script_id": script["id"],
                                "input": {"script_id": script["id"], "variant": "A"}}, prefer="return=minimal")
        log.append(f"script {script['id'][:8]}: montajul pus în coadă (lab)")


# ───────────── 4b. Montajul cu voiceover (Dennis, 05:00) ─────────────
vo_image = image.apt_install("ffmpeg", "fonts-roboto")
TAG = re.compile(r"\[[^\]]*\]")


def vo_words(text_tagged: str, voice_id: str) -> tuple[bytes, list, str]:
    """Vocea artistului (Eleven v4, tag-urile dau tonul) și timpii fiecărui cuvânt, fără tag-uri.
    Întâi /with-timestamps; dacă modelul nu dă alinierea, alinierea forțată ElevenLabs pe textul curat."""
    import requests, base64
    h = {"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"}
    body = {"text": text_tagged, "model_id": "eleven_v4", "language_code": "ro",
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.9}}
    clean = re.sub(r"\s{2,}", " ", TAG.sub("", text_tagged)).strip()
    r = requests.post(f"{EL_API}/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_192",
                      json=body, headers=h, timeout=240)
    words = []
    if r.status_code < 300:
        d = r.json()
        audio = base64.b64decode(d["audio_base64"])
        al = d.get("alignment") or d.get("normalized_alignment") or {}
        chars, st, en = al.get("characters") or [], al.get("character_start_times_seconds") or [], al.get("character_end_times_seconds") or []
        cur, inside = None, False
        for c, a, b in zip(chars, st, en):
            if c == "[":
                inside = True
            if inside:
                if c == "]":
                    inside = False
                continue
            if c.isspace():
                if cur:
                    words.append(cur); cur = None
            elif cur:
                cur["text"] += c; cur["end"] = b
            else:
                cur = {"text": c, "start": a, "end": b}
        if cur:
            words.append(cur)
    else:
        r2 = requests.post(f"{EL_API}/text-to-speech/{voice_id}?output_format=mp3_44100_192", json=body, headers=h, timeout=240)
        if r2.status_code >= 300:
            raise RuntimeError(f"tts {r2.status_code}: {r2.text[:300]}")
        audio = r2.content
    if len(words) != len(clean.split()):
        fa = requests.post(f"{EL_API}/forced-alignment", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
                           files={"file": ("vo.mp3", audio, "audio/mpeg")}, data={"text": clean}, timeout=240)
        if fa.status_code < 300:
            words = [{"text": w["text"], "start": w["start"], "end": w["end"]} for w in fa.json().get("words", [])
                     if w.get("text", "").strip()]
    return audio, words, clean


@app.function(image=vo_image, secrets=secrets, timeout=900)
def vo_render(script_id: str):
    """Clipul cu voiceover: vocea artistului peste cadrele animate, tăiate pe frazele lui; subtitrări din text, cuvânt cu
    cuvânt; muzica sub voce (ducking); eticheta AI; CTA la final. Rezultatul intră în `clips` (varianta A)."""
    import requests, subprocess, tempfile
    sc = db("GET", "scripts", {"id": f"eq.{script_id}", "select": "id,brief_id,storyboard"})[0]
    sb = sc["storyboard"]
    shots = sb["shots"]
    tmp = tempfile.mkdtemp()
    try:
        # vocea artistului: primul avatar real din cadre care are voce
        ids = [a for s_ in shots for a in real_ids(s_.get("avatar_ids"))]
        voice = next((v for v in (db("GET", "avatars", {"id": f"eq.{a}", "select": "voice_id"})[0].get("voice_id")
                                  for a in dict.fromkeys(ids)) if v), None)
        if not voice:
            raise RuntimeError("niciun artist din cadre nu are voice_id")
        phrases = [(s_.get("vo") or "").strip() for s_ in shots]
        tagged = " ".join(p for p in phrases if p)
        audio, words, clean = vo_words(tagged, voice)
        vo_path = os.path.join(tmp, "vo.mp3")
        open(vo_path, "wb").write(audio)
        upload(f"scripts/{script_id}/vo.mp3", audio, "audio/mpeg")
        vo_len = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                                       vo_path], capture_output=True, text=True).stdout or 0)
        # frazele pe cuvinte: câte cuvinte are fiecare frază, în ordine
        counts = [len(TAG.sub("", p).split()) for p in phrases]
        if not words:  # fără timpi: împărțim durata vocii după lungimea frazelor
            tot = sum(counts) or 1
            t, words = 0.0, []
            for w_ in clean.split():
                d = vo_len / tot
                words.append({"text": w_, "start": t, "end": t + d}); t += d
        span, k = [], 0
        for c in counts:
            ws = words[k:k + c]
            span.append((ws[0]["start"], ws[-1]["end"]) if ws else None)
            k += c
        LEAD, TAIL = 0.35, 2.4
        # cadrele pe timpii vocii: fiecare cadru cu frază începe cu puțin înaintea ei; cel fără frază ia jumătate din locul dinainte
        starts = [0.0] * len(shots)
        for i, sp in enumerate(span):
            if i and sp:
                starts[i] = max(LEAD + sp[0] - 0.12, starts[i - 1] + 0.8)
        last_end = LEAD + max((sp[1] for sp in span if sp), default=vo_len)
        for i, sp in enumerate(span):
            if i and not sp:
                nxt = next((starts[j] for j in range(i + 1, len(shots)) if span[j]), None)
                if nxt is None:  # cadre de final fără voce: după ultima frază
                    starts[i] = max(last_end + 0.2, starts[i - 1] + 0.8)
                else:
                    starts[i] = starts[i - 1] + (nxt - starts[i - 1]) / 2
        total = max(last_end + TAIL, starts[-1] + 2.0)
        ends = starts[1:] + [total]
        # cadrele animate (cel mai nou video pe cadru)
        vids = {}
        for j in sorted(script_jobs(script_id, ["video.generate"]), key=lambda j: j.get("finished_at") or ""):
            if j["status"] == "done" and j.get("output", {}).get("path"):
                vids[j["input"]["shot_index"]] = j["output"]["path"]
        inp, fc = [], []
        for i, s_ in enumerate(shots):
            src = vids.get(s_["index"])
            if not src:
                raise RuntimeError(f"lipsește video-ul cadrului {s_['index']}")
            f = os.path.join(tmp, f"s{i}.mp4")
            open(f, "wb").write(requests.get(public_url(src), timeout=300).content)
            L = ends[i] - starts[i]
            inp += ["-ss", "0.15", "-i", f]
            fc.append(f"[{i}:v]tpad=stop_mode=clone:stop_duration=6,trim=duration={L:.3f},setpts=PTS-STARTPTS,"
                      f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1[v{i}]")
        n = len(shots)
        # subtitrările: din textul scris (nu din transcriere), câte 1–3 cuvinte, pe timpii vocii
        def ts(x):
            return f"{int(x // 3600)}:{int(x % 3600 // 60):02d}:{x % 60:05.2f}"
        ass = ["[Script Info]", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 2", "", "[V4+ Styles]",
               "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
               "Style: Sub,Roboto,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,2,90,90,560,1",
               "Style: Cta,Roboto,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,8,90,90,300,1",
               "Style: Label,Roboto,30,&H33FFFFFF,&H33FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,9,40,40,120,1",
               "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
        chunks, cur = [], []
        for w_ in words:
            cur.append(w_)
            txt = " ".join(x["text"] for x in cur)
            if len(cur) >= 3 or len(txt) >= 16 or re.search(r"[.,!?…]$", w_["text"]):
                chunks.append(cur); cur = []
        if cur:
            chunks.append(cur)
        for ci, ch in enumerate(chunks):
            a = LEAD + ch[0]["start"]
            b = LEAD + (chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else ch[-1]["end"] + 0.3)
            b = min(b, LEAD + ch[-1]["end"] + 0.6)
            txt = " ".join(x["text"] for x in ch).replace("{", "").replace("}", "")
            ass.append(f"Dialogue: 0,{ts(a)},{ts(b)},Sub,,0,0,0,,{txt}")
        cta = clean_text((sb.get("cta") or {}).get("text"))
        if cta:
            ass.append(f"Dialogue: 0,{ts(max(last_end + 0.1, total - TAIL))},{ts(total)},Cta,,0,0,0,,{cta}")
        ass.append(f"Dialogue: 0,{ts(0)},{ts(total)},Label,,0,0,0,,Conținut generat cu AI")
        ass_path = os.path.join(tmp, "subs.ass")
        open(ass_path, "w").write("\n".join(ass))
        fc.append("".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vc]")
        fc.append(f"[vc]{REAL_FINISH},ass={ass_path},format=yuv420p[vout]")
        k = n
        inp += ["-i", vo_path]
        fc.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,"
                  f"acompressor=threshold=-20dB:ratio=3:attack=5:release=120,adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},"
                  f"apad,atrim=duration={total:.3f}[vo]")
        music = (sb.get("music") or {}).get("asset") or next(iter(list_music()), None)
        if music:
            mf = os.path.join(tmp, "music" + os.path.splitext(music)[1])
            open(mf, "wb").write(requests.get(public_url(music), timeout=300).content)
            inp += ["-t", f"{total + 0.5:.3f}", "-i", mf]
            fc.append(f"[{k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=-5dB,afade=t=in:d=0.8,"
                      f"afade=t=out:st={total - 1.5:.3f}:d=1.5[mus]")
            fc.append("[vo]asplit=2[vo1][vo2]")
            fc.append("[mus][vo2]sidechaincompress=threshold=0.025:ratio=10:attack=10:release=350[duck]")
            fc.append("[vo1][duck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
        else:
            fc.append("[vo]loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
        out = os.path.join(tmp, "out.mp4")
        r = subprocess.run(["ffmpeg", "-y", "-v", "error"] + inp + ["-filter_complex", ";".join(fc), "-map", "[vout]",
                            "-map", "[aout]", "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19",
                            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError("ffmpeg: " + r.stderr[-800:])
        clip = (db("GET", "clips", {"script_id": f"eq.{script_id}", "variant": "eq.A", "select": "id"}) or [None])[0]
        if not clip:
            clip = db("POST", "clips", body={"script_id": script_id, "variant": "A", "status": "draft", "ai_label": True})[0]
        path = f"clips/{clip['id']}/A.mp4"
        upload(path, open(out, "rb").read(), "video/mp4")
        poster = os.path.join(tmp, "p.webp")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "0.5", "-i", out, "-frames:v", "1", "-vf", "scale=480:-2",
                        "-c:v", "libwebp", "-quality", "70", poster], capture_output=True)
        if os.path.exists(poster):
            upload(f"clips/{clip['id']}/A_poster.webp", open(poster, "rb").read(), "image/webp")
        db("PATCH", "clips", {"id": f"eq.{clip['id']}"}, {"video_url": path, "status": "draft", "ai_label": True},
           prefer="return=minimal")
        tts_cost = round(len(clean) / 1000 * 0.15, 4)  # caracterele vocii (tarif estimat Scale, de verificat pe factură)
        db("POST", "jobs", body={"type": "montage.vo", "status": "done", "provider": "modal", "script_id": script_id,
                                "clip_id": clip["id"], "cost_usd": tts_cost,
                                "input": {"script_id": script_id}, "output": {"path": path, "duration_s": round(total, 2),
                                                                             "words": len(words)}},
           prefer="return=minimal")
        print("clip gata", path, round(total, 2))
    except Exception as e:
        db("PATCH", "scripts", {"id": f"eq.{script_id}"}, {"status": "failed"}, prefer="return=minimal")
        db("POST", "jobs", body={"type": "montage.vo", "status": "failed", "provider": "modal", "script_id": script_id,
                                "input": {"script_id": script_id}, "error": str(e)[:2000]}, prefer="return=minimal")
        raise


@app.function(image=vo_image, secrets=secrets, timeout=900)
def talk_render(script_id: str):
    """Clipul în care artistul vorbește în cadru (Dennis, 08:29): cadrele OmniHuman, fiecare cu vocea lui, puse cap la cap;
    subtitrări din textul replicilor, aliniate pe vocea reală (alinierea forțată ElevenLabs); muzica sub voce; eticheta AI;
    CTA pe ultimul cadru, ținut pe loc 2 s. Rezultatul intră în `clips` (varianta A)."""
    import requests, subprocess, tempfile
    sc = db("GET", "scripts", {"id": f"eq.{script_id}", "select": "id,storyboard"})[0]
    sb, shots = sc["storyboard"], sc["storyboard"]["shots"]
    tmp = tempfile.mkdtemp()
    try:
        talks = {}
        for j in sorted(script_jobs(script_id, ["talk.generate"]), key=lambda j: j.get("finished_at") or ""):
            if j["status"] == "done" and (j.get("output") or {}).get("path"):
                talks[j["input"]["shot_index"]] = j["output"]["path"]
        files, durs, lines = [], [], []
        for s_ in shots:
            src = talks.get(s_["index"])
            if not src:
                raise RuntimeError(f"lipsește cadrul vorbit {s_['index']}")
            f = os.path.join(tmp, f"t{s_['index']}.mp4")
            open(f, "wb").write(requests.get(public_url(src), timeout=300).content)
            files.append(f)
            durs.append(float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                                              "csv=p=0", f], capture_output=True, text=True).stdout or 0))
            lines.append(" ".join(d["line"] for d in s_.get("dialogue") or []))
        HOLD = 2.2  # ultimul cadru ținut pe loc sub CTA
        inp, fc = [], []
        for i, f in enumerate(files):
            inp += ["-i", f]
            pad = f",tpad=stop_mode=clone:stop_duration={HOLD}" if i == len(files) - 1 else ""
            fc.append(f"[{i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1{pad}[v{i}]")
            fc.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,"
                      f"apad=whole_dur={durs[i] + (HOLD if i == len(files) - 1 else 0):.3f}[a{i}]")
        n = len(files)
        fc.append("".join(f"[v{i}][a{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=1[vc][va]")
        total = sum(durs) + HOLD
        # vocea întreagă, pentru timpii cuvintelor
        joined = os.path.join(tmp, "voice.wav")
        r = subprocess.run(["ffmpeg", "-y", "-v", "error"] + inp + ["-filter_complex", ";".join(fc + ["[vc]nullsink"]), "-map", "[va]",
                            "-ac", "1", "-ar", "16000", joined], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError("ffmpeg voce: " + r.stderr[-500:])
        clean = re.sub(r"\s{2,}", " ", TAG.sub("", " ".join(lines))).strip()
        words = []
        fa = requests.post(f"{EL_API}/forced-alignment", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
                           files={"file": ("voice.wav", open(joined, "rb").read(), "audio/wav")}, data={"text": clean},
                           timeout=240)
        if fa.status_code < 300:
            words = [w for w in fa.json().get("words", []) if w.get("text", "").strip()]
        if not words:  # rezervă: cuvintele împărțite egal pe durata fiecărui cadru
            t0 = 0.0
            for d, ln in zip(durs, lines):
                ws = TAG.sub("", ln).split()
                for k, w_ in enumerate(ws):
                    words.append({"text": w_, "start": t0 + d * k / max(1, len(ws)), "end": t0 + d * (k + 1) / max(1, len(ws))})
                t0 += d
        def ts(x):
            return f"{int(x // 3600)}:{int(x % 3600 // 60):02d}:{x % 60:05.2f}"
        ass = ["[Script Info]", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 2", "", "[V4+ Styles]",
               "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
               "Style: Sub,Roboto,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,2,90,90,560,1",
               "Style: Cta,Roboto,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,8,90,90,300,1",
               "Style: Label,Roboto,30,&H33FFFFFF,&H33FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,9,40,40,120,1",
               "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
        chunks, cur = [], []
        for w_ in words:
            cur.append(w_)
            if len(cur) >= 3 or len(" ".join(x["text"] for x in cur)) >= 16 or re.search(r"[.,!?…]$", w_["text"]):
                chunks.append(cur); cur = []
        if cur:
            chunks.append(cur)
        for ci, ch in enumerate(chunks):
            a = ch[0]["start"]
            b = min(chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else ch[-1]["end"] + 0.3, ch[-1]["end"] + 0.35)
            ass.append(f"Dialogue: 0,{ts(a)},{ts(b)},Sub,,0,0,0,,{' '.join(x['text'] for x in ch)}")
        cta = clean_text((sb.get("cta") or {}).get("text"))
        if cta:
            ass.append(f"Dialogue: 0,{ts(total - HOLD)},{ts(total)},Cta,,0,0,0,,{cta}")
        ass.append(f"Dialogue: 0,{ts(0)},{ts(total)},Label,,0,0,0,,Conținut generat cu AI")
        ass_path = os.path.join(tmp, "subs.ass")
        open(ass_path, "w").write("\n".join(ass))
        fc.append(f"[vc]{REAL_FINISH},ass={ass_path},format=yuv420p[vout]")
        music = (sb.get("music") or {}).get("asset") or next(iter(list_music()), None)
        if music:
            mf = os.path.join(tmp, "music" + os.path.splitext(music)[1])
            open(mf, "wb").write(requests.get(public_url(music), timeout=300).content)
            inp += ["-t", f"{total + 0.5:.3f}", "-i", mf]
            fc.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=-8dB,afade=t=in:d=0.8,"
                      f"afade=t=out:st={total - 1.5:.3f}:d=1.5[mus]")
            fc.append("[va]asplit=2[vo1][vo2]")
            fc.append("[mus][vo2]sidechaincompress=threshold=0.025:ratio=10:attack=10:release=350[duck]")
            fc.append("[vo1][duck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
        else:
            fc.append("[va]loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
        out = os.path.join(tmp, "out.mp4")
        r = subprocess.run(["ffmpeg", "-y", "-v", "error"] + inp + ["-filter_complex", ";".join(fc), "-map", "[vout]",
                            "-map", "[aout]", "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19",
                            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError("ffmpeg: " + r.stderr[-800:])
        clip = (db("GET", "clips", {"script_id": f"eq.{script_id}", "variant": "eq.A", "select": "id"}) or [None])[0]
        if not clip:
            clip = db("POST", "clips", body={"script_id": script_id, "variant": "A", "status": "draft", "ai_label": True})[0]
        path = f"clips/{clip['id']}/A.mp4"
        upload(path, open(out, "rb").read(), "video/mp4")
        poster = os.path.join(tmp, "p.webp")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "0.5", "-i", out, "-frames:v", "1", "-vf", "scale=480:-2",
                        "-c:v", "libwebp", "-quality", "70", poster], capture_output=True)
        if os.path.exists(poster):
            upload(f"clips/{clip['id']}/A_poster.webp", open(poster, "rb").read(), "image/webp")
        db("PATCH", "clips", {"id": f"eq.{clip['id']}"}, {"video_url": path, "status": "draft", "ai_label": True},
           prefer="return=minimal")
        db("POST", "jobs", body={"type": "montage.talk", "status": "done", "provider": "modal", "script_id": script_id,
                                "clip_id": clip["id"], "cost_usd": 0, "input": {"script_id": script_id},
                                "output": {"path": path, "duration_s": round(total, 2), "words": len(words)}},
           prefer="return=minimal")
        print("clip gata", path, round(total, 2))
    except Exception as e:
        db("PATCH", "scripts", {"id": f"eq.{script_id}"}, {"status": "failed"}, prefer="return=minimal")
        db("POST", "jobs", body={"type": "montage.talk", "status": "failed", "provider": "modal", "script_id": script_id,
                                "input": {"script_id": script_id}, "error": str(e)[:2000]}, prefer="return=minimal")
        raise


TALK_PROMPT = ("Reference images: the first one is the shot itself, the exact frame this video opens on. The others are photos "
               "of the same man: take his face only from these photos and from the first image; ignore their clothes, light "
               "and backgrounds. One continuous shot, no cuts, that opens on exactly the composition of the first reference "
               "image. He speaks the words of the reference audio track straight to the camera, lips in sync with it from "
               "the first word to the last, relaxed and natural: small mouth movements, relaxed jaw, he never "
               "over-articulates. Restrained body language: small nods, eyebrows lifting on the key words, one hand rising "
               "once in a loose gesture and resting again. Locked camera at eye level, no zoom, normal real-life speed. He "
               "looks exactly like the reference images for the whole shot, with real unretouched skin; no smoothing, no "
               "beautifying, no deformation, no drift. The reference audio is the only voice; no music, no other voices.")


def handle_talk_jobs(log: list):
    """talk.generate: o replică spusă de artist, cu vocea lui și buzele sincronizate.
    1) vocea: ElevenLabs v4 (Dennis, 02:26: v3 sună urât pe clona lui Selly) pe clona artistului (avatars.voice_id), cu tag-urile de ton date de regie;
    2) imaginea vorbește: OmniHuman 1.5 pe Kie (cadru-cheie + audio), fața și capul urmează vocea reală.
    input: avatar_id, line (textul, poate avea tag-uri v3), image (cadrul-cheie), shot_index, out_dir."""
    import requests
    for _ in range(5):
        job = (rpc("claim_job", {"p_worker": WORKER_ID, "p_types": ["talk.generate"]}) or [None])[0]
        if not job:
            break
        inp, out = job["input"], job.get("output") or {}
        try:
            base = inp.get("out_dir") or f"scripts/{job['script_id']}/shot-{inp['shot_index']}"
            if not out.get("audio"):
                av = (db("GET", "avatars", {"id": f"eq.{inp['avatar_id']}", "select": "voice_id"}) or [{}])[0]
                if not av.get("voice_id"):
                    raise RuntimeError("avatarul nu are voice_id")
                r = requests.post(f"{EL_API}/text-to-speech/{av['voice_id']}?output_format=mp3_44100_192", timeout=180,
                                  headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"},
                                  json={"text": inp["line"], "model_id": inp.get("tts_model", "eleven_v4"), "language_code": "ro",
                                        "voice_settings": {"stability": 0.5, "similarity_boost": 0.9}})
                if r.status_code >= 300:
                    raise RuntimeError(f"tts {r.status_code}: {r.text[:300]}")
                upload(f"{base}/line.mp3", r.content, "audio/mpeg")
                out["audio"] = f"{base}/line.mp3"
                out["audio_s"] = round(len(r.content) * 8 / 192000, 2)  # mp3 CBR 192k: durata replicii
            # Rețeta din docs/20 (13 dec, 10:05): Seedance 2.5 cu cadrul, planșele și vocea ca referințe, apoi Sync Lipsync 3
            # pe pista exactă. TALK_ENGINE=omnihuman revine la varianta veche; orice refuz al API-ului cade tot pe ea.
            if not out.get("generation_id") and os.environ.get("TALK_ENGINE", "seedance") == "seedance":
                try:
                    d = max(4, min(30, int(out["audio_s"]) + 2))
                    refs = [inp["image"]] + identity_refs(inp["avatar_id"], 3, ["sheet_detail", "sheet_face", "sheet_general"])
                    audio = requests.get(public_url(out["audio"]), timeout=60).content
                    body = {"model_id": "bytedance-seedance-v2.5", "prompt": TALK_PROMPT, "duration_secs": d,
                            "resolution": inp.get("talk_resolution", "720p"), "aspect_ratio": "9:16", "generate_audio": True,
                            "reference_images": [img_ref(r) for r in refs],
                            "reference_audios": [{"type": "inline_base64", "mime_type": "audio/mpeg",
                                                  "content_base64": base64.b64encode(audio).decode()}]}
                    code, res = el("POST", "/flows/video", body)
                    if code >= 300 or not res.get("id"):
                        raise RuntimeError(f"{code} {json.dumps(res)[:600]}")
                    out.update({"generation_id": "el:" + res["id"], "model": "bytedance-seedance-v2.5", "stage": "video",
                                "duration_s": d, "submitted_at": time.time()})
                except Exception as e:
                    out["seedance_error"] = str(e)[:600]
                    log.append(f"replica {inp.get('shot_index')}: Seedance cu referințe refuzat, trec pe OmniHuman ({str(e)[:120]})")
            if (out.get("generation_id") or "").startswith("el:"):
                code, res = el("GET", f"/flows/video/{out['generation_id'][3:]}")
                if res.get("status") == "failed":
                    if out.get("stage") != "sync":
                        raise RuntimeError(f"{res.get('failure_reason')}: {res.get('error_message')}")
                    res = {"status": "completed", "content_url": public_url(out["raw"])}  # lipsync picat: rămâne video-ul Seedance
                    out["sync_error"] = "lipsync eșuat"
                if res.get("status") != "completed":
                    db("PATCH", "jobs", {"id": f"eq.{job['id']}"},
                       {"status": "queued", "worker_id": None, "output": out,
                        "run_after": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 20))},
                       prefer="return=minimal")
                    continue
                video = requests.get(res["content_url"], timeout=300).content
                if out.get("stage") == "video":  # pasul 2: buzele pe pista exactă a vocii
                    upload(f"{base}/raw.mp4", video, "video/mp4")
                    out["raw"] = f"{base}/raw.mp4"
                    try:
                        audio = requests.get(public_url(out["audio"]), timeout=60).content
                        code, r2 = el("POST", "/flows/video", {
                            "model_id": "sync-lipsync-v3", "sync_mode": "cut_off",
                            "video": {"type": "inline_base64", "mime_type": "video/mp4",
                                      "content_base64": base64.b64encode(video).decode()},
                            "audio": {"type": "inline_base64", "mime_type": "audio/mpeg",
                                      "content_base64": base64.b64encode(audio).decode()}})
                        if code >= 300 or not r2.get("id"):
                            raise RuntimeError(f"{code} {json.dumps(r2)[:600]}")
                        out.update({"generation_id": "el:" + r2["id"], "stage": "sync"})
                        db("PATCH", "jobs", {"id": f"eq.{job['id']}"},
                           {"status": "queued", "worker_id": None, "output": out,
                            "run_after": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 20))},
                           prefer="return=minimal")
                        continue
                    except Exception as e:  # fără lipsync rămâne video-ul Seedance, cu vorbirea lui
                        out["sync_error"] = str(e)[:600]
                res = {"status": "completed", "content_url": None, "credits": None, "_video": video}
            elif not out.get("generation_id"):
                tid = kie("POST", "/jobs/createTask", {"model": "omnihuman-1-5", "input": {
                    "image_url": public_url(inp["image"]), "audio_url": public_url(out["audio"]),
                    "prompt": (inp.get("prompt") or "Natural, real person talking, subtle head movement, normal speed.")[:300],
                    "output_resolution": int(inp.get("resolution", 1080))}})["taskId"]  # 1080: gura rămâne clară
                out.update({"generation_id": "kie:" + tid, "model": "kie-omnihuman-1.5", "submitted_at": time.time()})
            if out["generation_id"].startswith("kie:"):
                res = kie_poll(out["generation_id"][4:])
                if res["status"] == "failed":
                    raise RuntimeError(f"{res.get('failure_reason')}: {res.get('error_message')}")
                if res["status"] != "completed":
                    db("PATCH", "jobs", {"id": f"eq.{job['id']}"},
                       {"status": "queued", "worker_id": None, "output": out,
                        "run_after": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 20))},
                       prefer="return=minimal")
                    continue
            path = f"{base}/video.mp4"
            upload(path, res.get("_video") or requests.get(res["content_url"], timeout=300).content, "video/mp4")
            if out["generation_id"].startswith("el:"):  # estimare din creditele măsurate (docs/20): Seedance cu referințe + lipsync
                per_s = 1.24 if inp.get("talk_resolution") == "1080p" else 0.55
                cost = round(float(out.get("duration_s") or 0) * (per_s + (0.15 if out.get("stage") == "sync" else 0)), 2)
            else:
                cost = round(float(res.get("credits") or 0) * 0.005, 4)
            rpc("finish_job", {"p_id": job["id"], "p_output": {**out, "path": path,
                                                                "cost_source": "estimare" if out["generation_id"].startswith("el:") else "kie_credits"},
                               "p_error": None, "p_cost_usd": cost})
            if job.get("script_id"):  # cadrul vorbit intră în montaj ca orice cadru video
                db("POST", "assets", body={"script_id": job["script_id"], "shot_index": inp["shot_index"], "kind": "video",
                                          "url": path, "meta": {"model": out.get("model") or "kie-omnihuman-1.5", "talk": True,
                                                                "generation_id": out["generation_id"]}},
                   prefer="return=minimal")
                # montajul taie cadrul la duration_s din storyboard: cadrul vorbit ține cât replica, ca să nu se piardă cuvinte
                sc = (db("GET", "scripts", {"id": f"eq.{job['script_id']}", "select": "storyboard"}) or [{}])[0]
                sb = sc.get("storyboard") or {}
                for sh in sb.get("shots") or []:
                    if sh.get("index") == inp["shot_index"] and out.get("audio_s"):
                        sh["duration_s"] = round(out["audio_s"] + 0.5, 2)
                        db("PATCH", "scripts", {"id": f"eq.{job['script_id']}"}, {"storyboard": sb}, prefer="return=minimal")
            log.append(f"replica {inp.get('shot_index')} vorbită ({out.get('model')}, {cost} $)")
        except Exception as e:
            db("PATCH", "jobs", {"id": f"eq.{job['id']}"}, {"status": "failed", "error": str(e)[:3000],
                                                           "output": out or None}, prefer="return=minimal")
            log.append(f"replica eșuată: {str(e)[:200]}")


def step(log: list):
    quality = os.environ.get("QUALITY", "draft")
    auto = os.environ.get("AUTO_APPROVE", "1") == "1"
    for fn, args in [(handle_new_briefs, (quality, auto)), (handle_approved_scripts, (auto,)),
                     (handle_character_scripts, ()), (handle_keyframed_scripts, ()), (handle_video_jobs, ()), (handle_talk_jobs, ()), (handle_video_scripts, ()), (handle_avatar_pro_jobs, ())]:
        try:
            fn(*args, log)
        except Exception as e:  # un pas stricat nu le oprește pe celelalte
            log.append(f"{fn.__name__}: {e}")


@app.function(image=image, secrets=secrets, timeout=120)
def el_check():
    """Verifică cheile ElevenLabs fără să genereze nimic: contul, creditele și vocea lui Selly (fără valori de chei)."""
    import requests
    for k in ("ELEVENLABS_API_KEY", "ELEVENLABS_VIDEO_API_KEY"):
        v = os.environ.get(k)
        if not v:
            print(k, "lipsește")
            continue
        h = {"xi-api-key": v.strip()}
        print(k, f"{len(v)} caractere, spații la capete: {v != v.strip()}")
        r = requests.get(f"{EL_API}/user/subscription", headers=h, timeout=30)
        if r.status_code < 300:
            d = r.json()
            print("  cont:", d.get("tier"), "| credite folosite", d.get("character_count"), "din", d.get("character_limit"))
        else:
            print("  abonament:", r.status_code, r.text[:200])
    for a in db("GET", "avatars", {"select": "name,voice_id", "voice_id": "not.is.null"}):
        r = requests.get(f"{EL_API}/voices/{a['voice_id']}", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"]}, timeout=30)
        print(f"vocea lui {a['name']} ({a['voice_id']}):", "există pe contul din ELEVENLABS_API_KEY" if r.status_code < 300
              else f"{r.status_code} {r.text[:150]}")
    print("KIE_API_KEY:", "setată" if os.environ.get("KIE_API_KEY") else "lipsește")


@app.function(image=image, secrets=secrets, timeout=120)
def hf_check():
    """Verifică cheia Higgsfield fără să genereze nimic: formatul variabilelor (fără valori) și un apel la /requests."""
    for k in ("HF_API_KEY", "HF_API_KEY_ID", "HF_API_KEY_SECRET"):
        v = os.environ.get(k)
        q = (v or "").strip()[:1] in ("'", '"')
        print(k, "lipsește" if v is None else f"{len(v)} caractere, spații la capete: {v != v.strip()}, ghilimele: {q}")
    try:
        hf("GET", "/requests/00000000-0000-0000-0000-000000000000/status")
    except Exception as e:
        print("răspuns:", str(e)[:200])
    v = _HF_AUTH.get("v")
    print("varianta care trece de autentificare:", (v[0], sorted(v[1])) if v else "niciuna")


@app.function(image=image, secrets=secrets, timeout=1800)
def thumbs_backfill():
    """O singură dată: miniaturi pentru toate imaginile avatarelor existente (planșe, portrete, poze sursă)."""
    import requests
    paths = {a["url"] for a in db("GET", "avatar_assets", {"select": "url", "limit": "1000"}) if a.get("url")}
    paths |= {a["sheet_url"] for a in db("GET", "avatars", {"select": "sheet_url"}) if a.get("sheet_url")}
    done = 0
    for p in sorted(paths):
        if p.startswith("http") or not p.lower().rsplit(".", 1)[-1] in ("png", "jpg", "jpeg", "webp"):
            continue
        try:
            make_thumb(p, requests.get(public_url(p), timeout=120).content)
            done += 1
        except Exception as e:
            print(f"{p}: {e}")
    print(f"{done} miniaturi făcute din {len(paths)} imagini")


@app.function(image=image, secrets=secrets, timeout=900)
def step_once():
    log = []
    step(log)
    print("\n".join(log) or "nimic de făcut")
    return log


@app.function(image=image, secrets=secrets, timeout=120)
def avatar_pack(avatar_id: str):
    n = queue_avatar_pack(avatar_id)
    print(f"{n} planșe în coadă pentru {avatar_id}")
    return n


@app.function(image=image, secrets=secrets, timeout=900, schedule=modal.Cron("* * * * *"), max_containers=1)
def tick():
    # mai des decât o dată pe minut (Dennis, 04:35: „e cam lent”): un pas la ~12 s, cât încape în minutul cron-ului
    t0 = time.time()
    while True:
        step_once.local()
        if time.time() - t0 > 38:
            break
        time.sleep(12)


@app.function(image=image, secrets=secrets)
@modal.fastapi_endpoint(method="POST")
def kick():
    """Apelat de web/ după un brief nou sau o aprobare de storyboard: nu mai așteaptă cron-ul."""
    step_once.spawn()
    return {"ok": True}
