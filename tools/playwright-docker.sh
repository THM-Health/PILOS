#!/usr/bin/env sh
# Shared by Sail and CI. The test stack and runner can start in either order.
set -eu

if ! docker network inspect pilos-playwright >/dev/null 2>&1; then
  docker network create pilos-playwright >/dev/null || docker network inspect pilos-playwright >/dev/null
fi

export WWWUSER="${WWWUSER:-$(id -u)}"
export WWWGROUP="${WWWGROUP:-$(id -g)}"

if [ "${1:-}" = system-stack ]; then
  shift
  override=local
  if [ -n "${CI:-}" ]; then
    override=ci
  fi
  exec docker compose -f compose.test.yml -f "compose.test.$override.yml" "$@"
fi

version=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' node_modules/@playwright/test/package.json 2>/dev/null || true)
if [ -z "$version" ]; then
  echo "Playwright is missing. Run ./sail npm ci first." >&2
  exit 1
fi
export PLAYWRIGHT_VERSION="$version"

# Match the hostname used by playwright.config.js for custom development domains.
app_url="${APP_URL:-$(sed -n 's/^APP_URL=//p' .env 2>/dev/null | tail -n 1 | tr -d "\"'")}"
app_host=$(printf '%s' "$app_url" | sed 's#^[a-z]*://##; s#[:/].*##')
if [ "$app_host" != pilos.localhost ]; then
  export PLAYWRIGHT_APP_HOST="$app_host"
fi

# Only publish ports for interactive runs. Project selection belongs to Playwright.
run_playwright() {
  exec docker compose -f compose.playwright.yml run --rm "$@"
}

for arg in "$@"; do
  case "$arg" in
    --ui)
      run_playwright -p 127.0.0.1:5001:5001 playwright test "$@" --ui-host=0.0.0.0 --ui-port=5001
      ;;
    --server)
      run_playwright -p 127.0.0.1:59323:59323 playwright run-server --port 59323 --host 0.0.0.0
      ;;
  esac
done
run_playwright playwright test "$@"
