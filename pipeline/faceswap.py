# Înlocuirea feței (Dennis, 05:24): fața din planșa avatarului pusă peste fața din fiecare cadru-cheie,
# ca identitatea să vină din avatar, nu din ce ghicește modelul de imagine.
# InsightFace (detecție + inswapper_128) + GFPGAN v1.4 (refacerea detaliilor feței). Doar CPU.
# Licență: inswapper e gratuit doar pentru uz necomercial (demo HackStage); pentru produs, licență sau alt model.
#
# Test pe cadrele unui script, fără să suprascrie nimic (scrie swap.png lângă start.png):
#   python3 -m modal run faceswap.py --script-id 097cd24d-64c8-44d1-83cd-861770578667
import os

import modal

app = modal.App("content-farm-faceswap")
secrets = [modal.Secret.from_name("content-farm-supabase")]

INSWAPPER = "https://huggingface.co/ezioruan/inswapper_128.onnx/resolve/main/inswapper_128.onnx"
GFPGAN = "https://github.com/TencentARC/GFPGAN/releases/download/v1.3.4/GFPGANv1.4.pth"


def _models():
    import urllib.request
    os.makedirs("/models", exist_ok=True)
    for url in (INSWAPPER, GFPGAN):
        urllib.request.urlretrieve(url, "/models/" + url.rsplit("/", 1)[1])
    from insightface.app import FaceAnalysis  # descarcă buffalo_l în imagine
    FaceAnalysis(name="buffalo_l", root="/models", providers=["CPUExecutionProvider"]).prepare(ctx_id=-1)
    from gfpgan import GFPGANer  # descarcă și detectorul / parserul feței ale facexlib în imagine
    GFPGANer(model_path="/models/GFPGANv1.4.pth", upscale=1, arch="clean", channel_multiplier=2, bg_upsampler=None)


image = (modal.Image.debian_slim(python_version="3.11")
         .apt_install("build-essential", "libgl1", "libglib2.0-0")
         .pip_install("numpy<2", "opencv-python-headless==4.9.0.80", "onnxruntime==1.17.3", "Cython", "requests")
         .pip_install("insightface==0.7.3")
         .pip_install("torch==2.0.1", "torchvision==0.15.2", index_url="https://download.pytorch.org/whl/cpu")
         .pip_install("basicsr==1.4.2", "facexlib==0.3.0", "gfpgan==1.3.8", extra_options="--no-build-isolation")
         # basicsr / facexlib aduc opencv-python nou, care urcă numpy la 2.x și strică onnxruntime (compilat pe numpy 1)
         .pip_install("numpy==1.26.4", "opencv-python==4.9.0.80", "opencv-python-headless==4.9.0.80",
                      "onnxruntime==1.17.3")
         .run_function(_models))


def _sb():
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return url, {"apikey": key, "Authorization": f"Bearer {key}"}


def _get(path: str) -> bytes:
    import requests
    url, _ = _sb()
    full = path if path.startswith("http") else f"{url}/storage/v1/object/public/media/{path}"
    r = requests.get(full, timeout=120)
    r.raise_for_status()
    return r.content


def _put(path: str, data: bytes, mime: str):
    import requests
    url, h = _sb()
    r = requests.post(f"{url}/storage/v1/object/media/{path}", data=data,
                      headers={**h, "Content-Type": mime, "x-upsert": "true"}, timeout=120)
    r.raise_for_status()


class Swapper:
    def __init__(self):
        import insightface
        from insightface.app import FaceAnalysis
        self.fa = FaceAnalysis(name="buffalo_l", root="/models", providers=["CPUExecutionProvider"])
        self.fa.prepare(ctx_id=-1, det_size=(640, 640))
        self.sw = insightface.model_zoo.get_model("/models/inswapper_128.onnx", providers=["CPUExecutionProvider"])
        try:  # refacerea detaliilor feței (inswapper lucrează la 128 px); fără ea, fața rămâne puțin moale
            from gfpgan import GFPGANer
            self.gf = GFPGANer(model_path="/models/GFPGANv1.4.pth", upscale=1, arch="clean", channel_multiplier=2,
                               bg_upsampler=None)
        except Exception as e:
            print("GFPGAN indisponibil:", e)
            self.gf = None

    def source(self, data: bytes):
        import cv2, numpy as np
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        faces = self.fa.get(img)
        if not faces:
            raise RuntimeError("nicio față în planșa avatarului")
        return max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))

    def swap(self, data: bytes, src) -> tuple[bytes | None, int]:
        """Întoarce imaginea cu fața înlocuită (PNG) și câte fețe a înlocuit; None dacă nu e nicio față în cadru."""
        import cv2, numpy as np
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        faces = [f for f in self.fa.get(img) if (f.bbox[2] - f.bbox[0]) >= 40]  # fețele foarte mici rămân cum sunt
        if not faces:
            return None, 0
        # doar fața cea mai mare: artistul (într-un cadru cu mulțime, ceilalți nu devin el)
        face = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
        out = self.sw.get(img, face, src, paste_back=True)
        if self.gf:
            _, _, out = self.gf.enhance(out, has_aligned=False, only_center_face=False, paste_back=True, weight=0.6)
        ok, buf = cv2.imencode(".png", out)
        return buf.tobytes(), 1


@app.function(image=image, secrets=secrets, timeout=900, cpu=4, memory=8192)
def swap_script(script_id: str, avatar_sheet: str = "avatars/selly/sheets/pro_sheet_detail.png",
                write_start: bool = False) -> list:
    """Înlocuiește fața în cadrele-cheie de start ale unui script. Test: scrie swap.png; write_start=True: peste start."""
    import requests
    url, h = _sb()
    r = requests.get(f"{url}/rest/v1/jobs", headers=h, timeout=60, params={
        "script_id": f"eq.{script_id}", "type": "in.(keyframe,keyframe.pro,image.t2i)", "status": "eq.done",
        "select": "input,output", "order": "created_at.desc"})
    r.raise_for_status()
    seen, frames = set(), []
    for j in r.json():
        i = j["input"].get("shot_index")
        if j["input"].get("role", "start") != "start" or i in seen or not (j.get("output") or {}).get("path"):
            continue
        seen.add(i)
        frames.append((i, j["output"]["path"]))
    sw = Swapper()
    src = sw.source(_get(avatar_sheet))
    res = []
    for i, path in sorted(frames):
        out, n = sw.swap(_get(path), src)
        if out is None:
            res.append((i, path, "fără față, rămâne cum e"))
            continue
        dest = path if write_start else path.rsplit("/", 1)[0] + "/swap.png"
        _put(dest, out, "image/png")
        res.append((i, dest, "față înlocuită"))
    for x in res:
        print(*x)
    return res


@app.local_entrypoint()
def main(script_id: str, write_start: bool = False):
    swap_script.remote(script_id, write_start=write_start)
