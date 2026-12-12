"""Analizele montajului care au nevoie de modele (M2e, M2f), rulate pe lab din montage/src/analysis.ts.

  analyze.py transcribe <fișier> <start_s> <durată_s> [limba]  → JSON: textul rostit, segmentele și cuvintele, cu timpi în fișier
  analyze.py faces <fișier> <start_s> <durată_s>              → JSON: fețele găsite (x, y, w, h în fracțiuni din cadru)
  analyze.py mouth <fișier> <start_s> <durată_s>              → JSON: fețele principale cu mișcarea gurii (cine vorbește, CC3)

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
MOUTH_WINDOWS = 4                  # ferestre pe bucată în care măsurăm gura
MOUTH_FRAMES = 6                   # cadre consecutive pe fereastră (la fps-ul sursei)
MOUTH_MATCH = 0.08                 # două detecții sunt aceeași față dacă centrele diferă cu mai puțin de atât (fracțiune din lățime)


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


def mouth(path, start, dur):
    """Vorbitorul activ după mișcarea gurii: în MOUTH_WINDOWS ferestre de MOUTH_FRAMES cadre consecutive, pentru fiecare față
    detectată în primul cadru, diferența medie dintre cadre în zona gurii (de la nas până sub colțurile gurii), raportată la
    mișcarea întregului cadru (ca o mișcare de cameră să nu pară vorbire). Fețele se potrivesc între ferestre după centru."""
    import cv2
    import numpy as np
    cap = cv2.VideoCapture(path)
    detector = None
    tracks = []                                                    # {x, y, w, h, motion: [..]} în fracțiuni din cadru
    for k in range(MOUTH_WINDOWS):
        cap.set(cv2.CAP_PROP_POS_MSEC, (start + dur * (k + 0.5) / MOUTH_WINDOWS) * 1000)
        frames = []
        for _ in range(MOUTH_FRAMES):
            ok, img = cap.read()
            if not ok:
                break
            frames.append(img)
        if len(frames) < 2:
            continue
        h, w = frames[0].shape[:2]
        if detector is None:
            detector = cv2.FaceDetectorYN.create(FACE_MODEL, '', (w, h), FACE_SCORE)
        detector.setInputSize((w, h))
        _, dets = detector.detect(frames[0])
        grays = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32) for f in frames]
        whole = np.mean([np.mean(np.abs(grays[i + 1] - grays[i])) for i in range(len(grays) - 1)]) + 1.0
        for d in (dets if dets is not None else []):
            fx, fy, fw, fh = (float(v) for v in d[:4])
            nose_y, mr_x, mr_y, ml_x, ml_y = float(d[9]), float(d[10]), float(d[11]), float(d[12]), float(d[13])
            x0, x1 = int(max(0, min(mr_x, ml_x) - 0.15 * fw)), int(min(w, max(mr_x, ml_x) + 0.15 * fw))
            y0, y1 = int(max(0, nose_y)), int(min(h, max(mr_y, ml_y) + 0.25 * fh))
            if x1 - x0 < 4 or y1 - y0 < 4:
                continue
            m = np.mean([np.mean(np.abs(grays[i + 1][y0:y1, x0:x1] - grays[i][y0:y1, x0:x1])) for i in range(len(grays) - 1)]) / whole
            cx = (fx + fw / 2) / w
            t = next((t for t in tracks if abs(t['x'] + t['w'] / 2 - cx) < MOUTH_MATCH), None)
            if t is None:
                t = {'x': fx / w, 'y': fy / h, 'w': fw / w, 'h': fh / h, 'motion': []}
                tracks.append(t)
            t['motion'].append(float(m))
    cap.release()
    return {'faces': [{'x': round(t['x'], 4), 'y': round(t['y'], 4), 'w': round(t['w'], 4), 'h': round(t['h'], 4),
                       'motion': round(float(sum(t['motion']) / len(t['motion'])), 4), 'seen': len(t['motion'])} for t in tracks]}


def main():
    cmd, path, start, dur = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
    if cmd == 'transcribe':
        res = transcribe(path, start, dur, sys.argv[5] if len(sys.argv) > 5 else 'ro')
    elif cmd == 'faces':
        res = faces(path, start, dur)
    elif cmd == 'mouth':
        res = mouth(path, start, dur)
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
