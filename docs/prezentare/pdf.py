"""Pasul 2 al PDF-ului prezentării: lipește imaginile slide-urilor (făcute de pdf.mjs) într-un PDF de 1440×810 pt pe pagină
și pune la loc linkurile, ca zone apăsabile. Rulat din worker/: `python3 ../docs/prezentare/pdf.py`.
Scrie docs/prezentare/content-farm-neurotech-ai.pdf și copiile lui: Prezentare-Content-Farm.pdf (rădăcina repo-ului,
pentru GitHub) și web/public/neurotech-ai.pdf (site). Folosește ffmpeg (PNG → JPEG), img2pdf și pypdf."""
import io, json, pathlib, shutil, subprocess
import img2pdf
from pypdf import PdfReader, PdfWriter
from pypdf.annotations import Link

TMP = pathlib.Path('tmp/pdf')                           # imaginile și linkurile de la pdf.mjs
REPO = pathlib.Path('..')
OUT = REPO / 'docs/prezentare/content-farm-neurotech-ai.pdf'
COPII = [REPO / 'Prezentare-Content-Farm.pdf', REPO / 'web/public/neurotech-ai.pdf']   # aceleași octeți, în cele trei locuri
PW, PH = 1440, 810                                      # pagina în puncte, 16:9 (ca PDF-ul vechi)
JPEG_Q = '2'                                            # calitatea JPEG la ffmpeg (2 = aproape fără pierderi)
TITLU = 'Content Farm · Neurotech AI la HackStage 2026'

links = json.loads((TMP / 'linkuri.json').read_text())
pngs = sorted(TMP.glob('s[0-9][0-9].png'))
assert len(pngs) == len(links['slides']), 'numărul de imagini nu se potrivește cu slide-urile'
jpgs = []
for p in pngs:                                          # JPEG, ca PDF-ul să rămână mic
    j = p.with_suffix('.jpg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(p), '-q:v', JPEG_Q, '-pix_fmt', 'yuvj444p', str(j)], check=True)
    jpgs.append(str(j))
brut = img2pdf.convert(jpgs, layout_fun=img2pdf.get_layout_fun((PW, PH)))   # o imagine pe pagină, fără recodare

r = PdfReader(io.BytesIO(brut)); w = PdfWriter()
kx, ky = PW / links['w'], PH / links['h']               # din pixelii slide-ului în punctele paginii
for i, page in enumerate(r.pages):
    w.add_page(page)
    for a in links['slides'][i]:                        # PDF-ul are originea jos-stânga, slide-ul sus-stânga
        rect = (a['x'] * kx, PH - (a['y'] + a['h']) * ky, (a['x'] + a['w']) * kx, PH - a['y'] * ky)
        w.add_annotation(page_number=i, annotation=Link(rect=rect, url=a['url'], border=[0, 0, 0]))
w.add_metadata({'/Title': TITLU, '/Author': 'Neurotech AI'})
with open(OUT, 'wb') as f:
    w.write(f)
for c in COPII:
    shutil.copyfile(OUT, c)
print('gata', OUT, f'{OUT.stat().st_size / 1048576:.1f} MB,', len(r.pages), 'pagini')
