#!/usr/bin/env bash
# Runs gh or git as the publishing GitHub App (with Hermes's own key), never as Sinan.
#   bots/hermes/bot.sh gh pr list ...
#   bots/hermes/bot.sh git push origin HEAD:post/my-post
# Needs: HERMES_APP_ID, HERMES_APP_KEY_FILE (path to the App's .pem), node, gh, git.
# The App token (this repo only, Contents + Pull requests, 1 hour) is cached for 50 minutes.
set -euo pipefail

: "${HERMES_APP_ID:?set HERMES_APP_ID}"
: "${HERMES_APP_KEY_FILE:?set HERMES_APP_KEY_FILE to the path of the Hermes key (.pem)}"

root=$(cd "$(dirname "$0")/../.." && pwd)
cache="${XDG_CACHE_HOME:-$HOME/.cache}/incremental-coach-hermes-token.json"
umask 077
mkdir -p "$(dirname "$cache")"

if [[ -z $(find "$cache" -mmin -50 2>/dev/null) ]]; then
  APP_ID=$HERMES_APP_ID APP_PRIVATE_KEY_FILE=$HERMES_APP_KEY_FILE \
    node "$root/scripts/bots/app-token.mjs" --json > "$cache.tmp"
  mv "$cache.tmp" "$cache"
fi

field() { node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))[process.argv[2]])' "$cache" "$1"; }
token=$(field token)
[[ -n $token ]] || { echo "bot.sh: no token; stopping" >&2; exit 1; }

case "${1:-}" in
  gh)
    shift
    GH_TOKEN=$token GH_REPO=sinanawad/incremental-coach-site exec gh "$@"
    ;;
  git)
    shift
    exec git -c user.name="$(field botName)" -c user.email="$(field botEmail)" \
      -c credential.helper= -c credential.https://github.com.helper= \
      -c "credential.helper=!f() { echo username=x-access-token; echo password=$token; }; f" \
      "$@"
    ;;
  *)
    echo "usage: bots/hermes/bot.sh gh|git <args>" >&2
    exit 2
    ;;
esac
