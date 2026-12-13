"""Montajul video-ului demo (≈3 min, 1920×1080, 30 fps): coperta, scenele înregistrate din aplicație cu narațiunea,
clipul-vedetă cu sunetul lui, un fragment de clipping, telefonul, finalul. Fiecare bucată devine un MP4 uniform,
apoi totul se lipește și sunetul se normalizează la -14 LUFS.

Rulat din worker/ cu `python3 ../docs/video-demo/montaj.py`, după voce.mjs și inregistreaza.mjs.
Intrări în worker/tmp/video: <scenă>.webm, <scenă>.mp3, start.json, durate.json, durate-inregistrare.json (opțional), hero.mp4, clip-headline.mp4,
clip-vertical.mp4, coperta.png, final.png. Ieșire: worker/tmp/video/content-farm-demo.mp4.
"""
import json, subprocess, pathlib

D = pathlib.Path('tmp/video')                                   # temporarele video-ului (gitignored)
FONT = pathlib.Path('../docs/prezentare/fonts/Inter-SemiBold.ttf').resolve()   # același font ca prezentarea
W, H, FPS = 1920, 1080, 30
PAD = 2.5                                                        # ecran în plus după narațiune (ca la înregistrare)
LEAD = 0.6                                                       # narațiunea pornește la 0,6 s după tăietură
NAVY = '0x070B1E'
# Vocea narațiunii e clona unui artist real: se anunță pe ecran, în fiecare scenă cu narațiune (regula de etichetare AI)
VOCE_AI = r'Narațiune\: vocea lui Selly, clonată cu AI, cu acordul lui'
start = json.loads((D / 'start.json').read_text())
durate = json.loads((D / 'durate.json').read_text())
# Duratele narațiunii cu care s-au înregistrat ecranele (inregistreaza.mjs). Dacă vocea nouă e mai scurtă sau mai lungă,
# ecranul se accelerează sau se încetinește proporțional, ca toate acțiunile să rămână și să cadă pe aceleași cuvinte.
INREG = D / 'durate-inregistrare.json'
inreg = json.loads(INREG.read_text()) if INREG.exists() else durate

def run(args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], check=True)

# Codarea comună a fiecărei bucăți: H.264, AAC stereo 48 kHz, ca lipirea să meargă fără recodare.
ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS),
       '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']

def chip(text):
    """Eticheta scenei, jos în stânga: pastilă navy cu text alb (Inter semibold)."""
    t = text.replace(':', r'\:')
    return (f"drawtext=fontfile='{FONT}':text='{t}':fontsize=30:fontcolor=white:box=1:boxcolor={NAVY}@0.88:"
            f"boxborderw=20:x=56:y=h-112")

def nota_voce(y='44'):
    """Nota despre vocea clonată, sus în dreapta: text mic, alb, pe pastilă navy."""
    return (f"drawtext=fontfile='{FONT}':text='{VOCE_AI}':fontsize=22:fontcolor=white:box=1:boxcolor={NAVY}@0.82:"
            f"boxborderw=14:x=w-tw-48:y={y}")

def fade(dur):
    return f'fade=t=in:st=0:d=0.3:color={NAVY},fade=t=out:st={dur - 0.3:.2f}:d=0.3:color={NAVY}'

def ecran(id, eticheta, out, mobil=False):
    """O scenă înregistrată: tăiată de la start, scalată la 1080p, cu narațiunea scenei."""
    dur = durate[id] + PAD
    ritm = f"setpts={dur / (inreg.get(id, durate[id]) + PAD):.4f}*PTS,"   # 1 = neschimbat; sub 1 = mai repede
    if mobil:  # telefonul pe fundal navy, la înălțimea cadrului
        vf = (f"[0:v]{ritm}scale=-2:1000:flags=lanczos,setsar=1[p];color={NAVY}:s={W}x{H}:r={FPS}[bg];"
              f"[bg][p]overlay=(W-w)/2:(H-h)/2:shortest=1,tpad=stop_mode=clone:stop_duration=6,{chip(eticheta)},{nota_voce()},{fade(dur)}[v]")
    else:
        vf = f"[0:v]{ritm}scale={W}:{H}:flags=lanczos,setsar=1,fps={FPS},tpad=stop_mode=clone:stop_duration=6,{chip(eticheta)},{nota_voce('h-104')},{fade(dur)}[v]"
    af = f"[1:a]adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad,afade=t=out:st={dur - 0.3:.2f}:d=0.3[a]"
    run(['-ss', f'{start[id]:.2f}', '-i', str(D / f'{id}.webm'), '-i', str(D / f'{id}.mp3'),
         '-filter_complex', f'{vf};{af}', '-map', '[v]', '-map', '[a]', '-t', f'{dur:.2f}', *ENC, str(out)])
    return out

def card(png, out, dur, narr=None):
    """Coperta sau finalul: slide-ul din prezentare, cu narațiune opțională."""
    ins = ['-loop', '1', '-framerate', str(FPS), '-i', str(D / png)]
    if narr: ins += ['-i', str(D / narr)]
    else: ins += ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
    af = f"[1:a]adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad[a]" if narr else '[1:a]anull[a]'
    nota = f",{nota_voce('h-104')}" if narr else ''
    run([*ins, '-filter_complex', f"[0:v]scale={W}:{H},setsar=1{nota},{fade(dur)}[v];{af}",
         '-map', '[v]', '-map', '[a]', '-t', f'{dur:.2f}', *ENC, str(out)])
    return out

def vertical(src, out, titlu, dur, extra=None, vol=1.0):
    """Clipuri verticale pe fundal navy, cu sunetul primului; titlul scenei în stânga sus."""
    t = titlu.replace(':', r'\:')
    if extra:   # două clipuri alăturate: primul cu sunet, al doilea mut
        vf = (f"color={NAVY}:s={W}x{H}:r={FPS}[bg];[0:v]scale=-2:960,setsar=1[a0];[1:v]scale=-2:960,setsar=1[a1];"
              f"[bg][a0]overlay=W/2-w-24:60:shortest=1[t1];[t1][a1]overlay=W/2+24:60")
        ins = ['-i', str(D / src), '-i', str(D / extra)]
    else:
        vf = f"color={NAVY}:s={W}x{H}:r={FPS}[bg];[0:v]scale=-2:1000,setsar=1[a0];[bg][a0]overlay=(W-w)/2:40:shortest=1"
        ins = ['-i', str(D / src)]
    vf += (f",drawtext=fontfile='{FONT}':text='{t}':fontsize=34:fontcolor=white:x=64:y=72,"
           f"drawtext=fontfile='{FONT}':text='Conținut generat sau editat cu AI':fontsize=24:fontcolor=0xC9D3F5:x=64:y=122,{fade(dur)}[v]")
    run([*ins, '-filter_complex', f"{vf};[0:a]volume={vol},afade=t=out:st={dur - 0.4:.2f}:d=0.4[a]",
         '-map', '[v]', '-map', '[a]', '-t', f'{dur:.2f}', *ENC, str(out)])
    return out

parts = [
    card('coperta.png', D / 'p00.mp4', 4.0),
    ecran('s1-brief', '1 · Brief', D / 'p01.mp4'),
    ecran('s2-avatar', '2 · Avatarul, cu acord', D / 'p02.mp4'),
    ecran('s3-storyboard', '3 · Storyboard, cadre, video, montaj', D / 'p03.mp4'),
    vertical('hero.mp4', D / 'p04.mp4', 'Evadarea spre Beach, Please!, făcut de sistem', 23.06),
    ecran('s5-clip', '4 · Aprobare, editare, Premiere', D / 'p05.mp4'),
    ecran('s6-clipping', '5 · Clipping din emisiuni', D / 'p06.mp4'),
    vertical('clip-headline.mp4', D / 'p07.mp4', 'Clipping: Headline și vertical pe vorbitor', 11.5, extra='clip-vertical.mp4'),
    ecran('s7-trenduri', '6 · Radarul viral', D / 'p08.mp4'),
    ecran('s8-mobil', '7 · Pe telefon', D / 'p09.mp4', mobil=True),
    card('final.png', D / 'p10.mp4', durate['s9-final'] + 3.0, narr='s9-final.mp3'),
]
(D / 'lista.txt').write_text(''.join(f"file '{p.name}'\n" for p in parts))
run(['-f', 'concat', '-safe', '0', '-i', str(D / 'lista.txt'), '-c', 'copy', str(D / 'brut.mp4')])
# Sunetul final la -14 LUFS, vârf -1,5 dBTP, ca la clipurile noastre; video-ul se copiază.
run(['-i', str(D / 'brut.mp4'), '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
     '-movflags', '+faststart', str(D / 'content-farm-demo.mp4')])
print('gata', D / 'content-farm-demo.mp4')
