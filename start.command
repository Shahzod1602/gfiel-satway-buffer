#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
mkdir -p .private.nosync
chmod 700 .private.nosync
if ! curl -sf http://127.0.0.1:4837/state >/dev/null; then
  if ! launchctl list online.satway.gfiel >/dev/null 2>&1; then
    launchctl submit -l online.satway.gfiel -o "$PWD/.private.nosync/service.log" -e "$PWD/.private.nosync/service.err" -- /bin/sh -c 'cd "$1" && exec "$2" server.mjs' gfiel "$PWD" "$(command -v node)"
  fi
  for i in {1..60}; do
    curl -sf http://127.0.0.1:4837/state >/dev/null && break
    sleep 1
  done
fi
curl -fsS http://127.0.0.1:4837/state >/dev/null
if [[ "${1:-}" != "--background" ]]; then
  open http://127.0.0.1:4837/
fi
