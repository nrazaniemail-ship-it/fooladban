#!/data/data/com.termux/files/usr/bin/bash
# Fooladban -> GitHub push for Termux (first-time safe).
# Usage: bash termux-push.sh [zip] [commit message]
# - Uses its own folder ~/gh-fooladban (never touches other projects' repos).
# - Asks for the GitHub token interactively (hidden); never stored in the repo URL or on disk.
set -euo pipefail
ZIP="${1:-$HOME/storage/downloads/fooladban-main.zip}"
MSG="${2:-update: fooladban 2.0.0}"
REPO="nrazaniemail-ship-it/fooladban"
URL="https://github.com/$REPO.git"
WORK="$HOME/gh-fooladban"
for c in git unzip rsync; do command -v $c >/dev/null || pkg install -y $c; done
[ -f "$ZIP" ] || { echo "zip not found: $ZIP  (run: termux-setup-storage)"; exit 1; }
read -rp "GitHub username [nrazaniemail-ship-it]: " U; U="${U:-nrazaniemail-ship-it}"
read -rsp "GitHub token (hidden): " T; echo
ASK="$(mktemp)"; TMP="$(mktemp -d)"; trap 'rm -rf "$TMP" "$ASK"' EXIT
printf '#!/bin/sh\ncase "$1" in Username*) echo "%s";; *) echo "%s";; esac\n' "$U" "$T" > "$ASK"; chmod 700 "$ASK"
export GIT_ASKPASS="$ASK" GIT_TERMINAL_PROMPT=0
if [ -d "$WORK/.git" ]; then
  [ "$(git -C "$WORK" remote get-url origin)" = "$URL" ] || { echo "ERROR: $WORK points to another repo. Remove it or change WORK."; exit 1; }
  git -C "$WORK" fetch origin 2>/dev/null || true
  git -C "$WORK" checkout -q main 2>/dev/null || true
  git -C "$WORK" pull -q --rebase origin main 2>/dev/null || true
else
  [ -e "$WORK" ] && { echo "ERROR: $WORK exists but is not a git repo."; exit 1; }
  git clone "$URL" "$WORK" || { echo "Clone failed: check that the repo exists and the token can access it."; exit 1; }
fi
unzip -q "$ZIP" -d "$TMP"; SRC="$TMP/fooladban-main"; [ -d "$SRC" ] || SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)"
cd "$WORK"; git checkout -q -B main 2>/dev/null || true
rsync -a --delete --exclude '.git' "$SRC"/ "$WORK"/
git config user.name  "${U}"
git config user.email "${U}@users.noreply.github.com"
git add -A
git diff --cached --quiet && { echo "nothing to commit"; exit 0; }
git commit -q -m "$MSG"
git push origin HEAD:main
echo "pushed OK -> https://github.com/$REPO"
