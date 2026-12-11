#!/bin/sh
# tools/capture.sh -- render the screenshots from the game itself.
#
# It serves game/ with the kit's own static server and drives headless Chrome over the
# deterministic shot URLs of src/shots.js (?shot=...&seed=...), writing a PNG for each. Nothing is
# edited afterwards except the JPEG encoding in tools/compress.py, which only re-encodes the pixels
# Chrome rendered: no crop, no scale, no composite.
#
# The server is started and stopped around each shot. Headless Chrome drops its connections when
# its virtual-time budget runs out, and a server that takes an aborted response badly would
# otherwise leave every later shot a black frame.
#
#   sh tools/capture.sh [output-dir]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-/tmp/mf-shots}
PORT=${PORT:-8771}
mkdir -p "$OUT"

# Nothing else may be on the port: another service answering there renders a black frame that looks
# exactly like a broken game.
if command -v ss >/dev/null 2>&1 && ss -ltn 2>/dev/null | grep -q ":$PORT "; then
  echo "port $PORT is already taken — run with PORT=<free port> sh tools/capture.sh"
  exit 1
fi

shoot() {
  name=$1
  query=$2
  echo "capturing $name  <-  $query"
  for attempt in 1 2 3; do
    node serve.ts --port "$PORT" >/dev/null 2>&1 &
    server=$!
    sleep 1
    /usr/bin/google-chrome \
      --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
      --force-device-scale-factor=1 --virtual-time-budget=20000 \
      --window-size=1280,720 \
      --screenshot="$OUT/$name.png" \
      "http://127.0.0.1:$PORT/$query" >/dev/null 2>&1 || true
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
    bytes=$(wc -c < "$OUT/$name.png" 2>/dev/null || echo 0)
    if [ "$bytes" -gt 20000 ]; then
      echo "  $bytes bytes"
      return 0
    fi
    echo "  attempt $attempt gave $bytes bytes; retrying"
    sleep 2
  done
  echo "  FAILED: $name"
  return 1
}

shoot 1-pass-encounter "?shot=cover&seed=40"
shoot 2-ordinary-beast "?shot=play&seed=15"
shoot 3-return-changed "?shot=return&seed=49"
shoot 4-run-report "?shot=end&seed=37"
shoot 0-title "?shot=title&seed=40"

ls -l "$OUT"
