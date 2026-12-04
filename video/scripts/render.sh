#!/usr/bin/env bash
# Renders both formats, then extracts frames to look at.
# Usage: bash scripts/render.sh [landscape|vertical|all] [--draft]
set -euo pipefail
cd "$(dirname "$0")/.."
which="${1:-all}"; shift || true
extra=()
conc=2 # full resolution with 4K inputs is memory-hungry (≈ 2–3 GB per tab)
[[ "${1:-}" == "--draft" ]] && { extra+=(--scale=0.5 --crf=28); conc=4; }
# GPU backend: on Linux, vulkan renders the WebGL backdrop 2-3x faster than the
# default; angle/egl break it. Override with RENDER_GL=<backend> (empty = default).
gl="${RENDER_GL-$([[ "$(uname)" == Linux ]] && echo vulkan)}"
[[ -n "$gl" ]] && extra+=("--gl=$gl")
# 4K screen recordings decoded by several layers at once need time and fewer tabs.
extra+=(--timeout=120000 "--concurrency=${RENDER_CONCURRENCY:-$conc}")

render() { # id file
  npx remotion render src/index.ts "$1" "out/$2.mp4" "${extra[@]}"
  rm -rf "out/frames/$2" && mkdir -p "out/frames/$2"
  # One frame every 2 s, plus a contact sheet for a quick overview.
  ffmpeg -loglevel error -i "out/$2.mp4" -vf "fps=1/2" "out/frames/$2/%03d.png"
  dur="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "out/$2.mp4")"
  rows=$(( ( ${dur%.*} / 2 + 6 ) / 6 ))
  ffmpeg -loglevel error -y -i "out/$2.mp4" -vf "fps=1/2,scale=480:-1,tile=6x${rows}" -frames:v 1 "out/frames/$2-sheet.png"
  echo "out/$2.mp4: ${dur}s, frames in out/frames/$2/"
}
if [[ "$which" == all || "$which" == landscape ]]; then render Video-16x9 video-16x9; fi
if [[ "$which" == all || "$which" == vertical ]]; then render Video-9x16 video-9x16; fi
