#!/usr/bin/env bash
# Cập nhật bản mới nhất từ GitHub (chạy bằng root trên VPS): bash /opt/shiftreport/deploy/update.sh
set -euo pipefail
APP_DIR=/opt/shiftreport
/usr/local/bin/shiftreport-backup   # sao lưu trước khi cập nhật
sudo -u shiftreport bash -c "cd $APP_DIR && git pull --ff-only && cd server && npm ci --omit=dev && cd ../web && npm ci && npm run build"
systemctl restart shiftreport
sleep 2
systemctl --no-pager status shiftreport | head -5
curl -fsS http://localhost:4000/api/health && echo " ← app đang chạy"
