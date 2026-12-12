"""
Clonează vocea lui Selly în ElevenLabs (clonă instant, pe contul lui Cristian) din replicile alese de segmente.py
și o compară cu originalul: aceleași fraze, spuse de Selly și de clonă (eleven_multilingual_v2 și eleven_v3),
plus o frază cu mult „r” (Selly are „r”-ul rârâit, graseiat; clona trebuie să-l păstreze).
Cine îl rulează: Cristian / Claude, cu venv-ul din worker/tmp/voce (gitignored).
Ce atinge: ElevenLabs (voices/add, text-to-speech), bucket-ul public `media` din Supabase (fișierul de comparație),
avatars.voice_id pentru Selly (doar cu ARG --salveaza-avatar). Scrie cmp/ și clona.json. Cheile vin din worker/.env.
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np, requests

D = Path(__file__).resolve().parents[1] / "tmp" / "voce"   # datele (audio, transcrieri, replici) stau în worker/tmp/voce, gitignored
API = "https://api.elevenlabs.io/v1"
# Ce cheie ElevenLabs folosește (numele variabilei din worker/.env): implicit contul din .env;
# ELEVEN_KEY_VAR=ELEVENLABS_API_KEY_CRISTIAN clonează pe contul lui Cristian (cristian@iosub.ro)
CHEIE = os.environ.get("ELEVEN_KEY_VAR", "ELEVENLABS_API_KEY")
NUME = "Selly (HackStage, acord la eveniment 12 dec)"
DESCRIERE = "Clonă instant din clipuri publice de pe canalul lui Selly; acord complet dat la eveniment (avatars.consent), doar pentru demo HackStage și conturile de test."
# Frazele cu mult „r”: aici se aude dacă clona păstrează „r”-ul graseiat al lui Selly
FRAZE_R = ["Frate, rar am trăit așa ceva: trei rânduri de oameni, la rampă, răcnind refrenul până dimineața.",
           "Ne revedem la Beach, Please! Biletele sunt pe beachplease.ro, grăbiți-vă, că se termină repede."]
MODELE = ["eleven_multilingual_v2", "eleven_v3"]
# Clona veche a lui Selly de pe același cont (din 12 dec), comparată pe aceleași fraze cu cea nouă
VECHE = os.environ.get("VOCE_VECHE", "")   # id-ul unei clone vechi de comparat; gol = fără comparație (contul lui Dennis nu se mai folosește, 13 dec)


def env(nume: str) -> str:
    """O valoare din worker/.env, fără s-o afișeze."""
    for l in (Path(__file__).resolve().parents[1] / ".env").read_text().splitlines():
        if l.startswith(nume + "="):
            return l.split("=", 1)[1].strip().strip('"')
    sys.exit(f"lipsește {nume} în worker/.env")


def cloneaza(sel: dict) -> str:
    """Creează clona din toate replicile de antrenare (fișiere separate, cum cere ElevenLabs) și întoarce voice_id."""
    fis = [("files", (Path(r["fis"]).name, (D / r["fis"]).open("rb"), "audio/mpeg")) for r in sel["antrenare"]]
    r = requests.post(f"{API}/voices/add", headers={"xi-api-key": env(CHEIE)}, timeout=600,
                      data={"name": NUME, "description": DESCRIERE, "remove_background_noise": "false",
                            "labels": json.dumps({"language": "ro", "accent": "românesc, r graseiat", "gender": "male"})},
                      files=fis)
    if r.status_code >= 300:
        sys.exit(f"clonare {r.status_code}: {r.text[:300]}")
    return r.json()["voice_id"]


def tts(vid: str, text: str, model: str, dest: Path):
    """O frază rostită de clonă; setări care țin aproape de vocea sursă (similaritate mare, stil 0)."""
    vs = {"stability": 0.5, "similarity_boost": 0.9, "style": 0.0, "use_speaker_boost": True}
    if model == "eleven_v3":
        vs = {"stability": 0.5, "similarity_boost": 0.9}
    r = requests.post(f"{API}/text-to-speech/{vid}?output_format=mp3_44100_128", timeout=180,
                      headers={"xi-api-key": env(CHEIE)},
                      json={"text": text, "model_id": model, "language_code": "ro", "voice_settings": vs})
    if r.status_code >= 300:
        print("  TTS", model, r.status_code, r.text[:200]); return False
    dest.write_bytes(r.content); return True


def emb(enc, f: Path):
    """Amprenta vocală (resemblyzer) a unui fișier audio."""
    from resemblyzer import preprocess_wav
    return enc.embed_utterance(preprocess_wav(f))


def main():
    from resemblyzer import VoiceEncoder
    sel = json.loads((D / "selectie.json").read_text())
    st = D / f"clona-{CHEIE}.json"   # câte o clonă pe cont (cheie)
    vid = json.loads(st.read_text())["voice_id"] if st.exists() else cloneaza(sel)
    st.write_text(json.dumps({"voice_id": vid, "nume": NUME}, indent=1))
    print("voice_id:", vid)
    cmp_ = D / os.environ.get("CMP_DIR", "cmp"); cmp_.mkdir(exist_ok=True)
    enc = VoiceEncoder("cpu")
    orig = [emb(enc, D / r["fis"]) for r in sel["test"]]
    c = np.mean(orig, axis=0); c /= np.linalg.norm(c)
    voci = {"noua": vid, **({"veche": VECHE} if VECHE else {})}
    rez, lista = {f"{n}/{m}": [] for n in voci for m in MODELE}, []
    pauza = cmp_ / "pauza.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", "0.8", "-b:a", "128k", str(pauza)], check=True)
    # 1) Aceleași fraze: Selly original, apoi clona pe fiecare model
    for i, r in enumerate(sel["test"]):
        lista += [D / r["fis"], pauza]
        for n, v in voci.items():
            for m in MODELE:
                f = cmp_ / f"test{i}_{n}_{m}.mp3"
                if f.exists() or tts(v, r["text"], m, f):
                    rez[f"{n}/{m}"].append(float(np.dot(emb(enc, f), c))); lista += [f, pauza]
        lista.append(pauza)
    # 2) Frazele cu „r”, doar clona
    for j, t in enumerate(FRAZE_R):
        for n, v in voci.items():
            for m in MODELE:
                f = cmp_ / f"r{j}_{n}_{m}.mp3"
                if f.exists() or tts(v, t, m, f):
                    rez[f"{n}/{m}"].append(float(np.dot(emb(enc, f), c))); lista += [f, pauza]
    # Reper: cât de mult seamănă replicile originale între ele (plafonul realist)
    plafon = float(np.mean([np.dot(e / np.linalg.norm(e), c) for e in orig]))
    print(f"asemănare cu Selly (cosinus; originalele între ele: {plafon:.3f})")
    for k, v in rez.items():
        if v: print(f"  {k}: medie {np.mean(v):.3f}, minim {np.min(v):.3f}")
    # Un singur fișier de ascultat: original → clona nouă (v2, v3) → clona veche (v2, v3), pe rând
    (cmp_ / "lista.txt").write_text("".join(f"file '{p}'\n" for p in lista))
    out = cmp_ / "selly-comparatie.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(cmp_ / "lista.txt"),
                    "-ac", "1", "-ar", "44100", "-af", "loudnorm=I=-16", "-b:a", "160k", str(out)], check=True)
    url, key = env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")
    dest = os.environ.get("COMPARATIE_DEST", "voice/selly-comparatie.mp3")
    r = requests.post(f"{url}/storage/v1/object/media/{dest}", data=out.read_bytes(), timeout=120,
                      headers={"Authorization": f"Bearer {key}", "Content-Type": "audio/mpeg", "x-upsert": "true"})
    print("comparație:", f"{url}/storage/v1/object/public/media/{dest}" if r.status_code < 300 else f"urcare {r.status_code}")
    json.dump({"voice_id": vid, "asemanare": rez, "plafon": plafon}, (cmp_ / "scoruri.json").open("w"), indent=1)
    if "--salveaza-avatar" in sys.argv:
        r = requests.patch(f"{url}/rest/v1/avatars?name=eq.Selly", json={"voice_id": vid}, timeout=30,
                           headers={"Authorization": f"Bearer {key}", "apikey": key, "Prefer": "return=minimal"})
        print("avatars.voice_id:", r.status_code)


if __name__ == "__main__":
    main()
