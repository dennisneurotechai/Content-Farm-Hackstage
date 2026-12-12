#!/usr/bin/env bash
# Instalează (sau reinstalează) workerul ca serviciu systemd pe lab.
# Rulat din orice loc: ia calea workerului din locul scriptului. Cere sudo.
# Serviciul pornește singur abia când există worker/.env (ConditionPathExists).
set -euo pipefail
NAME=content-farm-worker
SUDO="${SUDO:-sudo}"                                            # neinteractiv: SUDO="sudo -A" cu SUDO_ASKPASS
DIR="$(cd "$(dirname "$0")/.." && pwd)"                       # folderul worker/
NODE="$(command -v node)"
cd "$DIR" && npm ci --no-fund --no-audit                        # dependențele exacte din package-lock.json
sed -e "s|__DIR__|$DIR|g" -e "s|__USER__|$(id -un)|g" -e "s|__NODE__|$NODE|g" \
  deploy/$NAME.service.tpl | $SUDO tee /etc/systemd/system/$NAME.service >/dev/null
$SUDO systemctl daemon-reload
$SUDO systemctl enable $NAME
$SUDO systemctl restart $NAME || true                            # fără .env, condiția îl ține oprit
systemctl --no-pager status $NAME | head -5 || true
