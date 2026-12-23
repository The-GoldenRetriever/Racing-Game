#!/bin/bash
# Real key presses in Chrome, about 30 seconds. Rebuilds test/play.html from index.html first.
cd "$(dirname "$0")/.." || exit 1
sed -e 's#<meta charset="utf-8">#&<base href="../">#' -e 's#</body>#<script src="test/play.js"></script>\n</body>#' index.html > test/play.html
L="$(mktemp)"; "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$(mktemp -d)" --no-first-run --window-size=1440,810 --use-angle=metal --enable-logging=stderr --autoplay-policy=no-user-gesture-required --remote-debugging-port=0 "file://$PWD/test/play.html" >"$L" 2>&1 & CP=$!
for i in $(seq 1 55); do sleep 1; grep -q "PLAY END" "$L" && break; done; kill $CP; grep -oE '"PLAY.*", source|Uncaught.*' "$L" | sed 's/", source//; s/^"//'
