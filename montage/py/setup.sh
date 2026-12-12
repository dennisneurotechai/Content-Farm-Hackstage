#!/usr/bin/env bash
# Pregătește analizele Python ale montajului pe lab: mediul montage/.venv din py/requirements.txt
# și modelul de detecție a feței (YuNet) în montage/.cache/models/. Modelul Whisper se descarcă singur la prima rulare,
# tot în montage/.cache/. Rulat o dată de om: bash montage/py/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r py/requirements.txt
mkdir -p .cache/models
[ -f .cache/models/face_detection_yunet_2023mar.onnx ] || curl -sL -o .cache/models/face_detection_yunet_2023mar.onnx \
  https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
echo "analizele Python sunt gata"
