# Clipul de dans pe trend (Caramela, Selly + Dizo, 13 dec), făcut „impecabil” în afara pipeline-ului general:
#   1. cadru  — UN singur cadru de bază (ambii, ținute fixe, locul), generat DOAR din pozele reale ale artiștilor
#               (fără planșele generate, care au deviat la Selly), prin ElevenLabs flows/image (Nano Banana Pro);
#   2. misca  — mișcarea copiată exact din clipul de referință al trendului (motion control pe Kie), deci pașii cad
#               pe accentele piesei; are nevoie de KIE_API_KEY în worker/.env.
# Scrie: media/briefs/<brief>/dans/ (cadrele), tabela jobs (costul fiecărui apel). Folosit manual de Cristian.
# Rulare: tmp/voce/.venv/bin/python dans/dans.py cadru [--n 2]
import argparse
import base64
import json
import os
import sys
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent           # worker/
load_dotenv(ROOT / ".env")
SB = os.environ["SUPABASE_URL"]                          # proiectul Supabase
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]            # cheia de serviciu (doar pe lab)
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
EL_API = "https://api.elevenlabs.io/v1"                  # ElevenLabs (imagini prin flows/image)
BUCKET = "media"
BRIEF = "52847cc6-d5d3-41b5-a78e-58abb1422957"          # brief-ul Caramela
OUT_DIR = f"briefs/{BRIEF}/dans"                         # unde urcă cadrele în bucket
LOCAL = ROOT / "tmp" / "dans"                            # copiile locale, pentru verificare
IMG_USD = {"1K": 0.12, "2K": 0.18, "4K": 0.30}           # tariful pe imagine (același ca în pipeline)

# Pozele reale, cu acord (avatars/<folder>/source/); ordinea contează: întâi fața din față
# (prea multe poze diluează identitatea: prima rundă, cu 5+5, a dat fețe generice)
SELLY = ["front_close", "full_front", "profile_left_close"]
DIZO = ["full_front", "profile_left_close", "profile_right_close"]

PROMPT = """Images 1-3: real photos of PERSON A. Images 4-6: real photos of PERSON B. Make one new real photograph of these
exact two men. This is about identity: copy each face exactly from his photos, feature by feature. Do not make them more
handsome, slimmer, older, more European or more like a model. Keep every imperfection.
PERSON A: about 25, full round face with soft jaw, light olive skin, thick dark brown hair swept up and to the side with volume,
thin dark mustache joined to a short chin goatee, dark brown eyes with heavy lids, slightly stocky build.
PERSON B: about 20, slim, narrow face with a prominent straight nose, olive skin, short black hair with skin-faded sides and a
messy textured fringe falling on the forehead, light dark stubble, small black stud earrings, thin build.
Clothes: PERSON A wears his navy quarter-zip sweatshirt with a white t-shirt underneath and black trousers. PERSON B wears his
white quarter-zip polo sweatshirt and dark grey jeans.
Place: outdoors on a flat concrete platform in an industrial area, grey warehouses and a metal fence behind; late afternoon warm
side light. Far behind on the left, out of focus, a parked long black luxury sedan, generic, no badge, no logo.
Framing: vertical 9:16, camera at chest height, medium-long shot from the knees up so the faces are large and sharp. PERSON A in
the center facing the camera; PERSON B half a step behind him, to his right (frame left), facing the camera, face fully visible.
Both relaxed, arms down at their sides, slight smile. Real photo, natural skin, no text, no watermark, not CGI."""


def public(path: str) -> str:
    """URL-ul public al unui fișier din bucketul media."""
    return f"{SB}/storage/v1/object/public/{BUCKET}/{path}"


def ref(path: str) -> dict:
    """O poză din bucket, trimisă inline (base64), cum o vrea flows/image."""
    data = requests.get(public(path), timeout=60).content
    return {"type": "inline_base64", "content_base64": base64.b64encode(data).decode(), "mime_type": "image/jpeg"}


def el(method: str, path: str, body=None) -> tuple[int, dict]:
    """Apel ElevenLabs cu cheia din .env; întoarce (cod, json)."""
    r = requests.request(method, f"{EL_API}{path}", json=body, timeout=180,
                         headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"})
    return r.status_code, (r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": r.text[:300]})


def job(type_: str, model: str, inp: dict, out: dict, cost: float) -> None:
    """Scrie apelul în jobs, cu costul (regula proiectului: orice generare are costul măsurat)."""
    requests.post(f"{SB}/rest/v1/jobs", headers={**H, "Content-Type": "application/json", "Prefer": "return=minimal"},
                  json={"type": type_, "status": "done", "provider": "elevenlabs", "model": model, "input": inp,
                        "output": out, "cost_usd": cost, "worker_id": "lab-dans"}, timeout=30).raise_for_status()


def cadru(n: int, res: str) -> None:
    """Generează n variante ale cadrului de bază, le urcă și le salvează local."""
    LOCAL.mkdir(parents=True, exist_ok=True)
    paths = [f"avatars/selly/source/{f}.jpg" for f in SELLY] + [f"avatars/tizo/source/{f}.jpg" for f in DIZO]
    images = [ref(p) for p in paths]
    for i in range(n):
        code, r = el("POST", "/flows/image", {"model_id": "gemini-3-pro-image", "prompt": PROMPT,
                                              "aspect_ratio": "9:16", "resolution": res, "images": images})
        if code >= 300 or not r.get("id"):
            sys.exit(f"flows/image {code}: {json.dumps(r)[:300]}")
        gid = r["id"]
        while True:                                                 # așteaptă rezultatul (câteva zeci de secunde)
            time.sleep(5)
            _, r = el("GET", f"/flows/image/{gid}")
            if r.get("status") in ("completed", "failed"):
                break
        if r["status"] == "failed":
            print(f"varianta {i + 1}: eșuată: {r.get('failure_reason')} {r.get('error_message')}")
            continue
        data = requests.get(r["content_url"], timeout=300).content
        ext = ".png" if "png" in (r.get("content_mime_type") or "png") else ".jpg"
        name = f"cadru-{int(time.time())}-{i + 1}{ext}"
        (LOCAL / name).write_bytes(data)
        requests.post(f"{SB}/storage/v1/object/{BUCKET}/{OUT_DIR}/{name}", data=data, timeout=120,
                      headers={**H, "Content-Type": "image/png" if ext == ".png" else "image/jpeg", "x-upsert": "true"}).raise_for_status()
        cost = round(float(r["credits"]) * 0.005, 4) if r.get("credits") is not None else IMG_USD[res]
        job("keyframe.pro", "gemini-3-pro-image", {"brief_id": BRIEF, "refs": paths, "scop": "dans: cadrul de bază"},
            {"path": f"{OUT_DIR}/{name}", "generation_id": gid}, cost)
        print(f"varianta {i + 1}: {LOCAL / name} ({cost} $)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Clipul de dans pe trend, pas cu pas")
    ap.add_argument("pas", choices=["cadru"])                       # pașii; „misca” vine când avem cheia Kie
    ap.add_argument("--n", type=int, default=2)                     # câte variante de cadru
    ap.add_argument("--res", default="2K", choices=list(IMG_USD))   # rezoluția imaginii
    a = ap.parse_args()
    cadru(a.n, a.res)
