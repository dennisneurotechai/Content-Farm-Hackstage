"""
Încarcă pozele unui artist (făcute la eveniment, cu acordul lui) și pornește planșele pe motorul nostru.

  python3 -m modal run avatar_upload.py --folder ~/Downloads/avatars/artist-a --name "Selly" --slug selly

Ce face, într-un singur pas:
  1. urcă pozele în media/avatars/<slug>/source/ (fără EXIF, fără locație);
  2. creează rândul din `avatars` (kind = artist, acordul în `consent`, regula 9.2) și câte un `avatar_assets`
     `source_photo` pe poză; `sheet_url` = poza de față, ca pipeline-ul să aibă referință imediat;
  3. pune două joburi `avatar.sheet` pe Qwen-Image-Edit: planșa generală (față, trei sferturi, profil, spate)
     și planșa feței (față, trei sferturi, două profile), apoi pornește motorul.
Secretul: `content-farm-supabase` (același ca engine/ și pipeline/).
"""
import os
import pathlib

import modal

app = modal.App("content-farm-avatar-upload")
secret = modal.Secret.from_name("content-farm-supabase")
image = modal.Image.debian_slim(python_version="3.11").pip_install("requests", "Pillow")

SHEET_GENERAL = ("Create a photographic character reference sheet of this exact person: four full-body views side by "
                 "side on one plain light grey studio background, left to right: front, three-quarter, side profile, "
                 "back. Exactly the same face, haircut, beard, earrings and the same clothes as in the reference photos. "
                 "Soft even studio light, sharp focus, natural skin with pores, real fabric. Not a render, not CGI, "
                 "no beautification.")
SHEET_FACE = ("Create a photographic head-and-shoulders reference sheet of this exact person: four views side by side on "
              "one plain light grey background, left to right: front, three-quarter left, left profile, right profile. "
              "Exactly the same face, eyes, nose, ears, earrings, haircut and beard as in the reference photos. Soft "
              "even light, sharp focus on the eyes, natural skin with pores and blemishes. Not a render, not CGI, "
              "no beautification.")

FACE_ORDER = ["front_close", "front_waist", "full_front"]
SIDE_ORDER = ["profile_left_close", "profile_right_close", "full_profile_left", "profile_left_waist"]
BODY_ORDER = ["full_front", "full_profile_left", "full_back"]


@app.function(image=image, secrets=[secret], timeout=600)
def ingest(name: str, slug: str, files: dict, consent: dict) -> dict:
    import io

    import requests
    from PIL import Image, ImageOps

    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    h = {"apikey": key, "Authorization": f"Bearer {key}"}

    def rest(method, table, body=None, params=None):
        r = requests.request(method, f"{url}/rest/v1/{table}", json=body, params=params, timeout=30,
                             headers={**h, "Content-Type": "application/json", "Prefer": "return=representation"})
        if r.status_code >= 400:
            raise RuntimeError(f"{table}: {r.status_code} {r.text[:300]}")
        return r.json()

    paths = {}
    for fname, data in files.items():
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        im.thumbnail((1536, 1536))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=92)  # fără EXIF
        path = f"avatars/{slug}/source/{pathlib.Path(fname).stem}.jpg"
        r = requests.post(f"{url}/storage/v1/object/media/{path}", data=buf.getvalue(), timeout=120,
                          headers={**h, "Content-Type": "image/jpeg", "x-upsert": "true"})
        r.raise_for_status()
        paths[pathlib.Path(fname).stem] = path

    pick = lambda order: [paths[k] for k in order if k in paths]
    face = (pick(FACE_ORDER) or list(paths.values()))[0]
    avatar = rest("POST", "avatars", {
        "name": name, "kind": "artist", "consent": consent, "sheet_url": face, "refs": list(paths.values()),
        "description": f"{name}, artist Global Records; poze făcute la HackStage, 12 decembrie 2026."})[0]
    rest("POST", "avatar_assets", [{"avatar_id": avatar["id"], "kind": "source_photo", "label": k, "url": p,
                                    "status": "approved"} for k, p in paths.items()])

    body_refs = pick(BODY_ORDER)[:3] or [face]
    face_refs = ([face] + pick(SIDE_ORDER))[:3]
    jobs = [
        {"type": "avatar.sheet", "provider": "engine", "avatar_id": avatar["id"],
         "input": {"prompt": SHEET_GENERAL, "refs": body_refs, "avatar_id": avatar["id"], "kind": "sheet_general",
                   "label": "planșa generală", "width": 1536, "height": 1024, "seed": 7,
                   "out_path": f"avatars/{slug}/sheets/general.jpg"}},
        {"type": "avatar.sheet", "provider": "engine", "avatar_id": avatar["id"],
         "input": {"prompt": SHEET_FACE, "refs": face_refs, "avatar_id": avatar["id"], "kind": "sheet_face",
                   "label": "planșa feței", "width": 1536, "height": 1024, "seed": 11,
                   "out_path": f"avatars/{slug}/sheets/face.jpg"}},
    ]
    rest("POST", "jobs", jobs)
    try:
        modal.Function.from_name("content-farm-engine", "drain_once").spawn()
    except Exception as e:
        print("motorul pornește din cron:", e)
    return {"avatar_id": avatar["id"], "photos": len(paths), "sheet_url": face,
            "public": f"{url}/storage/v1/object/public/media/avatars/{slug}/sheets/"}


@app.local_entrypoint()
def main(folder: str, name: str, slug: str, permis: str = "demo HackStage, postări pe conturile de test"):
    folder = pathlib.Path(os.path.expanduser(folder))
    files = {p.name: p.read_bytes() for p in sorted(folder.iterdir())
             if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".heic")}
    if not files:
        raise SystemExit(f"Nicio poză în {folder}")
    consent = {"cine": name, "cum": "acord complet dat la eveniment, confirmat de Dennis Borșos",
               "data": "2026-12-12", "ce_e_permis": permis, "pana_cand": "până la revocare",
               "regula": "HackStage art. 9.2"}
    print(ingest.remote(name, slug, files, consent))
