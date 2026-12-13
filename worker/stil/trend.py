# Analiza unui trend de dans de pe TikTok (Cristian, 13 dec: „canalizează toate clipurile de 15–25 s cu Caramela să vezi cum
# au făcut alții, cum e dansul”). Pași: Apify (clockworks~tiktok-scraper) caută clipurile după căutări, se păstrează cele de
# DUR_MIN–DUR_MAX secunde cu sunetul trendului; yt-dlp le descarcă doar local, în worker/tmp/trend/<nume>/ (gitignored, nu se
# publică); Claude vede un cadru pe secundă din fiecare și descrie dansul, încadrarea, locul; la final, o sinteză: coregrafia
# comună pe secunde, încadrarea, bucata din piesă. Rezultatul: docs/research/trend-<nume>.md și trend.json în tmp. Costul în jobs.
# Rulare: tmp/voce/.venv/bin/python stil/trend.py caramela "caramela mira" "#caramela" --url https://www.tiktok.com/@mira/video/...
import argparse, json, subprocess, sys
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stil import ENV, MODEL, USD_IN, USD_OUT, cadru, durata, jos, sb, scrie   # aceleași chei, model, prețuri și ajutoare

AICI = Path(__file__).resolve().parent
ACTOR = "clockworks~tiktok-scraper"                  # actorul Apify pentru căutări TikTok (același ca radarul de trenduri)
PE_CAUTARE = 40                                      # câte rezultate cere pe căutare
DUR_MIN, DUR_MAX = 15, 25                            # durata cerută de Cristian, în secunde
MAX_CLIPURI = 12                                     # câte clipuri analizăm (cele mai văzute)
YTDLP = AICI.parent / "tmp" / "voce" / ".venv" / "bin" / "yt-dlp"
PAS_S = 1.0                                          # un cadru pe secundă pentru Claude
EFORT = "high"                                       # sinteza și descrierile de mișcare cer atenție
MAX_DESC, MAX_SINTEZA = 8000, 16000                  # tokenii de ieșire (cu gândirea inclusă; la 6000 sinteza ieșea tăiată)

DESCRIERE = """Primești câte un cadru pe secundă dintr-un clip TikTok vertical dintr-un trend de dans pe o piesă.
Descrie DOAR ce se vede. Răspunde cu un singur obiect JSON, fără text în jur:
{"oameni": număr, "incadrare": "plan întreg"|"plan american"|"plan mediu"|"prim-plan", "camera": "fixă"|"în mână"|"mișcare",
 "loc": o propoziție (interior/exterior, decor), "lumina": scurt,
 "secunde": [{"s": secunda, "miscare": ce fac brațele, mâinile, șoldurile, picioarele, capul, privirea, concret}],
 "pasul_semnatura": mișcarea care se repetă și definește trendul, descrisă ca pentru un dansator,
 "text_pe_ecran": textul vizibil (gol dacă nu e), "relatie_intre_oameni": cum stau unul față de altul dacă sunt mai mulți,
 "atitudine": 3–5 cuvinte}"""

SINTEZA = """Ești coregraf și regizor de clipuri virale. Mai jos sunt descrierile secundă cu secundă ale clipurilor dintr-un trend de dans
de pe TikTok, toate pe aceeași bucată din piesă. Scrie în română, concret, ca să poată fi reprodus exact de doi dansatori și de un regizor:
1. Bucata din piesă: cât durează, unde e accentul (pe ce secundă vine pasul principal).
2. Coregrafia comună, pe secunde (0–2, 2–4 …): ce mișcări face aproape toată lumea, în ordine.
3. Pasul-semnătură și cum se recunoaște.
4. Încadrarea și camera tipice (plan, unghi, fixă sau nu), locul tipic, lumina.
5. Variațiile care au mers (doi oameni, unul în spate, ținută, decor) și ce lipsește tuturor (o idee de diferențiere).
6. Ce ar trebui să respecte un clip care vrea să intre în trend.
Răspunde în Markdown, cu titluri scurte și liste. Fără introducere."""


def cauta(queries: list[str]) -> list[dict]:
    """Clipurile găsite de actor pe toate căutările, fără dubluri, cu durata, vizualizările, sunetul și autorul."""
    out: dict[str, dict] = {}
    for q in queries:
        body = {**({"hashtags": [q[1:]]} if q.startswith("#") else {"searchQueries": [q]}), "resultsPerPage": PE_CAUTARE,
                "shouldDownloadVideos": False, "shouldDownloadCovers": False, "shouldDownloadSubtitles": False}
        r = requests.post(f"https://api.apify.com/v2/acts/{ACTOR}/run-sync-get-dataset-items?timeout=300",
                          headers={"Authorization": f"Bearer {ENV['APIFY_TOKEN']}"}, json=body, timeout=330)
        r.raise_for_status()
        for it in r.json():
            if it.get("id") and it.get("webVideoUrl"):
                out[it["id"]] = {"id": it["id"], "url": it["webVideoUrl"], "autor": (it.get("authorMeta") or {}).get("name"),
                                 "durata": (it.get("videoMeta") or {}).get("duration"), "vizualizari": it.get("playCount") or 0,
                                 "sunet": (it.get("musicMeta") or {}).get("musicName"), "sunet_autor": (it.get("musicMeta") or {}).get("musicAuthor"),
                                 "text": it.get("text", "")}
    return list(out.values())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("nume")                          # numele trendului (directorul și fișierul de cercetare)
    ap.add_argument("cautari", nargs="+")            # căutări text sau #hashtag
    ap.add_argument("--url", action="append", default=[])   # clipuri de referință adăugate obligatoriu (ex. originalul)
    ap.add_argument("--cuvant", default=None)        # cuvântul care trebuie să apară în sunet sau text (implicit numele)
    a = ap.parse_args()
    d = AICI.parent / "tmp" / "trend" / a.nume
    d.mkdir(parents=True, exist_ok=True)
    cuv = (a.cuvant or a.nume).lower()

    # 1. Căutarea și filtrul: durata cerută și cuvântul în sunet sau în text
    toate = jos(d / "cautare.json") or cauta(a.cautari)
    scrie(d / "cautare.json", toate)
    bune = [c for c in toate if c["durata"] and DUR_MIN <= c["durata"] <= DUR_MAX
            and cuv in f"{c['sunet'] or ''} {c['text']}".lower()]
    bune.sort(key=lambda c: -c["vizualizari"])
    alese = [{"id": u.rstrip("/").split("/")[-1].split("?")[0], "url": u, "autor": u.split("@")[1].split("/")[0] if "@" in u else None,
              "durata": None, "vizualizari": None, "sunet": None, "text": "", "referinta": True} for u in a.url]
    alese += [c for c in bune if c["id"] not in {x["id"] for x in alese}][:MAX_CLIPURI]
    print(f"găsite {len(toate)}, potrivite {len(bune)}, analizate {len(alese)}")

    # 2. Descărcarea locală (yt-dlp) și descrierea fiecărui clip (Claude, un cadru pe secundă)
    import anthropic
    cli = anthropic.Anthropic(api_key=ENV["ANTHROPIC_API_KEY"])
    desc, cost = jos(d / "descrieri.json"), 0.0
    for c in alese:
        f = d / f"{c['id']}.mp4"
        if not f.exists():
            subprocess.run([str(YTDLP), "-q", "-f", "mp4/best", "-o", str(f), c["url"]], check=False)
        if not f.exists() or c["id"] in desc:
            continue
        dur = durata(f)
        content: list = []
        t = 0.0
        while t < dur:
            if (b := cadru(f, t)):
                content += [{"type": "text", "text": f"s{int(t)}"}, {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b}}]
            t += PAS_S
        content.append({"type": "text", "text": DESCRIERE})
        r = cli.messages.create(model=MODEL, max_tokens=MAX_DESC, output_config={"effort": EFORT}, messages=[{"role": "user", "content": content}])
        txt = "".join(x.text for x in r.content if x.type == "text")
        cost += (r.usage.input_tokens * USD_IN + r.usage.output_tokens * USD_OUT) / 1e6
        try:
            desc[c["id"]] = {**c, "durata_reala": round(dur, 1), "descriere": json.loads(txt[txt.find("{"): txt.rfind("}") + 1])}
        except json.JSONDecodeError:
            print(f"{c['id']}: JSON invalid"); continue
        scrie(d / "descrieri.json", desc)
        print(f"{c['id']} @{c['autor']}: descris")

    # 3. Sinteza: coregrafia comună și regulile trendului
    r = cli.messages.create(model=MODEL, max_tokens=MAX_SINTEZA, output_config={"effort": EFORT},
                            messages=[{"role": "user", "content": SINTEZA + "\n\n" + json.dumps(list(desc.values()), ensure_ascii=False)}])
    sinteza = "".join(x.text for x in r.content if x.type == "text").strip()
    if r.stop_reason == "max_tokens":
        sinteza += "\n\n_(sinteza a atins limita de tokeni și e incompletă)_"
    cost += (r.usage.input_tokens * USD_IN + r.usage.output_tokens * USD_OUT) / 1e6
    scrie(d / "trend.json", {"clipuri": list(desc.values()), "sinteza": sinteza})
    rows = "\n".join(f"| @{v['autor']} | {v['durata_reala']} s | {v.get('vizualizari') or '–'} | {v['descriere'].get('oameni')} | {v['descriere'].get('incadrare')} | {v['descriere'].get('loc')} |"
                     for v in desc.values())
    out = AICI.parent.parent / "docs" / "research" / f"trend-{a.nume}.md"
    out.write_text(f"# Trendul „{a.nume}” pe TikTok\n\nAnaliză automată cu `worker/stil/trend.py`: {len(desc)} clipuri de {DUR_MIN}–{DUR_MAX} s "
                   f"(plus referințele date), un cadru pe secundă văzut de Claude. Clipurile nu se păstrează în repo.\n\n"
                   f"| Autor | Durata | Vizualizări | Oameni | Încadrare | Locul |\n| --- | --- | --- | --- | --- | --- |\n{rows}\n\n## Sinteza\n\n{sinteza}\n")
    sb("POST", "jobs", json=[{"type": "trend.analyze", "provider": "lab", "status": "done", "model": MODEL, "cost_usd": round(cost, 4),
                              "input": {"trend": a.nume, "queries": a.cautari, "clips": len(desc)}, "output": {"doc": str(out.name)}}])
    print(f"gata: {out}, cost {cost:.3f} $")


if __name__ == "__main__":
    main()
