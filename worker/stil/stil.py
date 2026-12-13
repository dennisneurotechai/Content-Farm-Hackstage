# Stilul de editare învățat din reel-urile reale (docs/16, secțiunea 2; docs/19-stil-editare.md), rulat de mână de Cristian pe lab.
# Pașii: `aduce` (Apify: ultimele reel-uri publice ale conturilor din SURSE, în worker/tmp/stil/, niciodată în repo sau în bucket),
# `masoara` (ffmpeg: tăieturile; librosa: beat-ul și loviturile de sunet pe tăieturi), `claude` (Claude vede cadrele din jurul
# tăieturilor, începutul și finalul și numește trecerile, efectele, subtitrările), `profil` (adună totul pe sursă și scrie în
# Supabase: edit_patterns = catalogul de patternuri văzute, edit_profiles = profilul fiecărei surse, avatars.edit_style la Selly).
# Costul apelurilor Claude se scrie în jobs (tip style.analyze), ca orice apel de model. Cheile vin din worker/.env.
# Rulare: tmp/voce/.venv/bin/python stil/stil.py aduce|masoara|claude|profil|tot
import base64, json, os, subprocess, sys, time
from pathlib import Path

import numpy as np
import requests
from dotenv import load_dotenv

AICI = Path(__file__).resolve().parent
load_dotenv(AICI.parent / ".env")                                   # APIFY_TOKEN, ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

# Sursele: cheia internă, contul de Instagram (confirmat pe nibiru.net și beach-please.ro, 13 dec) și avatarul legat (doar Selly are)
SURSE = {
    "selly":   {"handle": "selly",           "label": "Selly",           "avatar": "389272e4-78f0-41e9-acb5-900fbb886354"},
    "nibiru":  {"handle": "nibiru.universe", "label": "Nibiru",          "avatar": None},
    "beach":   {"handle": "beachplease",     "label": "Beach, Please!",  "avatar": None},
}
REELS = 10                                                          # câte reel-uri pe sursă (eșantionul; plafon dur la actor)
APIFY_ACTOR = "apify~instagram-reel-scraper"                       # actorul Apify pentru reel-urile unui profil public
APIFY_TIMEOUT_S = 300
DIR = AICI.parent / "tmp" / "stil"                                  # reel-urile descărcate și măsurătorile brute (gitignored)
SCENA = 0.30                                                        # pragul ffmpeg scdet pentru o tăietură
BEAT_TOL_S = 0.12                                                   # o tăietură „pe beat” cade la cel mult atât de un beat
LOVITURA = 1.8                                                      # onset la tăietură peste mediana × atât = lovitură de sunet (whoosh, impact)
CADRE_TAIETURI = 6                                                  # câte tăieturi arătăm lui Claude pe reel
LATIME = 360                                                        # lățimea cadrelor trimise lui Claude, în px
MODEL = "claude-opus-5-5"
EFORT = "medium"
USD_IN, USD_OUT = 4.0, 20.0                                         # prețul Opus 5.5 pe milion de tokeni (intrare, ieșire)

# Vocabularul de patternuri: singura definiție. id → (familia, eticheta în română, iconița din web/src/components/Icon.tsx, explicația).
# Familiile sunt cele patru din mesajul echipei: ritm, treceri, sunet_text, inceput_final. Catalogul publicat conține doar ce s-a văzut.
PATTERNS = {
    "cut_on_beat":     ("ritm", "Tăieturi pe beat", "music", "Tăietura cade pe bătaia muzicii"),
    "fast_cuts":       ("ritm", "Tăieturi rapide", "scissors", "Cadre mai scurte de 1,5 s în medie"),
    "slow_cuts":       ("ritm", "Cadre lungi", "clock", "Cadre de peste 3 s, ritm calm"),
    "speed_ramp":      ("ritm", "Speed ramp", "activity", "Accelerare sau încetinire în același cadru"),
    "hard_cut":        ("treceri", "Cut sec", "scissors", "Trecere directă, fără efect"),
    "zoom_in":         ("treceri", "Zoom-in", "expand", "Apropiere bruscă pe subiect la tăietură"),
    "zoom_out":        ("treceri", "Zoom-out", "expand", "Depărtare la tăietură"),
    "whip_pan":        ("treceri", "Whip pan", "arrow", "Mișcare rapidă cu blur între cadre"),
    "flash":           ("treceri", "Flash", "sparkle", "Cadru alb sau luminos la trecere"),
    "glitch":          ("treceri", "Glitch", "warn", "Distorsiune digitală la trecere"),
    "match_cut":       ("treceri", "Match cut", "layers", "Forma sau mișcarea continuă peste tăietură"),
    "camera_shake":    ("treceri", "Shake", "activity", "Imaginea tremură pe lovituri"),
    "sfx_on_cuts":     ("sunet_text", "Efecte sonore pe tăieturi", "music", "Whoosh sau impact pe tăietură (măsurat din audio)"),
    "captions_word":   ("sunet_text", "Subtitrare cuvânt cu cuvânt", "doc", "Un cuvânt sau două pe ecran odată"),
    "captions_phrase": ("sunet_text", "Subtitrare pe fraze", "list", "Replica întreagă pe ecran"),
    "captions_highlight": ("sunet_text", "Cuvânt-cheie colorat", "edit", "Cuvântul rostit sau cel important în altă culoare"),
    "text_overlay":    ("sunet_text", "Text mare peste imagine", "edit", "Titluri, cifre, anunțuri peste cadru"),
    "emoji":           ("sunet_text", "Emoji și stickere", "sparkle", "Emoji sau stickere peste imagine"),
    "hook_text":       ("inceput_final", "Hook cu text mare", "edit", "Primele 2 s: un text mare care pune întrebarea"),
    "hook_face":       ("inceput_final", "Hook pe față", "user", "Primele 2 s: fața cuiva care vorbește direct"),
    "hook_action":     ("inceput_final", "Hook pe acțiune", "play", "Primele 2 s: mișcare, mulțime, scenă"),
    "end_logo":        ("inceput_final", "Final cu logo", "image", "Ultimul cadru: logo sau semnătură"),
    "end_cta":         ("inceput_final", "Final cu îndemn", "ticket", "Ultimul cadru: bilete, link, data"),
    "end_loop":        ("inceput_final", "Final în buclă", "retry", "Finalul se leagă de început"),
}
TRECERI = ["hard_cut", "zoom_in", "zoom_out", "whip_pan", "flash", "glitch", "match_cut", "speed_ramp", "camera_shake"]

ENV = os.environ


def jos(p: Path) -> dict:
    return json.loads(p.read_text()) if p.exists() else {}


def scrie(p: Path, d) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2))


def aduce() -> None:
    """Ultimele REELS reel-uri publice ale fiecărei surse: metadatele (meta.json) și fișierul video, în DIR/<sursă>/."""
    for key, s in SURSE.items():
        d = DIR / key
        body = {"username": [s["handle"]], "resultsLimit": REELS}
        r = requests.post(f"https://api.apify.com/v2/acts/{APIFY_ACTOR}/run-sync-get-dataset-items?timeout={APIFY_TIMEOUT_S}",
                          headers={"Authorization": f"Bearer {ENV['APIFY_TOKEN']}"}, json=body, timeout=APIFY_TIMEOUT_S + 30)
        r.raise_for_status()
        items = [i for i in r.json() if i.get("videoUrl")][:REELS]
        scrie(d / "meta.json", items)
        for it in items:
            f = d / f"{it.get('shortCode') or it.get('id')}.mp4"
            if f.exists():
                continue
            v = requests.get(it["videoUrl"], timeout=120)
            v.raise_for_status()
            f.write_bytes(v.content)
        print(f"{key}: {len(items)} reel-uri")


def taieturi(f: Path) -> list[float]:
    """Momentele tăieturilor (ffmpeg scdet peste SCENA), în secunde."""
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(f), "-filter:v", f"select='gt(scene,{SCENA})',metadata=print:file=-",
                          "-an", "-f", "null", "-"], capture_output=True, text=True).stdout
    return [float(l.split("pts_time:")[1]) for l in out.splitlines() if "pts_time:" in l]


def durata(f: Path) -> float:
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
                                capture_output=True, text=True).stdout.strip() or 0)


def masoara() -> None:
    """Pe fiecare reel: durata, tăieturile, beat-ul, ce parte din tăieturi cad pe beat și câte au o lovitură de sunet."""
    import librosa
    for key in SURSE:
        d = DIR / key
        out = {}
        for f in sorted(d.glob("*.mp4")):
            cuts, dur = taieturi(f), durata(f)
            wav = d / (f.stem + ".wav")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(f), "-ac", "1", "-ar", "22050", str(wav)], check=False)
            on_beat = sfx = None
            tempo = None
            if wav.exists() and cuts:
                y, sr = librosa.load(str(wav), sr=22050)
                t, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
                tempo = float(np.atleast_1d(t)[0])
                on_beat = round(sum(1 for c in cuts if len(beats) and np.min(np.abs(beats - c)) <= BEAT_TOL_S) / len(cuts), 2)
                env = librosa.onset.onset_strength(y=y, sr=sr)
                times = librosa.times_like(env, sr=sr)
                med = float(np.median(env)) or 1e-6
                hits = [float(env[(np.abs(times - c) <= 0.08)].max(initial=0)) for c in cuts]
                sfx = round(sum(1 for h in hits if h >= LOVITURA * med) / len(cuts), 2)
            wav.unlink(missing_ok=True)
            out[f.stem] = {"durata_s": round(dur, 2), "taieturi": [round(c, 2) for c in cuts], "tempo_bpm": tempo,
                           "cadru_mediu_s": round(dur / (len(cuts) + 1), 2), "prima_taietura_s": round(cuts[0], 2) if cuts else None,
                           "pe_beat": on_beat, "lovituri_pe_taieturi": sfx}
        scrie(d / "masuratori.json", out)
        print(f"{key}: {len(out)} reel-uri măsurate")


def cadru(f: Path, t: float) -> str:
    """Un cadru JPEG la secunda t, LATIME px lățime, în base64."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(t, 0):.2f}", "-i", str(f), "-frames:v", "1", "-vf", f"scale={LATIME}:-2",
                        "-f", "image2", "-c:v", "mjpeg", "-q:v", "5", "-"], capture_output=True)
    return base64.b64encode(r.stdout).decode() if r.stdout else ""


INSTRUCTIUNI = """Ești editor video senior. Primești cadre dintr-un reel vertical de Instagram: începutul (primele 2 s), perechi înainte/după fiecare tăietură și finalul.
Descrie DOAR ce se vede. Răspunde cu un singur obiect JSON, fără text în jur, cu cheile:
- "treceri": pentru fiecare pereche de tăietură, în ordine, unul dintre: %s
- "subtitrari": {"prezente": bool, "mod": "cuvant"|"fraza"|"fara", "pozitie": "sus"|"mijloc"|"jos"|"fara", "majuscule": bool, "cuvant_colorat": bool, "culoare": text scurt, "cutie": bool, "contur": bool}
- "text_peste_imagine": bool (titluri, cifre, anunțuri în afara subtitrărilor)
- "emoji": bool
- "hook": unul dintre "text", "fata", "actiune", plus "hook_descriere": o propoziție
- "final": listă din "logo", "cta", "bucla", "nimic", plus "final_descriere": o propoziție
- "culoare": {"contrast": "mic"|"normal"|"mare", "saturatie": "mica"|"normala"|"mare", "temperatura": "rece"|"neutra"|"calda", "grain": bool}
- "observatii": cel mult două propoziții despre ce face editarea specială"""  % ", ".join(TRECERI)


def claude() -> None:
    """Claude vede cadrele fiecărui reel și numește trecerile, subtitrările, hook-ul, finalul și culoarea; costul se scrie în jobs."""
    import anthropic
    cli = anthropic.Anthropic(api_key=ENV["ANTHROPIC_API_KEY"])
    for key in SURSE:
        d = DIR / key
        mas, out = jos(d / "masuratori.json"), jos(d / "claude.json")
        cost = 0.0
        for stem, m in mas.items():
            if stem in out:
                continue
            f = d / f"{stem}.mp4"
            cuts = m["taieturi"]
            step = max(1, len(cuts) // CADRE_TAIETURI)
            ales = cuts[::step][:CADRE_TAIETURI]
            content: list = [{"type": "text", "text": f"Reel de {m['durata_s']} s, {len(cuts)} tăieturi detectate. Începutul:"}]
            for t in (0.0, 0.7, 1.5):
                if (b := cadru(f, t)):
                    content.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b}})
            for i, c in enumerate(ales, 1):
                content.append({"type": "text", "text": f"Tăietura {i} la {c} s: înainte, apoi după"})
                for t in (c - 0.15, c + 0.12):
                    if (b := cadru(f, t)):
                        content.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b}})
            content.append({"type": "text", "text": "Finalul:"})
            for t in (m["durata_s"] - 1.2, m["durata_s"] - 0.2):
                if (b := cadru(f, t)):
                    content.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b}})
            content.append({"type": "text", "text": INSTRUCTIUNI})
            r = cli.messages.create(model=MODEL, max_tokens=3000, output_config={"effort": EFORT}, messages=[{"role": "user", "content": content}])
            if r.stop_reason == "refusal":
                print(f"{key}/{stem}: refuzat"); continue
            txt = "".join(b.text for b in r.content if b.type == "text").strip()
            txt = txt[txt.find("{"): txt.rfind("}") + 1]
            try:
                out[stem] = json.loads(txt)
            except json.JSONDecodeError:
                print(f"{key}/{stem}: JSON invalid"); continue
            cost += (r.usage.input_tokens * USD_IN + r.usage.output_tokens * USD_OUT) / 1e6
            scrie(d / "claude.json", out)
        if cost:
            jurnal_cost(key, cost, len(mas))
        print(f"{key}: {len(out)} reel-uri citite de Claude, {cost:.3f} $")


def sb(method: str, path: str, **kw):
    """Cerere REST la Supabase cu cheia de serviciu (doar pe lab)."""
    h = {"apikey": ENV["SUPABASE_SERVICE_ROLE_KEY"], "Authorization": f"Bearer {ENV['SUPABASE_SERVICE_ROLE_KEY']}",
         "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"}
    r = requests.request(method, f"{ENV['SUPABASE_URL']}/rest/v1/{path}", headers=h, timeout=60, **kw)
    if r.status_code >= 300:
        raise RuntimeError(f"Supabase {path}: {r.status_code} {r.text[:200]}")
    return r


def jurnal_cost(key: str, cost: float, n: int) -> None:
    """Un rând în jobs pentru costul analizei (tip style.analyze, deja terminat; workerul nu-l ia, nu e tipul lui)."""
    sb("POST", "jobs", json=[{"type": "style.analyze", "provider": "lab", "status": "done", "model": MODEL, "cost_usd": round(cost, 4),
                              "input": {"source": key, "reels": n}, "output": {"note": "analiza stilului de editare, worker/stil/stil.py"}}])


def profil() -> None:
    """Adună măsurătorile și citirile pe sursă: profilul (forma din docs/16) și frecvența fiecărui pattern; le scrie în Supabase."""
    catalog: dict[str, dict] = {}
    for key, s in SURSE.items():
        d = DIR / key
        mas, cl = jos(d / "masuratori.json"), jos(d / "claude.json")
        stems = [k for k in mas if k in cl]
        if not stems:
            continue
        n = len(stems)
        tr: dict[str, int] = {}
        for k in stems:
            for t in cl[k].get("treceri", []):
                if t in TRECERI:
                    tr[t] = tr.get(t, 0) + 1
        tot_tr = sum(tr.values()) or 1
        # mediana, nu media: un singur reel lung fără tăieturi (un vlog de 5 minute) nu trebuie să tragă ritmul sursei
        avg = lambda xs: round(float(np.median([x for x in xs if x is not None])), 2) if any(x is not None for x in xs) else None
        cadru_mediu = avg([mas[k]["cadru_mediu_s"] for k in stems])
        frac = lambda f: round(sum(1 for k in stems if f(k)) / n, 2)
        sub = lambda k: cl[k].get("subtitrari", {})
        # frecvența pe reel a fiecărui pattern (0..1): cât de des apare la sursa asta
        seen = {
            "cut_on_beat": frac(lambda k: (mas[k]["pe_beat"] or 0) >= 0.5),
            "fast_cuts": frac(lambda k: mas[k]["cadru_mediu_s"] < 1.5),
            "slow_cuts": frac(lambda k: mas[k]["cadru_mediu_s"] > 3),
            "sfx_on_cuts": frac(lambda k: (mas[k]["lovituri_pe_taieturi"] or 0) >= 0.5),
            "captions_word": frac(lambda k: sub(k).get("mod") == "cuvant"),
            "captions_phrase": frac(lambda k: sub(k).get("mod") == "fraza"),
            "captions_highlight": frac(lambda k: bool(sub(k).get("cuvant_colorat"))),
            "text_overlay": frac(lambda k: bool(cl[k].get("text_peste_imagine"))),
            "emoji": frac(lambda k: bool(cl[k].get("emoji"))),
            "hook_text": frac(lambda k: cl[k].get("hook") == "text"),
            "hook_face": frac(lambda k: cl[k].get("hook") == "fata"),
            "hook_action": frac(lambda k: cl[k].get("hook") == "actiune"),
            "end_logo": frac(lambda k: "logo" in cl[k].get("final", [])),
            "end_cta": frac(lambda k: "cta" in cl[k].get("final", [])),
            "end_loop": frac(lambda k: "bucla" in cl[k].get("final", [])),
        }
        for t in TRECERI:
            seen[t] = frac(lambda k, t=t: t in cl[k].get("treceri", []))
        culori = [cl[k].get("culoare", {}) for k in stems]
        mod = lambda xs: max(set(xs), key=xs.count) if xs else None
        prof = {
            "source_reels": n, "handle": s["handle"],
            "cut_avg_s": cadru_mediu, "cuts_on_beat": avg([mas[k]["pe_beat"] for k in stems]),
            "first_cut_s": avg([mas[k]["prima_taietura_s"] for k in stems]), "tempo_bpm": avg([mas[k]["tempo_bpm"] for k in stems]),
            "transitions": {t: round(c / tot_tr, 2) for t, c in sorted(tr.items(), key=lambda x: -x[1])},
            "sfx_on_cuts": avg([mas[k]["lovituri_pe_taieturi"] for k in stems]),
            "captions": {"mode": mod([sub(k).get("mod") for k in stems]), "position": mod([sub(k).get("pozitie") for k in stems]),
                         "upper": frac(lambda k: bool(sub(k).get("majuscule"))) >= 0.5, "highlight": seen["captions_highlight"] >= 0.5,
                         "color": mod([sub(k).get("culoare") for k in stems if sub(k).get("culoare")])},
            "color": {"contrast": mod([c.get("contrast") for c in culori]), "saturation": mod([c.get("saturatie") for c in culori]),
                      "temperature": mod([c.get("temperatura") for c in culori]), "grain": sum(1 for c in culori if c.get("grain")) / n >= 0.5},
            "hook": mod([cl[k].get("hook_descriere") for k in stems]),
            "ending": mod([cl[k].get("final_descriere") for k in stems]),
            "patterns": {p: v for p, v in sorted(seen.items(), key=lambda x: -x[1]) if v > 0},
            "notes": [cl[k].get("observatii") for k in stems if cl[k].get("observatii")][:5],
            "learned_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        scrie(AICI / "profiluri" / f"{key}.json", prof)
        sb("POST", "edit_profiles?on_conflict=source", json=[{"source": key, "label": s["label"], "handle": s["handle"], "reels": n, "profile": prof}])
        if s["avatar"]:
            sb("PATCH", f"avatars?id=eq.{s['avatar']}", json={"edit_style": prof})
        for p, v in seen.items():
            if v > 0:
                catalog.setdefault(p, {})[key] = v
        print(f"{key}: profil din {n} reel-uri, {len(prof['patterns'])} patternuri văzute")
    rows = [{"id": p, "family": PATTERNS[p][0], "label": PATTERNS[p][1], "icon": PATTERNS[p][2], "description": PATTERNS[p][3],
             "sources": src, "sort": list(PATTERNS).index(p)} for p, src in catalog.items()]
    sb("POST", "edit_patterns?on_conflict=id", json=rows)
    print(f"catalog: {len(rows)} patternuri văzute din {len(PATTERNS)} posibile")


if __name__ == "__main__":
    pas = sys.argv[1] if len(sys.argv) > 1 else "tot"
    for f in ([aduce, masoara, claude, profil] if pas == "tot" else [globals()[pas]]):
        f()
