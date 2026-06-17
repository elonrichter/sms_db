#!/usr/bin/env bash
# Stop-hook backstop (see BOTS.md): before the agent finishes, ensure the working tree
# passes `npm run verify`. On failure it blocks (exit 2) and feeds the output back so the
# agent fixes it. Guards against infinite loops via stop_hook_active.
set -uo pipefail

# This script lives in <repo>/scripts — resolve the repo root regardless of caller CWD.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 0

# Read the hook JSON payload from stdin; if this stop was already triggered by the hook,
# don't re-block (prevents loops).
payload="$(cat 2>/dev/null || true)"
case "$payload" in
  *'"stop_hook_active": true'* | *'"stop_hook_active":true'*) exit 0 ;;
esac

# Nothing to check until dependencies are installed.
[ -d node_modules ] || exit 0

log="$(mktemp 2>/dev/null || echo /tmp/sms_db_verify.log)"
if npm run verify >"$log" 2>&1; then
  exit 0
fi

echo "Stop hook: 'npm run verify' failed — fix before finishing." >&2
tail -n 50 "$log" >&2
exit 2
