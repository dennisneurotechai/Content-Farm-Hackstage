# Vocea lui Selly (acord complet dat la eveniment). Clona există deja (VOICE_ID); aici facem voiceover-ul cu ton controlat.
#
# Modul principal, complet automat:
#   direct - creierul regizor (Claude) citește scenariul, împarte voiceover-ul în momente cu aceeași emoție,
#            scrie pentru fiecare indicațiile de ton (tag-uri Eleven v3, ca la un agent vocal), apoi v3 generează
#            2 variante pe moment, transcrierea automată o alege pe cea care spune exact textul, iar momentele
#            se lipesc cu pauze naturale.
#            python3 -m modal run voice.py
# Alte moduri: --mode takes (TTS stabil pe frază), --mode v3 (text fix cu tag-uri), --mode clone --audio <fișier>
import modal

app = modal.App("content-farm-voice")
image = modal.Image.debian_slim(python_version="3.11").apt_install("ffmpeg").pip_install("requests")
# content-farm-elevenlabs (13 dec, Cristian): cheia ElevenLabs a contului lui Cristian, pentru voce și video;
# fiind a doua în listă, bate cheile ElevenLabs vechi din content-farm-supabase (verificat cu amprenta cheii)
secrets = [modal.Secret.from_name("content-farm-supabase"), modal.Secret.from_name("content-farm-elevenlabs")]

VOICE_ID = "H8PN5XwGOJUwfUm4e2it"  # clona 1:1 a lui Selly (aceeași înregistrare ca clona lui Dennis de la 19:53), pe contul lui Cristian; = avatars.voice_id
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


CONTEXT = ("Clip vertical de 20-25 s pentru festivalul Beach, Please!. Selly, în voiceover, peste cadre fără dialog: "
           "o celulă de închisoare noaptea, o evadare prin ploaie, apoi drop-ul muzicii pe festival. "
           "Tonul urcă de la resemnare calmă la mister, apoi la hotărâre și la entuziasm pe final.")

DIRECTOR = """Ești regizorul de voce al unui clip scurt. Primești contextul și replicile voiceover-ului, în ordine.
Împarte replicile în 3-5 momente: replici consecutive care au aceeași emoție. Pentru fiecare moment scrie textul
pentru ElevenLabs Eleven v3: replicile exact cum sunt (nu schimba, nu adăuga și nu scoate niciun cuvânt), cu
tag-uri de interpretare în engleză, între paranteze drepte, puse înaintea frazei pe care o colorează.
Tag-uri bune: [calm], [serious], [low voice], [whispers], [thoughtful], [mysterious], [determined], [confident],
[excited], [building energy], [smiles], [sighs], [exhales], [pause]. Cel mult 2 tag-uri pe frază; vocea trebuie
să rămână naturală, de om real, nu de actor de teatru. Folosește „...” pentru pauze în frază.
Răspunde doar cu JSON: {"beats": [{"emotion": "<ce transmite, 3-6 cuvinte, în română>",
"lines": [<indicii replicilor, de la 0>], "v3_text": "<textul cu tag-uri>"}]}"""


def _claude(system: str, user: str) -> dict:
    import json, os, re, requests
    r = requests.post("https://api.anthropic.com/v1/messages", timeout=120,
                      headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01",
                               "content-type": "application/json"},
                      json={"model": "claude-opus-5-5", "max_tokens": 2000, "system": system,
                            "messages": [{"role": "user", "content": user}]})
    r.raise_for_status()
    txt = "".join(b.get("text", "") for b in r.json()["content"])
    return json.loads(re.search(r"\{.*\}", txt, re.S).group(0))


def _words(t: str) -> str:
    import re, unicodedata
    t = re.sub(r"\[[^\]]*\]", " ", t).lower()
    t = "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")
    return " ".join(re.findall(r"[a-z]+", t))


def _transcript(mp3: bytes) -> str:
    import requests
    r = requests.post(f"{API}/speech-to-text", headers={"xi-api-key": _key()}, timeout=120,
                      data={"model_id": "scribe_v1", "language_code": "ro"},
                      files={"file": ("take.mp3", mp3, "audio/mpeg")})
    return r.json().get("text", "") if r.status_code < 300 else ""


def _timing(mp3: bytes, lines: list) -> list:
    """Începutul și sfârșitul fiecărei replici în audio, din transcrierea cu timpi pe cuvânt (pentru tăieturile montajului)."""
    import difflib, requests
    r = requests.post(f"{API}/speech-to-text", headers={"xi-api-key": _key()}, timeout=180,
                      data={"model_id": "scribe_v1", "language_code": "ro", "timestamps_granularity": "word"},
                      files={"file": ("vo.mp3", mp3, "audio/mpeg")})
    r.raise_for_status()
    heard = [(w2, w["start"], w["end"]) for w in r.json().get("words", []) if w.get("type") == "word"
             for w2 in _words(w["text"]).split()]
    script = [(tok, li) for li, line in enumerate(lines) for tok in _words(line).split()]
    sm = difflib.SequenceMatcher(None, [t for t, _ in script], [h for h, _, _ in heard], autojunk=False)
    span = {}
    for a, b, n in sm.get_matching_blocks():
        for k in range(n):
            li = script[a + k][1]
            st, en = heard[b + k][1], heard[b + k][2]
            lo, hi = span.get(li, (st, en))
            span[li] = (min(lo, st), max(hi, en))
    out, prev_end = [], 0.0
    for li in range(len(lines)):
        st, en = span.get(li, (prev_end, prev_end + 0.5))
        out.append({"line": lines[li], "start": round(st, 3), "end": round(en, 3)})
        prev_end = en
    return out


@app.function(image=image, secrets=secrets, timeout=300)
def align(audio: bytes, lines: list = None) -> bytes:
    import json
    return json.dumps(_timing(audio, lines or LINES), ensure_ascii=False, indent=2).encode()


@app.function(image=image, secrets=secrets, timeout=900)
def direct(lines: list = None, context: str = CONTEXT, takes_per_beat: int = 2) -> dict:
    import difflib, json, subprocess, tempfile, requests
    lines = lines or LINES
    plan = _claude(DIRECTOR, json.dumps({"context": context, "lines": lines}, ensure_ascii=False))
    d = tempfile.mkdtemp()
    parts, report = [], []
    for bi, beat in enumerate(plan["beats"]):
        target = _words(" ".join(lines[i] for i in beat["lines"]))
        best = None
        for k in range(takes_per_beat):
            r = requests.post(f"{API}/text-to-speech/{VOICE_ID}?output_format=mp3_44100_192", timeout=300,
                              headers={"xi-api-key": _key(), "Content-Type": "application/json"},
                              json={"text": beat["v3_text"], "model_id": "eleven_v3", "language_code": "ro",
                                    "seed": 3000 + 10 * bi + k, "voice_settings": {"stability": 0.5,
                                                                                    "similarity_boost": 0.9}})
            if r.status_code >= 300:
                raise RuntimeError(f"v3 moment {bi + 1}: {r.status_code} {r.text[:300]}")
            heard = _words(_transcript(r.content))
            score = difflib.SequenceMatcher(None, target, heard).ratio()
            if not best or score > best[0]:
                best = (score, r.content, heard)
        path = f"{d}/b{bi}.wav"
        open(f"{d}/b{bi}.mp3", "wb").write(best[1])
        # liniștea de la capete tăiată, apoi o pauză scurtă între momente
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{d}/b{bi}.mp3", "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.45",
                        "-ar", "44100", "-ac", "1", path], check=True)
        parts.append(path)
        report.append({"moment": bi + 1, "emotie": beat["emotion"], "text": beat["v3_text"],
                       "potrivire_text": round(best[0], 3)})
    open(f"{d}/list.txt", "w").write("".join(f"file '{p}'\n" for p in parts))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", f"{d}/list.txt",
                    "-af", "silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.45:"
                    "stop_threshold=-40dB:stop_silence=0.4,loudnorm=I=-16:TP=-1.5",  # pauzele lungi din v3 strânse la 0,4 s
                    "-b:a", "192k", f"{d}/vo.mp3"], check=True)
    vo = open(f"{d}/vo.mp3", "rb").read()
    return {"selly_vo.mp3": vo,
            "regie_voce.json": json.dumps(report, ensure_ascii=False, indent=2).encode(),
            "timing.json": json.dumps(_timing(vo, lines), ensure_ascii=False, indent=2).encode()}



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
def main(mode: str = "direct", audio: str = "", outdir: str = "~/Downloads/selly_voce"):
    import os
    outdir = os.path.expanduser(outdir)
    os.makedirs(outdir, exist_ok=True)
    if mode == "direct":
        files = direct.remote()
    elif mode == "align":  # timpii replicilor pentru un voiceover existent
        files = {"timing.json": align.remote(open(os.path.expanduser(audio), "rb").read())}
    elif mode == "v3":
        files = v3.remote()
    elif mode == "clone":
        print("voice_id nou:", clone.remote(open(os.path.expanduser(audio), "rb").read()))
        return
    else:
        files = takes.remote()
    for name, data in files.items():
        open(f"{outdir}/{name}", "wb").write(data)
    if "regie_voce.json" in files:
        print(files["regie_voce.json"].decode())
    print(f"{len(files)} fișiere în {outdir}")
