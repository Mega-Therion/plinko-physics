#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Node.js 20 or later is required. Install Node.js, then rerun this script.' >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' 'npm is required but was not found on PATH.' >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 20 )); then
  printf 'Node.js 20 or later is required; found %s.\n' "$(node --version)" >&2
  exit 1
fi
cd "$ROOT"
printf 'Installing Spectral Plinko dependencies in %s\n' "$ROOT"
npm ci --no-audit --no-fund
printf '\nRunning static release checks...\n'
npm run verify
printf '\nRunning integration and reproducibility tests...\n'
npm test
printf '\nMCP configuration for %s:\n' "${SPECTRAL_PLINKO_AGENT_NAME:-Plinko Agent}"
SPECTRAL_PLINKO_AGENT_NAME="${SPECTRAL_PLINKO_AGENT_NAME:-Plinko Agent}" npm run mcp-config
printf '\nSetup complete. Start the shared board with: npm start\n'
