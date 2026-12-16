#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ">>> [1/3] Mengambil perubahan terbaru dari GitHub..."
git pull --ff-only origin main

echo ">>> [2/3] Rebuild & restart container Docker Kejepret..."
docker compose up -d --build --remove-orphans

echo ">>> [3/3] Membersihkan image lama & mengecek status..."
docker image prune -f >/dev/null 2>&1 || true
docker compose ps
echo ">>> Selesai! Kejepret telah diperbarui."
