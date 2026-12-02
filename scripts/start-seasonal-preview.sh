#!/usr/bin/env bash
set -euo pipefail

source_root=$(cd "$(dirname "$0")/.." && pwd)
port=${1:-3037}
season=${AGAYO_PREVIEW_SEASON:-1}
if [[ ! "$port" =~ ^[0-9]+$ || ! "$season" =~ ^[01]$ ]]; then
  echo 'Expected a local port and AGAYO_PREVIEW_SEASON=0 or 1.' >&2
  exit 2
fi
if [[ ! -d "$source_root/node_modules" ]]; then
  echo 'Run npm ci from the source folder first.' >&2
  exit 2
fi

preview_root=$(mktemp -d /tmp/agayo-season-preview.XXXXXX)
cleanup() { rm -rf -- "$preview_root"; }
trap cleanup EXIT
mkdir -p "$preview_root"
for path in app components db lib public package.json package-lock.json tsconfig.json next-env.d.ts next.config.ts; do
  cp -R -- "$source_root/$path" "$preview_root/"
done
mkdir "$preview_root/scripts"
cp -- "$source_root/scripts/"{seasonal-preview-db.cjs,agayo-preview-environment.cjs,agayo-preview-environment.d.cts} "$preview_root/scripts/"
if [[ "$season" == 1 ]]; then cp -R -- "$source_root/planning" "$preview_root/"; fi
ln -s -- "$source_root/node_modules" "$preview_root/node_modules"
cd "$preview_root"
# Postgres is external only in this throwaway preview build so its normal API can be
# provided by the in-memory fixture. The candidate's shipped Next config is unmodified.
node - <<'JS'
const fs = require('node:fs');
const path = 'next.config.ts';
const source = fs.readFileSync(path, 'utf8');
const marker = 'const nextConfig: NextConfig = {';
if (!source.includes(marker)) throw new Error('Unexpected Next config');
const adapter = JSON.stringify('commonjs ' + process.cwd() + '/scripts/seasonal-preview-db.cjs');
const webpack = `
  webpack(config, {isServer}) {
    if (isServer) config.externals.unshift(({request}: {request: string}, done: (error?: Error | null, external?: string) => void) => {
      if (request === 'postgres') done(null, ${adapter});
      else done();
    });
    return config;
  },`;
fs.writeFileSync(path, source.replace(marker, marker + webpack));
JS

preview_env=(
  "PATH=$PATH"
  'NEXT_TELEMETRY_DISABLED=1'
  'DATABASE_URL=postgres://synthetic:synthetic@fixture.invalid/synthetic'
  'AGAYO_OWNER_EMAIL=owner@example.test'
  'PAYMENTS_ENABLED=0'
  "NEXT_PUBLIC_AGAYO_SEASON=$season"
  'NEXT_PUBLIC_AGAYO_SEASON_TEST_CONTROLS=1'
  "AGAYO_SEASON_EVENT_EDITOR=$season"
)
# Webpack stays within this disposable copy, whose dependency directory is symlinked.
env -i "${preview_env[@]}" node node_modules/next/dist/bin/next build --webpack
printf '\nLocal preview http://127.0.0.1:%s\n' "$port"
env -i "${preview_env[@]}" node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$port"
