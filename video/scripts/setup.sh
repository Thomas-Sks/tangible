#!/usr/bin/env bash
# Installs dependencies and the base set of remocn components (MIT, copied into src/).
# Add more any time: npx shadcn@latest add @remocn/<name> --yes
set -euo pipefail
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
npx --yes shadcn@latest add --yes \
  @remocn/shader-mesh-gradient @remocn/whip-pan @remocn/zoom-blur @remocn/light-leak \
  @remocn/soft-blur-in @remocn/rolling-number
npx tsc && echo "Setup done."
