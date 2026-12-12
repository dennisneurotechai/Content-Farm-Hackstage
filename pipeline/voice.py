# Vocea lui Selly (acord complet dat la eveniment): clonă instant ElevenLabs din reel-ul de la știri, apoi voiceover-ul.
# Rulare pe Mac:  python3 -m modal run voice.py --audio "~/Downloads/<reel>.mp4" --out ~/Downloads/selly_vo.mp3
import modal

app = modal.App("content-farm-voice")
image = modal.Image.debian_slim(python_version="3.11").apt_install("ffmpeg").pip_install("requests")
secrets = [modal.Secret.from_name("content-farm-supabase")]

TEXT = ("Viața de zi cu zi... e ca o închisoare. "
        "Și putem spune că am ales singuri să intrăm acolo. "
        "Doar că unii au un plan. Un plan despre cum să evadeze. "
        "Și așteaptă doar ocazia potrivită. "
        "Așa că în noaptea asta... am decis să nu mai fie doar un plan. "
        "Ci o evadare. "
        "Spre cel mai tare festival din estul Europei.")


@app.function(image=image, secrets=secrets, timeout=600)
def make_vo(audio: bytes, text: str = TEXT) -> bytes:
    import os, subprocess, tempfile, requests
    key = os.environ["ELEVENLABS_API_KEY"]
    d = tempfile.mkdtemp()
    open(f"{d}/in", "wb").write(audio)
    # vocea curată: mono, fără bas de fundal, primele 3 minute
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{d}/in", "-t", "180", "-ac", "1", "-ar", "44100",
                    "-af", "highpass=f=80,lowpass=f=12000,loudnorm=I=-18", f"{d}/sample.mp3"], check=True)
    r = requests.post("https://api.elevenlabs.io/v1/voices/add", headers={"xi-api-key": key},
                      data={"name": "Selly (HackStage, acord la eveniment)", "remove_background_noise": "true",
                            "description": "Clonă cu acordul lui Selly, folosită doar pentru clipul HackStage"},
                      files={"files": ("sample.mp3", open(f"{d}/sample.mp3", "rb"), "audio/mpeg")}, timeout=300)
    if r.status_code >= 300:
        raise RuntimeError(f"clonare {r.status_code}: {r.text[:300]}")
    voice_id = r.json()["voice_id"]
    print("voice_id", voice_id)
    t = requests.post(f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_192",
                      headers={"xi-api-key": key, "Content-Type": "application/json"},
                      json={"text": text, "model_id": "eleven_multilingual_v2", "language_code": "ro",
                            "voice_settings": {"stability": 0.42, "similarity_boost": 0.9, "style": 0.25,
                                               "use_speaker_boost": True, "speed": 0.95}}, timeout=300)
    if t.status_code >= 300:
        raise RuntimeError(f"tts {t.status_code}: {t.text[:300]}")
    return t.content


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
def main(audio: str = "", out: str = "~/Downloads/selly_vo.mp3", drone: str = ""):
    import os
    if drone:
        print("dronă:", upload.remote(open(os.path.expanduser(drone), "rb").read(), "assets/beach_drone.webp", "image/webp"))
    if audio:
        mp3 = make_vo.remote(open(os.path.expanduser(audio), "rb").read())
        open(os.path.expanduser(out), "wb").write(mp3)
        print("salvat", os.path.expanduser(out), len(mp3), "bytes")
