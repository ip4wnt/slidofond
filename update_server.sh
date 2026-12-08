#!/usr/bin/env bash
# Обновление рабочего сервера SlideVault из GitHub main. Запускать НА СЕРВЕРЕ:
#   sudo bash /opt/slidevault/update_server.sh
# или одной командой со своего компьютера:
#   ssh -i <ключ> procurator@158.160.179.222 "sudo bash /opt/slidevault/update_server.sh"
#
# Код лежит в /opt/slidevault (git-клон публичного репозитория, владелец — пользователь slidevault),
# данные — отдельно в /srv/slidevault-data (см. /etc/slidevault.env), их скрипт не трогает.
set -euo pipefail

APP_DIR="/opt/slidevault"
APP_USER="slidevault"
SERVICE="slidevault"
BRANCH="main"

as_app() { sudo -u "$APP_USER" -H "$@"; }

cd "$APP_DIR"
BEFORE=$(as_app git rev-parse HEAD)

echo "== Подтягиваю изменения из GitHub ($BRANCH) =="
as_app git fetch --quiet origin "$BRANCH"
as_app git reset --hard --quiet "origin/$BRANCH"
AFTER=$(as_app git rev-parse HEAD)

if [ "$BEFORE" = "$AFTER" ]; then
  echo "Новых изменений нет (версия $(as_app git log -1 --format='%h %s'))."
else
  echo "Обновлено: ${BEFORE:0:7} -> ${AFTER:0:7}"
  as_app git log --format='  %h %s' "$BEFORE..$AFTER"
fi

# npm-зависимости ставим, только если менялись package.json / package-lock.json
if [ "$BEFORE" != "$AFTER" ] && ! as_app git diff --quiet "$BEFORE" "$AFTER" -- package.json package-lock.json; then
  echo "== Обновляю npm-зависимости =="
  as_app npm install --omit=dev --no-audit --no-fund --cache /tmp/slidevault-npm-cache
fi

echo "== Перезапускаю сервис =="
systemctl restart "$SERVICE"
sleep 2
systemctl is-active --quiet "$SERVICE" || { systemctl status "$SERVICE" --no-pager; exit 1; }

if curl -fsS -o /dev/null http://127.0.0.1:8000/; then
  echo "Обновление завершено, сайт отвечает."
else
  echo "Сервис запущен, но сайт не отвечает на :8000 — смотрите: journalctl -u $SERVICE -n 50"
  exit 1
fi
