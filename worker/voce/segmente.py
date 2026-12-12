"""
Extrage din clipurile publice ale lui Selly (canalul lui de YouTube, acord la eveniment, decizia din 12 dec 17:05)
doar replicile spuse de el, pentru clona de voce din ElevenLabs.
Cine îl rulează: Cristian / Claude, cu venv-ul din worker/tmp/voce (yt-dlp, resemblyzer, torch CPU; gitignored).
Ce atinge: citește raw/*.wav; scrie stt/*.json (transcrieri, cache), seg/*.mp3 (replicile alese) și selectie.json.
Cheia ElevenLabs vine din worker/.env (ELEVENLABS_API_KEY), nu se afișează.
"""
import json, os, re, subprocess, sys
from pathlib import Path
import numpy as np, requests, soundfile as sf

D = Path(__file__).resolve().parents[1] / "tmp" / "voce"   # datele (audio, transcrieri, replici) stau în worker/tmp/voce, gitignored
API = "https://api.elevenlabs.io/v1"
# Conferințele de presă și anunțul Nibiru: Selly vorbește aproape singur, deci vorbitorul dominant e referința
REFERINTA = ["qfXjeF-6MwQ", "kNzsOGc1Xq8", "wB3P3bgbQk4"]
PRAG = float(os.environ.get("PRAG", "0.80"))        # asemănarea minimă cu vocea de referință (cosinus)
MIN_S, MAX_S = 5.0, 25.0                            # lungimea unei replici folosite la clonare
TINTA_S = 330.0                                     # ~5 minute în total (ElevenLabs: 1–5 min ajung la clona instant)
MAX_FIS = 24                                        # ElevenLabs primește cel mult 25 de fișiere la o clonă
TEST_N = 5                                          # replici ținute deoparte, pentru comparația cu clona


def cheie() -> str:
    """Cheia ElevenLabs din worker/.env (fără s-o afișeze)."""
    for l in (Path(__file__).resolve().parents[1] / ".env").read_text().splitlines():
        if l.startswith("ELEVENLABS_API_KEY="):
            return l.split("=", 1)[1].strip().strip('"')
    sys.exit("lipsește ELEVENLABS_API_KEY în worker/.env")


def transcriere(wav: Path) -> dict:
    """Transcriere scribe cu despărțire pe vorbitori și timpi pe cuvânt; păstrată în stt/ ca să nu plătim de două ori."""
    out = D / "stt" / f"{wav.stem}.json"
    if out.exists():
        return json.loads(out.read_text())
    mp3 = D / "stt" / f"{wav.stem}.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-ac", "1", "-b:a", "64k", str(mp3)], check=True)
    r = requests.post(f"{API}/speech-to-text", headers={"xi-api-key": cheie()}, timeout=600,
                      data={"model_id": "scribe_v1", "language_code": "ro", "diarize": "true", "tag_audio_events": "true"},
                      files={"file": (mp3.name, mp3.open("rb"), "audio/mpeg")})
    mp3.unlink()
    if r.status_code >= 300:
        print("  STT", wav.stem, r.status_code, r.text[:200]); return {}
    out.write_text(r.text)
    return r.json()


def replici(stt: dict) -> list:
    """Replici continue ale aceluiași vorbitor, tăiate la pauze de peste 0,7 s; fără evenimente audio (râsete, muzică)."""
    rep, cur = [], None
    for w in stt.get("words", []):
        if w.get("type") == "audio_event":
            cur = None; continue
        if w.get("type") != "word":
            continue
        sp = w.get("speaker_id")
        if cur and cur["sp"] == sp and w["start"] - cur["end"] < 0.7 and w["end"] - cur["start"] <= MAX_S:
            cur["end"] = w["end"]; cur["text"] += " " + w["text"]
        else:
            cur = {"sp": sp, "start": w["start"], "end": w["end"], "text": w["text"]}; rep.append(cur)
    return [r for r in rep if r["end"] - r["start"] >= MIN_S]


def main():
    from resemblyzer import VoiceEncoder, preprocess_wav
    (D / "stt").mkdir(exist_ok=True); (D / "seg").mkdir(exist_ok=True)
    enc = VoiceEncoder("cpu")
    toate = []
    for wav in sorted((D / "raw").glob("*.wav")):
        stt = transcriere(wav)
        audio, sr = sf.read(wav)
        for r in replici(stt):
            bucata = audio[int(r["start"] * sr):int(r["end"] * sr)]
            r.update(src=wav.stem, emb=enc.embed_utterance(preprocess_wav(bucata, source_sr=sr)))
            toate.append(r)
        print(f"{wav.stem}: {len(replici(stt))} replici")
    # Referința: vorbitorul cu cel mai mult timp în fiecare conferință de presă
    ref = []
    for s in REFERINTA:
        rs = [r for r in toate if r["src"] == s]
        if not rs: continue
        dur = {}
        for r in rs: dur[r["sp"]] = dur.get(r["sp"], 0) + r["end"] - r["start"]
        dom = max(dur, key=dur.get)
        ref += [r["emb"] for r in rs if r["sp"] == dom]
    c = np.mean(ref, axis=0); c /= np.linalg.norm(c)
    for r in toate:
        r["sim"] = float(np.dot(r["emb"], c))
    # Doar replici în română (scoate turiștii / invitații care vorbesc engleză)
    en = re.compile(r"\b(the|and|is|you|i|it's|so|this|that|not|would|like|there)\b")
    ro = lambda r: len(en.findall(r["text"].lower())) <= 1
    bune = sorted([r for r in toate if r["sim"] >= PRAG and ro(r)], key=lambda r: -r["sim"])
    print(f"replici: {len(toate)}, ale lui Selly (≥{PRAG}): {len(bune)}, din {len({r['src'] for r in bune})} clipuri")
    # Deoparte pentru test: câte o replică din clipuri diferite, cu mult „r” (cuvinte rostite, pentru comparație)
    test, folosite = [], set()
    for r in sorted(bune, key=lambda r: -len(re.findall("r", r["text"].lower()))):
        if r["src"] not in folosite and len(test) < TEST_N:
            test.append(r); folosite.add(r["src"])
    # Antrenare: Selly natural (vloguri, emisiuni) înaintea tonului citit din conferințe (cel mult 5 de acolo),
    # cel mult 2 replici pe clip, peste pragul sigur (+0,05), apoi restul; până la ~5 minute / 24 de fișiere
    antr, pe_clip, total = [], {}, 0.0
    conf = lambda r: r["src"] in REFERINTA or r["src"] == "61MxSEjnDnQ"
    sigur = [r for r in bune if r["sim"] >= PRAG + 0.05]
    ordine = [r for r in sigur if not conf(r)] + [r for r in sigur if conf(r)][:5] + [r for r in bune if r not in sigur and not conf(r)]
    for r in ordine:
        # fără texte repetate (reclamele citite la fel în fiecare episod): o singură dată fiecare început de frază
        cap = re.sub(r"\W+", " ", r["text"].lower())[:30]
        if any(re.sub(r"\W+", " ", a["text"].lower())[:30] == cap for a in antr) or "partenerilor" in r["text"].lower(): continue
        if r in test or r in antr or pe_clip.get(r["src"], 0) >= 2 or len(antr) >= MAX_FIS or total >= TINTA_S: continue
        antr.append(r); pe_clip[r["src"]] = pe_clip.get(r["src"], 0) + 1; total += r["end"] - r["start"]
    for tip, lista in (("antr", antr), ("test", test)):
        for i, r in enumerate(lista):
            r["fis"] = f"seg/{tip}_{i:02d}_{r['src']}.mp3"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{r['start']:.2f}", "-to", f"{r['end']:.2f}",
                            "-i", str(D / "raw" / f"{r['src']}.wav"), "-ac", "1", "-ar", "44100",
                            "-af", "loudnorm=I=-18", "-b:a", "192k", str(D / r["fis"])], check=True)
    # Setul pentru clona profesională (PVC): toate replicile sigure (prag +0,03), fără cele de test,
    # lipite în fișiere de ~10 minute (ElevenLabs cere 30 min–3 h de vorbire curată, fișiere de cel mult ~1 h)
    (D / "pvc").mkdir(exist_ok=True)
    pvc = sorted([r for r in bune if r not in test and r["sim"] >= PRAG + 0.03], key=lambda r: (r["src"], r["start"]))
    grup, dur, k, total_pvc = [], 0.0, 0, 0.0
    def scrie(grup, k):
        lista = D / "pvc" / f"lista{k}.txt"
        filtre = []
        for j, r in enumerate(grup):
            f = D / "pvc" / f"_{k}_{j}.wav"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{r['start']:.2f}", "-to", f"{r['end']:.2f}",
                            "-i", str(D / "raw" / f"{r['src']}.wav"), "-ac", "1", "-ar", "44100", str(f)], check=True)
            filtre.append(f"file '{f}'\n")
        lista.write_text("".join(filtre))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lista),
                        "-af", "loudnorm=I=-18", "-b:a", "192k", str(D / "pvc" / f"selly_{k:02d}.mp3")], check=True)
        for f in (D / "pvc").glob(f"_{k}_*.wav"): f.unlink()
        lista.unlink()
    for r in pvc:
        grup.append(r); dur += r["end"] - r["start"]; total_pvc += r["end"] - r["start"]
        if dur >= 600:
            scrie(grup, k); grup, dur, k = [], 0.0, k + 1
    if grup: scrie(grup, k)
    print(f"set PVC: {len(pvc)} replici, {total_pvc / 60:.1f} min, în pvc/")
    curat = lambda l: [{k: v for k, v in r.items() if k != "emb"} for r in l]
    (D / "selectie.json").write_text(json.dumps({"antrenare": curat(antr), "test": curat(test), "secunde": total,
                                                "clipuri": sorted(pe_clip)}, ensure_ascii=False, indent=1))
    print(f"antrenare: {len(antr)} replici, {total:.0f} s, din {len(pe_clip)} clipuri; test: {len(test)}")


if __name__ == "__main__":
    main()
