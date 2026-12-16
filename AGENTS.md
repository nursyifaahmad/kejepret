# Kejepret Project Guidelines

## Git Auto-Push Policy
- Remote repository: `https://github.com/nursyifaahmad/kejepret.git` (branch `main`).
- After completing and verifying any code change (`npm run typecheck`, `npm test`, and/or `npm run build`), ALWAYS stage, commit with a clear descriptive commit message, and run `git push origin main`.
- **CRITICAL SECURITY**: NEVER commit `.env`, `.env.local`, `data/`, SQLite databases (`*.db`), uploaded QRIS images, or buyer payment proofs. Always verify `git status` before pushing.

## Deployment Target
- Production runs via Docker Compose on VPS at `/mnt/storage2/kejepret`.
- Persistent data lives in `/mnt/storage2/kejepret/data` mounted to `/app/data` in the container (`DATA_DIR=/app/data`).
- Keep `Dockerfile` based on `node:24-slim` with `fontconfig` and `fonts-dejavu-core` so server-side `sharp` SVG watermarks render reliably.
