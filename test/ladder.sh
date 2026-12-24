#!/bin/bash
# The real leaderboard relays, from two Chromes, on a separate test board. Under a minute; needs internet.
cd "$(dirname "$0")/.." || exit 1
W="$(mktemp -d)"; PIDS=(); trap 'kill "${PIDS[@]}" 2>/dev/null; wait 2>/dev/null; rm -rf "$W"' EXIT
rec() { echo "{\"v\":1,\"layout\":2,\"rec\":{\"harbor\":{\"tt\":$1}}}"; }
for i in 1 2; do
  sed -e "s#<meta charset=\"utf-8\">#&<base href=\"file://$PWD/\"><script>localStorage.setItem('tidebreak.save','$(rec "11$i.5")')</script>#" -e 's#</body>#<script src="test/ladder-live.js"></script></body>#' index.html > "$W/$i.html"
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$W/p$i" --no-first-run --window-size=1440,810 --use-angle=metal --enable-logging=stderr --remote-debugging-port=0 "file://$W/$i.html?screen=trial&board=test&as=Test$i" >"$W/$i.log" 2>&1 & PIDS+=($!)
done
for _ in $(seq 1 110); do sleep .5; [ "$(grep -l 'LADDER END' "$W"/*.log | wc -l)" -eq 2 ] && break; done
grep -hoE '"LADDER .*", source|Uncaught.*' "$W"/1.log "$W"/2.log | sed 's/", source//; s/^"LADDER //'; [ "$(grep -l 'LADDER END' "$W"/*.log | wc -l)" -eq 2 ] || echo "FAIL not everyone finished"
