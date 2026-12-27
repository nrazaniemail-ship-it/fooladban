#!/data/data/com.termux/files/usr/bin/bash
# Usage: bash termux-push.sh /sdcard/Download/fooladban-main.zip "پیام کامیت"
# Pushes the unzipped app over the repo clone. No credentials are stored: the token is requested interactively.
set -euo pipefail
ZIP="${1:-$HOME/storage/downloads/fooladban-main.zip}"
MSG="${2:-update: fooladban 2.0.0}"
REPO_URL="https://github.com/nrazaniemail-ship-it/fooladban.git"
WORK="$HOME/fooladban"
command -v git >/dev/null || pkg install -y git
command -v unzip >/dev/null || pkg install -y unzip
command -v rsync >/dev/null || pkg install -y rsync
[ -f "$ZIP" ] || { echo "zip not found: $ZIP (run termux-setup-storage first)"; exit 1; }
read -rp "GitHub username [nrazaniemail-ship-it]: " GH_USER; GH_USER="${GH_USER:-nrazaniemail-ship-it}"
read -rsp "GitHub token (hidden): " GH_TOKEN; echo
AUTH="https://${GH_USER}:${GH_TOKEN}@github.com/nrazaniemail-ship-it/fooladban.git"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
unzip -q "$ZIP" -d "$TMP"; SRC="$TMP/fooladban-main"; [ -d "$SRC" ] || SRC="$(find "$TMP" -maxdepth 1 -mindepth 1 -type d | head -1)"
if [ -d "$WORK/.git" ]; then git -C "$WORK" fetch "$REPO_URL" main 2>/dev/null || true; git -C "$WORK" checkout -q main 2>/dev/null || true; git -C "$WORK" pull -q --rebase "$AUTH" main || true
else git clone "$AUTH" "$WORK" 2>/dev/null || { mkdir -p "$WORK"; git -C "$WORK" init -q -b main; }; fi
git -C "$WORK" remote remove origin 2>/dev/null || true; git -C "$WORK" remote add origin "$REPO_URL"
rsync -a --delete --exclude '.git' "$SRC"/ "$WORK"/
cd "$WORK"
git config user.name  "$(git config user.name  || echo "$GH_USER")"
git config user.email "$(git config user.email || echo "$GH_USER@users.noreply.github.com")"
git add -A
git diff --cached --quiet && { echo "nothing to commit"; exit 0; }
git commit -q -m "$MSG"
git -c credential.helper= push "$AUTH" HEAD:main
unset GH_TOKEN AUTH
echo "pushed OK"
