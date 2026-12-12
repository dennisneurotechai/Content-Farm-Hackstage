"""
Content Farm, motorul de imagini pe Modal (scris la HackStage, sâmbătă 12 decembrie 2026).

Ce face: ia din coada comună `jobs` (Supabase) joburile de imagine și le generează pe GPU-ul nostru.
Specificația: docs/07-motor-imagini.md, docs/09-avatar.md, docs/10-productie-video.md.

Tipuri de job pe care le ia (doar acestea; restul cozii e al altora):
  image.t2i     text → imagine (Z-Image Turbo, L40S)            input: prompt, width?, height?, seed?, lora?, out_path
  image.edit    imagini de referință + text → imagine            input: prompt, refs[], width?, height?, seed?, steps?, out_path
                (Qwen-Image-Edit-2511, H100)
  avatar.sheet  ca image.edit, plus rândul nou în avatar_assets  input: + avatar_id, kind, label
  keyframe      ca image.edit (cadrul-cheie al unui cadru)       input: + script_id?, shot_index?, role (start|end)

`refs` și `out_path` sunt căi în bucket-ul `media` (ex. avatars/<id>/source/front.jpg).
Rezultatul: output = { path, url, width, height, seed, gpu_seconds }, cost_usd = secunde GPU × preț.

Pornire:
  - cron la fiecare minut (golește coada);
  - endpointul web `kick` (POST), apelat de pipeline/ imediat după ce scrie joburi.

Secret Modal necesar (Dashboard → Secrets → Custom), nume `content-farm-supabase`:
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (proiectul HackStage, docfztvbvctrnqzhnsqt)
Comenzi, din rădăcina repo-ului:
  python3 -m modal deploy engine/app.py
  python3 -m modal run engine/app.py::drain_once      # test: golește coada o dată
"""
import io
import os
import time

import modal

APP_NAME = "content-farm-engine"
WORKER_ID = "engine-modal"
BUCKET = "media"

T2I_MODEL = "Tongyi-MAI/Z-Image-Turbo"
EDIT_MODEL = "Qwen/Qwen-Image-Edit-2511"

# Prețuri de listă Modal, $/oră, folosite pentru cost_usd. De verificat pe factura Modal după primul test.
GPU_PRICE_PER_HOUR = {"L40S": 1.95, "H100": 3.95}

T2I_TYPES = ["image.t2i"]
EDIT_TYPES = ["image.edit", "avatar.sheet", "keyframe"]

app = modal.App(APP_NAME)
models = modal.Volume.from_name("content-farm-models", create_if_missing=True)
secret = modal.Secret.from_name("content-farm-supabase")

gpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git")
    .pip_install(
        "torch",
        "torchvision",  # cerut de procesorul Qwen2-VL din Qwen-Image-Edit
        "transformers",
        "accelerate",
        "safetensors",
        "sentencepiece",
        "peft",
        "Pillow",
        "numpy",
        "requests",
        "git+https://github.com/huggingface/diffusers",
    )
    .env({"HF_HOME": "/models/hf"})
)
cpu_image = modal.Image.debian_slim(python_version="3.11").pip_install("requests", "fastapi[standard]")


# ───────────── Supabase (REST, fără SDK) ─────────────
def _sb():
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return url, {"apikey": key, "Authorization": f"Bearer {key}"}


def rpc(name: str, args: dict):
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/rest/v1/rpc/{name}", json=args,
                      headers={**h, "Content-Type": "application/json"}, timeout=30)
    r.raise_for_status()
    return r.json() if r.text else None


def claim(types: list[str]):
    rows = rpc("claim_job", {"p_worker": WORKER_ID, "p_types": types})
    return rows[0] if rows else None


def finish(job_id: str, output: dict | None, error: str | None = None, cost_usd: float | None = None):
    rpc("finish_job", {"p_id": job_id, "p_output": output, "p_error": error, "p_cost_usd": cost_usd})


def public_url(path: str) -> str:
    url, _ = _sb()
    return f"{url}/storage/v1/object/public/{BUCKET}/{path}"


def download(path_or_url: str) -> bytes:
    import requests
    src = path_or_url if path_or_url.startswith("http") else public_url(path_or_url)
    r = requests.get(src, timeout=60)
    r.raise_for_status()
    return r.content


def upload(path: str, data: bytes, content_type: str = "image/jpeg") -> str:
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/storage/v1/object/{BUCKET}/{path}", data=data,
                      headers={**h, "Content-Type": content_type, "x-upsert": "true"}, timeout=120)
    r.raise_for_status()
    return public_url(path)


def insert_avatar_asset(avatar_id: str, kind: str, label: str | None, path: str):
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/rest/v1/avatar_assets",
                      json={"avatar_id": avatar_id, "kind": kind, "label": label, "url": path, "status": "pending"},
                      headers={**h, "Content-Type": "application/json", "Prefer": "return=minimal"}, timeout=30)
    r.raise_for_status()


def photo_finish(img, seed: int = 0, strength: float = 1.0):
    """Finisaj de fotografie reală (docs/11-realism.md): ia aspectul curat de randare.
    Granulație de film (mai mult în umbre), aberație cromatică ușoară la margini,
    vinietare naturală, o mică pierdere de claritate și compresie JPEG reală."""
    import numpy as np
    from PIL import Image, ImageFilter
    if strength <= 0:
        return img.convert("RGB")
    rng = np.random.default_rng(seed)
    im = img.convert("RGB")
    # 1. o mică pierdere de claritate, cum face un obiectiv real la diafragmă mare
    im = im.filter(ImageFilter.GaussianBlur(radius=0.35 * strength))
    a = np.asarray(im).astype(np.float32) / 255.0
    h, w, _ = a.shape
    # 2. aberație cromatică: roșul și albastrul ușor decalate spre margini
    shift = max(1, int(round(w * 0.0012 * strength)))
    a[:, :, 0] = np.roll(a[:, :, 0], shift, axis=1)
    a[:, :, 2] = np.roll(a[:, :, 2], -shift, axis=1)
    # 3. vinietare naturală
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    a *= (1 - 0.18 * strength * np.clip(r - 0.35, 0, None) ** 1.6)[..., None]
    # 4. granulație: zgomot de luminanță, mai puternic în umbre, plus puțin zgomot de culoare
    lum = a.mean(axis=2, keepdims=True)
    grain = rng.normal(0, 1, (h, w, 1)).astype(np.float32)
    chroma = rng.normal(0, 1, (h, w, 3)).astype(np.float32)
    amount = (0.010 + 0.022 * (1 - lum)) * strength
    a = a + grain * amount + chroma * 0.003 * strength
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8"))
    # 5. compresie JPEG reală (ca o poză trimisă de pe telefon), apoi redeschisă
    buf = io.BytesIO()
    out.save(buf, format="JPEG", quality=86)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def to_jpeg(img) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=92)  # fără metadate
    return buf.getvalue()


def default_path(job: dict) -> str:
    return f"engine/{job['type'].replace('.', '_')}/{job['id']}.jpg"


# ───────────── Text → imagine: Z-Image Turbo pe L40S ─────────────
@app.cls(gpu="L40S", image=gpu_image, volumes={"/models": models}, secrets=[secret],
         timeout=3600, scaledown_window=60, max_containers=1)
class TextToImage:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import ZImagePipeline
        self.pipe = ZImagePipeline.from_pretrained(T2I_MODEL, torch_dtype=torch.bfloat16).to("cuda")
        self.lora = None
        models.commit()

    def _set_lora(self, lora):
        if lora == self.lora:
            return
        if self.lora:
            self.pipe.unload_lora_weights()
            self.lora = None
        if lora:
            self.pipe.load_lora_weights(lora, adapter_name="subject")
            self.lora = lora

    @modal.method()
    def drain(self, max_jobs: int = 60) -> dict:
        import inspect
        import torch
        done = failed = 0
        params = inspect.signature(self.pipe.__call__).parameters
        while done + failed < max_jobs:
            job = claim(T2I_TYPES)
            if not job:
                break
            t = time.time()
            try:
                inp = job.get("input") or {}
                self._set_lora(inp.get("lora"))
                w, h = int(inp.get("width") or 864), int(inp.get("height") or 1536)
                seed = int(inp.get("seed") or 0) % (2**31)
                kw = dict(prompt=inp["prompt"], width=w, height=h, num_inference_steps=9, guidance_scale=0.0,
                          generator=torch.Generator("cuda").manual_seed(seed))
                if "max_sequence_length" in params:
                    kw["max_sequence_length"] = 1024
                img = self.pipe(**kw).images[0]
                img = photo_finish(img, seed, float(inp.get("finish", 1.0)))
                path = inp.get("out_path") or default_path(job)
                url = upload(path, to_jpeg(img))
                secs = round(time.time() - t, 2)
                finish(job["id"], {"path": path, "url": url, "width": w, "height": h, "seed": seed,
                                   "gpu_seconds": secs},
                       cost_usd=round(secs / 3600 * GPU_PRICE_PER_HOUR["L40S"], 4))
                done += 1
            except Exception as e:  # un job stricat nu oprește coada
                finish(job["id"], None, error=str(e)[:900])
                failed += 1
        return {"done": done, "failed": failed}


# ───────────── Referințe + text → imagine: Qwen-Image-Edit-2511 pe H100 ─────────────
@app.cls(gpu="H100", image=gpu_image, volumes={"/models": models}, secrets=[secret],
         timeout=3600, scaledown_window=120, max_containers=1)
class EditWithRefs:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import QwenImageEditPlusPipeline  # pipeline-ul cu mai multe imagini de referință
        self.pipe = QwenImageEditPlusPipeline.from_pretrained(EDIT_MODEL, torch_dtype=torch.bfloat16).to("cuda")
        models.commit()

    @modal.method()
    def drain(self, max_jobs: int = 40) -> dict:
        import inspect
        import torch
        from PIL import Image
        done = failed = 0
        params = inspect.signature(self.pipe.__call__).parameters
        while done + failed < max_jobs:
            job = claim(EDIT_TYPES)
            if not job:
                break
            t = time.time()
            try:
                inp = job.get("input") or {}
                refs = [Image.open(io.BytesIO(download(p))).convert("RGB") for p in (inp.get("refs") or [])]
                if not refs:
                    raise ValueError("input.refs e gol: image.edit, avatar.sheet și keyframe cer cel puțin o referință")
                seed = int(inp.get("seed") or 0) % (2**31)
                kw = dict(image=refs if len(refs) > 1 else refs[0], prompt=inp["prompt"],
                          num_inference_steps=int(inp.get("steps") or 40),
                          generator=torch.Generator("cuda").manual_seed(seed))
                if "true_cfg_scale" in params:
                    kw["true_cfg_scale"] = float(inp.get("cfg") or 4.0)
                if "negative_prompt" in params:
                    kw["negative_prompt"] = inp.get("negative") or " "
                w, h = inp.get("width"), inp.get("height")
                if w and h and "width" in params and "height" in params:
                    kw["width"], kw["height"] = int(w), int(h)
                img = self.pipe(**kw).images[0]
                # planșele rămân curate (referință); cadrele-cheie primesc finisajul foto
                default_finish = 0.0 if job["type"] == "avatar.sheet" else 1.0
                img = photo_finish(img, seed, float(inp.get("finish", default_finish)))
                path = inp.get("out_path") or default_path(job)
                url = upload(path, to_jpeg(img))
                if job["type"] == "avatar.sheet" and inp.get("avatar_id"):
                    insert_avatar_asset(inp["avatar_id"], inp.get("kind") or "sheet_general", inp.get("label"), path)
                secs = round(time.time() - t, 2)
                finish(job["id"], {"path": path, "url": url, "width": img.width, "height": img.height,
                                   "seed": seed, "refs": len(refs), "gpu_seconds": secs},
                       cost_usd=round(secs / 3600 * GPU_PRICE_PER_HOUR["H100"], 4))
                done += 1
            except Exception as e:
                finish(job["id"], None, error=str(e)[:900])
                failed += 1
        return {"done": done, "failed": failed}


# ───────────── Pornirea: verifică coada pe CPU, pornește GPU-ul doar dacă are de lucru ─────────────
def queued_count(types: list[str]) -> int:
    import requests
    url, h = _sb()
    r = requests.get(f"{url}/rest/v1/jobs", params={"select": "id", "status": "eq.queued",
                                                    "type": f"in.({','.join(types)})", "limit": "1"},
                     headers=h, timeout=30)
    r.raise_for_status()
    return len(r.json())


@app.function(image=cpu_image, secrets=[secret], timeout=3600)
def drain_once() -> dict:
    result = {}
    if queued_count(T2I_TYPES):
        result["t2i"] = TextToImage().drain.remote()
    if queued_count(EDIT_TYPES):
        result["edit"] = EditWithRefs().drain.remote()
    print(result or "coada e goală")
    return result


@app.function(image=cpu_image, secrets=[secret], schedule=modal.Cron("* * * * *"), timeout=3600)
def tick():
    drain_once.local()


@app.function(image=cpu_image, secrets=[secret])
@modal.fastapi_endpoint(method="POST")
def kick():
    """Apelat de pipeline/ după ce scrie joburi: pornește golirea cozii fără să aștepte cron-ul."""
    drain_once.spawn()
    return {"ok": True}
