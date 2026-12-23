#!/bin/bash
# Real online races between separate Chromes, through the public matchmaking service. About a minute; needs internet.
# test/online.sh race: three players, one lap. trouble: hidden host, a player who vanishes, a wrong code.
# late: one player uses the garage, real keys and pause, then parks until time runs out. Run at most two at once.
cd "$(dirname "$0")/.." || exit 1
MODE="${1:-race}"; W="$(mktemp -d)"; PAGE="$W/online.html"; PIDS=()
sed -e "s#<meta charset=\"utf-8\">#&<base href=\"file://$PWD/\">#" -e "s#</body>#<script src=\"test/online.js\"></script></body>#" index.html > "$PAGE"
player() { { "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$W/$1" --no-first-run --window-size="${SIZE:-800,450}" --use-angle=metal --enable-logging=stderr --autoplay-policy=no-user-gesture-required --remote-debugging-port="${3:-0}" "file://$PAGE?autopilot=${AUTO:-1}&laps=1&last=6&as=$1&$2" >"$W/$1.log" 2>&1 & } 2>/dev/null; PIDS+=($!); P=$!; disown $P; }
trap 'kill "${PIDS[@]}" 2>/dev/null; wait 2>/dev/null; rm -rf "$W"' EXIT
code() { for _ in $(seq 1 60); do C="$(grep -oE 'ROOM [A-Z]{5}' "$W/$1.log" | cut -c6-10)"; [ -n "$C" ] && return; sleep .5; done; echo "no room was created"; }
done_() { grep -q " END\"" "$W/$1.log"; }
if [ "$MODE" = race ]; then player host "n=3" "$PORT"; code host; player ann "n=3&code=$C" "${PORT:+$((PORT+1))}"; player bob "n=3&code=$C"; ALL="host ann bob"
elif [ "$MODE" = late ]; then player host3 "n=2"; code host3; AUTO=0 player eve "n=2&code=$C&park"; ALL="host3 eve"
else player host2 "n=3&hide"; player lost wrong; code host2; player cleo "n=3&code=$C"; player dan "n=3&code=$C&vanish"; DAN=$P; ALL="host2 lost cleo dan"; fi
for _ in $(seq 1 220); do sleep .5; LEFT=0; for p in $ALL; do done_ "$p" || LEFT=1; done; [ -n "$DAN" ] && done_ dan && { kill -9 "$DAN" 2>/dev/null; DAN=; }; [ $LEFT = 0 ] && break; done
grep -hoE '"NET .*", source|Uncaught.*' $(for p in $ALL; do echo "$W/$p.log"; done) | sed 's/", source//; s/^"NET //'; [ $LEFT = 0 ] || echo "FAIL not everyone finished"
