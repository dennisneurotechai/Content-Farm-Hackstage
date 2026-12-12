"""Analizele montajului care au nevoie de modele (M2e, M2f), rulate pe lab din montage/src/analysis.ts.

  analyze.py transcribe <fișier> <start_s> <durată_s> [limba]  → JSON: textul rostit, segmentele și cuvintele, cu timpi în fișier
  analyze.py faces <fișier> <start_s> <durată_s>              → JSON: fețele găsite (x, y, w, h în fracțiuni din cadru)

Rezultatul merge pe stdout ca un singur JSON; erorile pe stderr, cu cod de ieșire diferit de 0.
Modelele stau în montage/.cache/ (Whisper se descarcă la prima rulare; YuNet îl pune py/setup.sh).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '..', '.cache')
WHISPER_MODEL = 'large-v3-turbo'   # cel mai bun raport viteză / calitate pe RTX 3060
FACE_MODEL = os.path.join(CACHE, 'models', 'face_detection_yunet_2023mar.onnx')
FACE_SAMPLES = 8                   # cadre citite pe bucată, la intervale egale
FACE_SCORE = 0.7                   # încrederea minimă a detectorului


def _cuda_libs():
    """Bibliotecile CUDA din pachetele nvidia-* ale mediului, puse în calea de încărcare (ctranslate2 le caută acolo)."""
    import importlib.util
    paths = []
    for pkg in ('nvidia.cublas', 'nvidia.cudnn'):
        spec = importlib.util.find_spec(pkg)
        if spec and spec.submodule_search_locations:
            paths.append(os.path.join(list(spec.submodule_search_locations)[0], 'lib'))
    return paths


def transcribe(path, start, dur, lang='ro'):
    """Whisper pe bucata [start, start+dur): segmente și cuvinte cu timpi în fișier (nu în bucată)."""
    import numpy as np
    import av
    from faster_whisper import WhisperModel
    # sunetul bucății, mono 16 kHz (ce așteaptă Whisper)
    container = av.open(path)
    resampler = av.AudioResampler(format='flt', layout='mono', rate=16000)
    chunks = []
    if container.streams.audio:
        for frame in container.decode(audio=0):
            for f in resampler.resample(frame):
                chunks.append(f.to_ndarray().reshape(-1))
    container.close()
    audio = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)
    audio = audio[int(start * 16000):int((start + dur) * 16000)].astype(np.float32)
    if audio.size < 1600:
        return {'text': '', 'segments': [], 'words': []}
    try:
        model = WhisperModel(WHISPER_MODEL, device='cuda', compute_type='float16', download_root=os.path.join(CACHE, 'whisper'))
        device = 'cuda'
    except Exception:
        model = WhisperModel(WHISPER_MODEL, device='cpu', compute_type='int8', download_root=os.path.join(CACHE, 'whisper'))
        device = 'cpu'
    print(f'whisper pe {device}', file=sys.stderr)   # pe CPU un episod durează de zeci de ori mai mult: se vede în log
    segments, _ = model.transcribe(audio, language=lang, word_timestamps=True, vad_filter=True, beam_size=5,
                                   condition_on_previous_text=False)
    out_seg, out_words = [], []
    for s in segments:
        words = [{'w': w.word.strip(), 's': round(start + w.start, 3), 'e': round(start + w.end, 3)} for w in (s.words or [])]
        out_words += words
        out_seg.append({'text': s.text.strip(), 's': round(start + s.start, 3), 'e': round(start + s.end, 3), 'words': words})
    return {'text': ' '.join(x['text'] for x in out_seg).strip(), 'segments': out_seg, 'words': out_words, 'device': device}


def faces(path, start, dur):
    """Fețele din FACE_SAMPLES cadre ale bucății, ca fracțiuni din imagine (x, y, w, h), cu scorul."""
    import cv2
    cap = cv2.VideoCapture(path)
    found = []
    detector = None
    for k in range(FACE_SAMPLES):
        t = start + dur * (k + 0.5) / FACE_SAMPLES
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, img = cap.read()
        if not ok:
            continue
        h, w = img.shape[:2]
        if detector is None:
            detector = cv2.FaceDetectorYN.create(FACE_MODEL, '', (w, h), FACE_SCORE)
        detector.setInputSize((w, h))
        _, dets = detector.detect(img)
        for d in (dets if dets is not None else []):
            found.append({'t': round(t, 3), 'x': round(float(d[0]) / w, 4), 'y': round(float(d[1]) / h, 4),
                          'w': round(float(d[2]) / w, 4), 'h': round(float(d[3]) / h, 4), 'score': round(float(d[14]), 3)})
    cap.release()
    return {'faces': found, 'samples': FACE_SAMPLES}


def main():
    cmd, path, start, dur = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
    if cmd == 'transcribe':
        res = transcribe(path, start, dur, sys.argv[5] if len(sys.argv) > 5 else 'ro')
    elif cmd == 'faces':
        res = faces(path, start, dur)
    else:
        raise SystemExit(f'comandă necunoscută: {cmd}')
    print(json.dumps(res, ensure_ascii=False))


if __name__ == '__main__':
    # ctranslate2 găsește CUDA doar dacă bibliotecile sunt în LD_LIBRARY_PATH la pornire: ne repornim o dată cu ele
    libs = _cuda_libs()
    if libs and os.environ.get('_CF_CUDA') != '1':
        os.environ['LD_LIBRARY_PATH'] = os.pathsep.join(libs + [os.environ.get('LD_LIBRARY_PATH', '')])
        os.environ['_CF_CUDA'] = '1'
        os.execv(sys.executable, [sys.executable] + sys.argv)
    main()
