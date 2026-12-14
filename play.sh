#!/usr/bin/env sh
# Build the latest version and open it in the browser. Ctrl+C stops the server.
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
npm run build
npx vite preview --open
