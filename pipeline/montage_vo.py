# Montaj cu voiceover: cadre fără vorbit, tăiate pe frazele vocii, muzică cu drop pe festival, SFX din librărie.
# python3 montage_vo.py <folder cadre> <vo audio> <muzică> <folder sfx> <ieșire> [start muzică]
import subprocess, sys, os, re

D, VO, MUSIC, SFX, OUT = sys.argv[1:6]
MSTART = float(sys.argv[6]) if len(sys.argv) > 6 else 173.0  # revenirea după pauza din piesă cade pe festival
LINES = ["Viața de zi cu zi... e ca o închisoare.",
         "Și putem spune că am ales singuri să intrăm acolo.",
         "Doar că unii au un plan.", "Un plan despre cum să evadeze.",
         "Și așteaptă doar ocazia potrivită.",
         "Așa că în noaptea asta... am decis să nu mai fie doar un plan.",
         "Ci o evadare.", "Spre cel mai tare festival din estul Europei."]
# ce cadru stă sub fiecare frază (A..G, H = Selly pe plajă)
UNDER = [["B"], ["EA"], ["D"], ["D"], ["E2"], ["EF"], ["EF"], ["G", "I", "EH"]]
LOGO = os.environ.get("LOGO")  # webp/png  # PNG cu logo-ul Beach, Please! (materialele organizatorilor), pe cardul final


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def dur(f):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout)


# 1. frazele vocii: împărțire după numărul de caractere, cu granițele lipite de pauzele reale (±0,7 s)
vo_len = dur(VO)
log = run(["ffmpeg", "-i", VO, "-af", "silencedetect=noise=-30dB:d=0.12", "-f", "null", "-"]).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
gaps = [(s0, e0) for s0, e0 in zip(starts, ends) if s0 > 0.05 and e0 < vo_len - 0.05]
t_start = ends[0] if starts and starts[0] < 0.05 else 0.0
t_end = starts[-1] if starts and ends and ends[-1] >= vo_len - 0.05 else vo_len
w = [len(l) for l in LINES]
cum, acc = [], 0
for x in w[:-1]:
    acc += x; cum.append(t_start + (t_end - t_start) * acc / sum(w))
cuts = []
for c in cum:
    near = [g for g in gaps if abs((g[0] + g[1]) / 2 - c) < 0.7 and g not in cuts]
    cuts.append(min(near, key=lambda g: abs((g[0] + g[1]) / 2 - c)) if near else (c, c))
speech, t = [], t_start
for g in cuts:
    speech.append((t, g[0])); t = g[1]
speech.append((t, t_end))
if os.environ.get("TIMING"):  # timpii exacți ai replicilor, din transcrierea cu timpi pe cuvânt (voice.py)
    import json as _json
    _t = _json.load(open(os.environ["TIMING"]))
    speech = [(x["start"], x["end"]) for x in _t]
print("fraze:", [(round(a, 2), round(b, 2)) for a, b in speech])
LEAD = 0.6  # vocea intră după 0,6 s de imagine

# 2. tăieturile: fiecare frază își ține cadrul până începe următoarea
bounds = [0.0] + [LEAD + speech[i + 1][0] - 0.05 for i in range(len(speech) - 1)] + [LEAD + speech[-1][1] + 3.6]
segs = []
for i, shots in enumerate(UNDER):
    a, b = bounds[i], bounds[i + 1]
    if len(shots) == 1:
        segs.append((shots[0], a, b))
    else:  # ultima frază: drona (drop), mulțimea, apoi Selly pe plajă cu logo-ul
        L = b - a
        w = [0.30, 0.20, 0.50] if len(shots) == 3 else [0.45, 0.55]
        t0 = a
        for sh, x in zip(shots, w):
            segs.append((sh, t0, t0 + L * x)); t0 += L * x
merged = []
for s_, a, b in segs:  # același cadru pe două fraze la rând: un singur segment, fără să repornească clipul
    if merged and merged[-1][0] == s_:
        merged[-1] = (s_, merged[-1][1], b)
    else:
        merged.append((s_, a, b))
segs = merged
total = bounds[-1]
print("cadre:", [(s, round(b - a, 2)) for s, a, b in segs], "total", round(total, 2))
drop = [a for s, a, b in segs if s == "G"][0]
logo_at = [a for s, a, b in segs if s == "EH"][0]

# 3. subtitrări
def ts(x):
    return f"{int(x // 3600)}:{int(x % 3600 // 60):02d}:{x % 60:05.2f}"
ass = ["[Script Info]", "PlayResX: 1080", "PlayResY: 1920", "", "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: Sub,Inter ExtraBold,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,-1,0,1,5,0,2,110,110,520,1",
       "Style: Card,Inter ExtraBold,76,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,-1,0,1,6,0,8,90,90,320,1",
       "Style: Label,Inter Medium,30,&H99FFFFFF,&H99FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,9,40,40,250,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
for (a, b), line in zip(speech, LINES):
    nxt = [x[0] for x in speech if x[0] > a]
    end = min(LEAD + b + 0.15, LEAD + nxt[0] - 0.09) if nxt else LEAD + b + 0.15
    ass.append(f"Dialogue: 0,{ts(LEAD + a - 0.07)},{ts(end)},Sub,,0,0,0,,{line}")
if not LOGO:
    ass.append(f"Dialogue: 0,{ts(logo_at)},{ts(total)},Card,,0,0,0,,{{\\fs110}}BEACH, PLEASE!")
ass.append(f"Dialogue: 0,{ts(logo_at + 0.6)},{ts(total)},Sub,,0,0,0,,Bilete: beachplease.ro")
ass.append(f"Dialogue: 0,{ts(0)},{ts(total)},Label,,0,0,0,,Conținut generat cu AI")
open("/tmp/vo_subs.ass", "w").write("\n".join(ass))

# 4. filtre
inp, fc = [], []
for i, (s, a, b) in enumerate(segs):
    f = os.path.join(D, f"{s}.mp4")
    L = b - a
    src = dur(f)
    speed = min(1.0, (src - 0.2) / L) if src - 0.2 < L else 1.0  # dacă clipul e prea scurt, îl încetinim ușor
    inp += ["-ss", "0.15", "-i", f]
    fc.append(f"[{i}:v]setpts=PTS/{speed:.4f},trim=duration={L:.3f},setpts=PTS-STARTPTS,"
              f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,"
              f"eq=contrast=1.06:saturation=0.88[v{i}]")
n = len(segs)
fc.append("".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vc]")
vin = "vc"
k = n
if LOGO:
    inp += ["-loop", "1", "-t", f"{total - logo_at + 0.1:.3f}", "-i", LOGO]
    fc.append(f"[{k}:v]format=rgba,scale=w='820*(1+0.6*max(0\\,1-t/0.22))':h=-1:eval=frame,setpts=PTS+{logo_at:.3f}/TB[lg]")
    fc.append(f"[vc][lg]overlay=x='(W-w)/2':y='H*0.30-h/2':eval=frame:enable='gte(t,{logo_at:.3f})'[vl]")
    vin = "vl"; k += 1
fc.append(f"[{vin}]drawbox=x=0:y=0:w=iw:h=ih:color=white@0.85:t=fill:enable='between(t,{logo_at:.3f},{logo_at + 0.08:.3f})',"
          f"ass=/tmp/vo_subs.ass:fontsdir={os.environ.get('FONTDIR', '/tmp')},format=yuv420p[vout]")
inp += ["-i", VO]
fc.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,"
          f"adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad,atrim=duration={total:.3f}[vo]")
inp += ["-ss", f"{MSTART - drop:.3f}", "-t", f"{total + 0.5:.3f}", "-i", MUSIC]  # drop-ul piesei cade pe festival
fc.append(f"[{k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=-4dB,"
          f"afade=t=in:d=1.0,afade=t=out:st={total - 1.4:.3f}:d=1.4[mus]")
fc.append("[vo]asplit=2[vo1][vo2]")
fc.append("[mus][vo2]sidechaincompress=threshold=0.025:ratio=10:attack=10:release=350[duck]")
sfx, j = [], k + 2
def add(file, at, vol):
    global j
    inp.extend(["-i", os.path.join(SFX, file)])
    ms = int(max(0, at) * 1000)
    fc.append(f"[{j}:a]aresample=48000,aformat=channel_layouts=stereo,volume={vol}dB,adelay={ms}|{ms}[x{j}]")
    sfx.append(f"[x{j}]"); j += 1
cut = {s: a for s, a, b in segs}
add("Whoosh_Profondo_0.9s_taglio-veloce-grave.mp3", cut["D"] - 0.3, -7)
add("Whoosh_Cinematico_2s_transizione-ampia.mp3", cut["EF"] - 0.7, -9)
add("Riser_Corto_2s_prima-del-hook.mp3", drop - 2.0, -5)
add("Impact_Colpo_1s_cifra-o-frase-forte.wav", drop - 0.03, -2)
add("Impact_Colpo_1s_cifra-o-frase-forte.wav", logo_at - 0.03, -4)
fc.append(f"[vo1][duck]{''.join(sfx)}amix=inputs={2 + len(sfx)}:normalize=0:duration=first,"
          f"loudnorm=I=-14:TP=-2:LRA=11,volume=-1dB[aout]")
cmd = ["ffmpeg", "-y", "-v", "error"] + inp + ["-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]",
       "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k",
       "-movflags", "+faststart", "-map_metadata", "-1", OUT]
r = subprocess.run(cmd, capture_output=True, text=True)
print(r.stderr[-1500:] if r.returncode else f"ok {OUT}")
