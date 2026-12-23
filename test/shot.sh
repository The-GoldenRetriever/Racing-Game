#!/bin/bash
# Usage: test/shot.sh out.png "demo&t=20&freeze"
D="$(cd "$(dirname "$0")/.." && pwd)"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$(mktemp -d)" --no-first-run --allow-file-access-from-files --hide-scrollbars --window-size=1440,810 --use-angle=metal --enable-logging=stderr --v=0 --virtual-time-budget=6000 --screenshot="$1" "file://$D/index.html?$2" 2>&1 | grep CONSOLE | grep -vE "AudioContext|deprecated" | sed -E "s/.*CONSOLE[^ ]* //"
