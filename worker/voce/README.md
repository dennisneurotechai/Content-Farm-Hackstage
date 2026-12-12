# Vocea lui Selly (clonă ElevenLabs)

Selly a dat acord complet la eveniment (`avatars.consent`: demo HackStage, conturile de test). Sursele sunt clipuri publice de pe canalul lui de YouTube (@Selly), fără clipurile doar pentru membri.

| Pas | Comandă (din `worker/`) | Ce iese |
| --- | --- | --- |
| Mediul | `python3 -m venv tmp/voce/.venv && tmp/voce/.venv/bin/pip install -U yt-dlp resemblyzer soundfile numpy requests` (torch CPU de pe download.pytorch.org/whl/cpu) | venv local, gitignored |
| Sunetul | pentru fiecare id din `surse-1.txt` și `surse-2.txt`: `yt-dlp -f "bestaudio[abr<=80]"`, apoi `ffmpeg -t 1200 -ac 1 -ar 44100 tmp/voce/raw/<id>.wav` | 39 de fișiere WAV |
| Replicile | `tmp/voce/.venv/bin/python voce/segmente.py` | transcrieri (`stt/`), replicile lui Selly după amprenta vocală (`seg/`), setul pentru clona profesională (`pvc/`, ~98 min) |
| Clona | `tmp/voce/.venv/bin/python voce/clonare.py [--salveaza-avatar]` | clona instant în ElevenLabs, comparația MP3 în `media/voice/`, `avatars.voice_id` |

Comparația MP3: pentru fiecare frază de test, Selly original, apoi clona nouă (multilingual v2, v3), apoi clona veche (v2, v3); la final, două fraze cu mult „r” (Selly are „r”-ul graseiat).
