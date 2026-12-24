#!/bin/bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-8791}"
URL="http://127.0.0.1:${PORT}/"
API="${URL}api/notes"

if ! curl -fsS "$API" >/dev/null 2>&1; then
  nohup /usr/bin/python3 "$DIR/server.py" --host 127.0.0.1 --port "$PORT" >/tmp/fangtang-philosophy.log 2>&1 &
  for _ in $(seq 1 25); do
    if curl -fsS "$API" >/dev/null 2>&1; then
      break
    fi
    sleep 0.2
  done
fi

echo "正在打开 方糖 · 创作哲学：$URL"
open "$URL"
