# Vocea lui Selly (acord complet dat la eveniment). Clona există deja (VOICE_ID); aici facem voiceover-ul cu ton controlat.
#
# Trei moduri, de la cel mai controlat la cel mai automat:
#   sts    - cineva din echipă citește replica exact cu tonul dorit, iar ElevenLabs o transformă în vocea lui Selly.
#            python3 -m modal run voice.py --mode sts --audio ~/Downloads/inregistrare.m4a
#   takes  - TTS pe fiecare frază, cu frazele vecine ca și context (ton constant), 3 variante pe frază, alegi tu.
#            python3 -m modal run voice.py --mode takes
#   v3     - Eleven v3, tot textul dintr-o bucată, cu indicații de ton în paranteze drepte.
#            python3 -m modal run voice.py --mode v3
# Clonare nouă din alt material (doar dacă trebuie):  --mode clone --audio ~/Downloads/<reel>.mp4
import modal

app = modal.App("content-farm-voice")
image = modal.Image.debian_slim(python_version="3.11").apt_install("ffmpeg").pip_install("requests")
secrets = [modal.Secret.from_name("content-farm-supabase")]

VOICE_ID = "yEQYjsT1KzyD3VNSiOVX"  # clona lui Selly, făcută la 19:53
API = "https://api.elevenlabs.io/v1"

LINES = ["Viața de zi cu zi... e ca o închisoare.",
         "Și putem spune că am ales singuri să intrăm acolo.",
         "Doar că unii au un plan.",
         "Un plan despre cum să evadeze.",
         "Și așteaptă doar ocazia potrivită.",
         "Așa că în noaptea asta... am decis să nu mai fie doar un plan.",
         "Ci o evadare.",
         "Spre cel mai tare festival din estul Europei."]

# v3: indicațiile de ton rămân în paranteze drepte și nu se citesc
V3_TEXT = ("[calm, low voice, serious] Viața de zi cu zi... e ca o închisoare. "
           "Și putem spune că am ales singuri să intrăm acolo. "
           "[slower, almost whispering] Doar că unii au un plan. Un plan despre cum să evadeze. "
           "Și așteaptă doar ocazia potrivită. "
           "[determined, building energy] Așa că în noaptea asta... am decis să nu mai fie doar un plan. "
           "[excited, confident] Ci o evadare. Spre cel mai tare festival din estul Europei!")

# ton stabil: stabilitate mai mare și fără „style”, care produce variațiile aleatorii
STEADY = {"stability": 0.65, "similarity_boost": 0.9, "style": 0.0, "use_speaker_boost": True, "speed": 1.0}


def _key():
    import os
    return os.environ["ELEVENLABS_API_KEY"]


@app.function(image=image, secrets=secrets, timeout=600)
def takes(n: int = 3) -> dict:
    """Fiecare frază de n ori (seed diferit), cu fraza dinainte și cea de după ca și context."""
    import requests
    out = {}
    for i, line in enumerate(LINES):
        prev = " ".join(LINES[:i])[-300:]
        nxt = " ".join(LINES[i + 1:])[:300]
        for k in range(n):
            r = requests.post(f"{API}/text-to-speech/{VOICE_ID}?output_format=mp3_44100_192",
                              headers={"xi-api-key": _key(), "Content-Type": "application/json"},
                              json={"text": line, "model_id": "eleven_multilingual_v2", "language_code": "ro",
                                    "previous_text": prev, "next_text": nxt, "seed": 1000 + k,
                                    "voice_settings": STEADY}, timeout=120)
            if r.status_code >= 300:
                raise RuntimeError(f"tts fraza {i + 1}: {r.status_code} {r.text[:300]}")
            out[f"{i + 1:02d}_v{k + 1}.mp3"] = r.content
    return out


@app.function(image=image, secrets=secrets, timeout=600)
def v3(n: int = 2) -> dict:
    import requests
    out = {}
    for k in range(n):
        r = requests.post(f"{API}/text-to-speech/{VOICE_ID}?output_format=mp3_44100_192",
                          headers={"xi-api-key": _key(), "Content-Type": "application/json"},
                          json={"text": V3_TEXT, "model_id": "eleven_v3", "language_code": "ro", "seed": 2000 + k,
                                "voice_settings": {"stability": 0.5, "similarity_boost": 0.9}}, timeout=300)
        if r.status_code >= 300:
            raise RuntimeError(f"v3: {r.status_code} {r.text[:300]}")
        out[f"v3_v{k + 1}.mp3"] = r.content
    return out


@app.function(image=image, secrets=secrets, timeout=600)
def sts(audio: bytes) -> bytes:
    """Înregistrarea unui om din echipă, cu tonul dorit, devine vocea lui Selly (ritmul și intonația rămân)."""
    import json, subprocess, tempfile, requests
    d = tempfile.mkdtemp()
    open(f"{d}/in", "wb").write(audio)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{d}/in", "-ac", "1", "-ar", "44100",
                    "-af", "highpass=f=80,loudnorm=I=-18", f"{d}/rec.mp3"], check=True)
    r = requests.post(f"{API}/speech-to-speech/{VOICE_ID}?output_format=mp3_44100_192",
                      headers={"xi-api-key": _key()},
                      data={"model_id": "eleven_multilingual_sts_v2", "remove_background_noise": "true",
                            "voice_settings": json.dumps({"stability": 0.5, "similarity_boost": 0.95, "style": 0.0,
                                                          "use_speaker_boost": True})},
                      files={"audio": ("rec.mp3", open(f"{d}/rec.mp3", "rb"), "audio/mpeg")}, timeout=300)
    if r.status_code >= 300:
        raise RuntimeError(f"sts: {r.status_code} {r.text[:300]}")
    return r.content


@app.function(image=image, secrets=secrets, timeout=600)
def clone(audio: bytes) -> str:
    import subprocess, tempfile, requests
    d = tempfile.mkdtemp()
    open(f"{d}/in", "wb").write(audio)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{d}/in", "-t", "180", "-ac", "1", "-ar", "44100",
                    "-af", "highpass=f=80,lowpass=f=12000,loudnorm=I=-18", f"{d}/sample.mp3"], check=True)
    r = requests.post(f"{API}/voices/add", headers={"xi-api-key": _key()},
                      data={"name": "Selly (HackStage, acord la eveniment)", "remove_background_noise": "true"},
                      files={"files": ("sample.mp3", open(f"{d}/sample.mp3", "rb"), "audio/mpeg")}, timeout=300)
    if r.status_code >= 300:
        raise RuntimeError(f"clonare {r.status_code}: {r.text[:300]}")
    return r.json()["voice_id"]


@app.function(image=image, secrets=secrets, timeout=120)
def upload(data: bytes, dest: str, mime: str) -> str:
    """Urcă un fișier în bucket-ul media (public) și întoarce URL-ul."""
    import os, requests
    url, key = os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    r = requests.post(f"{url}/storage/v1/object/media/{dest}", data=data, timeout=120,
                      headers={"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": mime, "x-upsert": "true"})
    r.raise_for_status()
    return f"{url}/storage/v1/object/public/media/{dest}"


@app.local_entrypoint()
def main(mode: str = "takes", audio: str = "", outdir: str = "~/Downloads/selly_voce"):
    import os
    outdir = os.path.expanduser(outdir)
    os.makedirs(outdir, exist_ok=True)
    if mode == "sts":
        mp3 = sts.remote(open(os.path.expanduser(audio), "rb").read())
        files = {"selly_sts.mp3": mp3}
    elif mode == "v3":
        files = v3.remote()
    elif mode == "clone":
        print("voice_id nou:", clone.remote(open(os.path.expanduser(audio), "rb").read()))
        return
    else:
        files = takes.remote()
    for name, data in files.items():
        open(f"{outdir}/{name}", "wb").write(data)
    print(f"{len(files)} fișiere în {outdir}")
