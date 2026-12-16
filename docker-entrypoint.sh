#!/bin/sh
set -e

mkdir -p "${DATA_DIR:-/app/data}/cache/watermarks" \
         "${DATA_DIR:-/app/data}/uploads/proofs" \
         "${DATA_DIR:-/app/data}/uploads/branding"

exec node server.js
