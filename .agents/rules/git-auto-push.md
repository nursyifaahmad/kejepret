---
trigger: always_on
description: Automatically commit and push verified code changes to GitHub (nursyifaahmad/kejepret)
---

# Auto-Push Code Changes to GitHub

Whenever you complete and verify code changes in this repository:
1. Run `git status` to ensure `.env`, `data/`, database files, and uploaded proofs/QRIS are NOT staged or tracked.
2. Stage the intended source changes (`git add -A`), commit with a concise descriptive message, and push to `origin main` (`https://github.com/nursyifaahmad/kejepret.git`).
3. Confirm in your response that the commit was pushed so the user can immediately run `git pull` / `./deploy.sh` on their VPS (`/mnt/storage2/kejepret`).
