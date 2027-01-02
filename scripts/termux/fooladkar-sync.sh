#!/usr/bin/env bash
# همگام‌سازی خودکار قیمت بورس کالا روی گوشی (Termux). IME فقط از شبکهٔ ایران در دسترس است،
# پس این کار باید روی خود گوشی اجرا شود. توکن هرگز در مخزن یا این اسکریپت نوشته نمی‌شود؛
# با «setup» یک‌بار و بدون نمایش وارد می‌شود و در ~/.fooladkar/ingest-token (فقط خواندنیِ مالک، خارج از مخزن) می‌ماند.
#
#   bash scripts/termux/fooladkar-sync.sh setup [job|cron]   نصب زمان‌بندی (پیش‌فرض job)
#   bash scripts/termux/fooladkar-sync.sh set-token          تعویض توکن (بعد از چرخش)
#   bash scripts/termux/fooladkar-sync.sh run                یک‌بار همین حالا
#   bash scripts/termux/fooladkar-sync.sh status             وضعیت و آخرین گزارش‌ها
#   bash scripts/termux/fooladkar-sync.sh remove             حذف زمان‌بندی (توکن هم پاک می‌شود)
set -u
DIR="${FOOLADKAR_HOME:-$HOME/.fooladkar}"
REPO="${FOOLADKAR_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
TOKEN_FILE="$DIR/ingest-token"
LOG="$DIR/sync.log"
LOCK="$DIR/sync.lock"
JOB_ID="${FOOLADKAR_JOB_ID:-4711}"
PERIOD_MS="${FOOLADKAR_PERIOD_MS:-7200000}"   # هر ۲ ساعت؛ حداقل مجاز Android ‏۱۵ دقیقه
CRON_SPEC="${FOOLADKAR_CRON:-0 12,15,18,21 * * *}"
DAYS="${FOOLADKAR_DAYS:-7}"
SELF="$REPO/scripts/termux/fooladkar-sync.sh"
NODE="${FOOLADKAR_NODE:-node}"

log() { mkdir -p "$DIR"; printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }
trim_log() { [ -f "$LOG" ] && [ "$(wc -l < "$LOG")" -gt 400 ] && { tail -n 200 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"; }; return 0; }
valid_token() { printf '%s' "$1" | grep -Eq '^[!-~]{24,}$'; }
read_token() { [ -f "$TOKEN_FILE" ] && tr -d '\r\n ' < "$TOKEN_FILE"; }

cmd_run() {
  mkdir -p "$DIR"; chmod 700 "$DIR" 2>/dev/null || true
  # قفل: اجرای هم‌زمان (مثلاً دستی و زمان‌بندی) ممنوع؛ قفل مانده بیش از ۱۵ دقیقه نادیده گرفته می‌شود.
  if ! mkdir "$LOCK" 2>/dev/null; then
    if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +15 2>/dev/null)" ]; then rmdir "$LOCK" 2>/dev/null; mkdir "$LOCK" 2>/dev/null || { log "SKIP قفل"; return 0; }
    else log "SKIP اجرای دیگری در جریان است"; return 0; fi
  fi
  trap 'rmdir "$LOCK" 2>/dev/null' EXIT
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock 2>/dev/null
  local T; T="$(read_token)"
  if ! valid_token "${T:-}"; then log "FAIL توکن تنظیم نشده یا نامعتبر است؛ «set-token» را اجرا کنید"; command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock 2>/dev/null; return 2; fi
  [ -d "$REPO/scripts" ] || { log "FAIL مخزن پیدا نشد: $REPO"; return 3; }
  local out rc=1 try
  for try in 1 2; do
    out="$(cd "$REPO" && FOOLADB_IME_INGEST_TOKEN="$T" timeout 240 "$NODE" scripts/ime-termux-sync.cjs --days "$DAYS" 2>&1)"; rc=$?
    [ "$rc" -eq 0 ] && break
    log "TRY$try rc=$rc $(printf '%s' "$out" | tail -n 2 | tr '\n' ' ' | cut -c1-200)"
    [ "$try" -eq 1 ] && sleep "${FOOLADKAR_RETRY_SLEEP:-60}"
  done
  unset T
  if [ "$rc" -eq 0 ]; then log "OK $(printf '%s' "$out" | head -n 1 | cut -c1-200)"; else log "FAIL rc=$rc"; fi
  command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock 2>/dev/null
  trim_log
  return "$rc"
}

cmd_set_token() {
  mkdir -p "$DIR"; chmod 700 "$DIR" 2>/dev/null || true
  local T; read -rs -p "Token: " T; echo
  if ! valid_token "$T"; then echo "توکن نامعتبر است (باید ASCII و حداقل ۲۴ نویسه باشد). چیزی ذخیره نشد."; unset T; return 1; fi
  ( umask 077; printf '%s' "$T" > "$TOKEN_FILE" ); chmod 600 "$TOKEN_FILE"; unset T
  echo "توکن ذخیره شد (فقط برای همین کاربر Termux؛ خارج از مخزن Git)."
}

cmd_setup() {
  local mode="${1:-job}"
  command -v "$NODE" >/dev/null 2>&1 || { echo "Node نصب نیست: pkg install nodejs"; return 1; }
  [ -f "$REPO/scripts/ime-termux-sync.cjs" ] || { echo "مخزن یا نسخهٔ ۲.۱.۱۳+ پیدا نشد: $REPO"; return 1; }
  [ -f "$TOKEN_FILE" ] && valid_token "$(read_token)" || cmd_set_token || return 1
  chmod +x "$SELF" 2>/dev/null || true
  case "$mode" in
    job)
      command -v termux-job-scheduler >/dev/null 2>&1 || { echo "ابتدا: pkg install termux-api و برنامهٔ Termux:API را از F-Droid نصب کنید."; return 1; }
      termux-job-scheduler --job-id "$JOB_ID" --script "$SELF" --period-ms "$PERIOD_MS" --network any --battery-not-low false --persisted true >/dev/null \
        && echo "زمان‌بندی ثبت شد: هر $((PERIOD_MS/60000)) دقیقه (Android ممکن است کمی جابه‌جا کند)." || { echo "ثبت زمان‌بندی ناموفق بود."; return 1; } ;;
    cron)
      command -v crontab >/dev/null 2>&1 || { echo "ابتدا: pkg install cronie"; return 1; }
      ( crontab -l 2>/dev/null | grep -v '# fooladkar-sync'; echo "$CRON_SPEC bash $SELF run # fooladkar-sync" ) | crontab -
      mkdir -p "$HOME/.termux/boot"
      printf '#!/data/data/com.termux/files/usr/bin/sh\ntermux-wake-lock\ncrond\n' > "$HOME/.termux/boot/fooladkar-crond"; chmod +x "$HOME/.termux/boot/fooladkar-crond"
      pgrep crond >/dev/null 2>&1 || crond 2>/dev/null
      echo "cron ثبت شد ($CRON_SPEC). برای شروع پس از روشن‌شدن گوشی برنامهٔ Termux:Boot لازم است." ;;
    *) echo "حالت نامعتبر: job یا cron"; return 1 ;;
  esac
  echo "یک اجرای آزمایشی:"; cmd_run; tail -n 1 "$LOG" 2>/dev/null
}

cmd_status() {
  echo "مخزن: $REPO"
  [ -f "$TOKEN_FILE" ] && valid_token "$(read_token)" && echo "توکن: ذخیره شده" || echo "توکن: تنظیم نشده"
  command -v termux-job-scheduler >/dev/null 2>&1 && termux-job-scheduler --pending 2>/dev/null | grep -A3 "Job $JOB_ID" | head -n 5
  crontab -l 2>/dev/null | grep 'fooladkar-sync'
  echo "--- آخرین گزارش‌ها ---"; tail -n 12 "$LOG" 2>/dev/null || echo "هنوز اجرایی ثبت نشده."
}

cmd_remove() {
  command -v termux-job-scheduler >/dev/null 2>&1 && termux-job-scheduler --cancel --job-id "$JOB_ID" >/dev/null 2>&1
  command -v crontab >/dev/null 2>&1 && { crontab -l 2>/dev/null | grep -v '# fooladkar-sync' | crontab - 2>/dev/null; }
  rm -f "$HOME/.termux/boot/fooladkar-crond" "$TOKEN_FILE"
  echo "زمان‌بندی و توکن ذخیره‌شده حذف شد. (گزارش‌ها در $LOG می‌مانند.)"
}

case "${1:-run}" in
  run) cmd_run ;;
  setup) shift; cmd_setup "$@" ;;
  set-token) cmd_set_token ;;
  status) cmd_status ;;
  remove) cmd_remove ;;
  *) echo "استفاده: $0 {setup [job|cron]|set-token|run|status|remove}"; exit 1 ;;
esac
