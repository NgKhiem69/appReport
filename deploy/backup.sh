#!/usr/bin/env bash
# Sao lưu database + ảnh mẫu + phiên Zalo vào /opt/shiftreport-backup, giữ 14 bản gần nhất.
set -euo pipefail
DATA=/opt/shiftreport/server/data
OUT=/opt/shiftreport-backup
STAMP=$(date +%Y-%m-%d_%H%M)
mkdir -p "$OUT"
# VACUUM INTO: bản sao an toàn kể cả khi app đang ghi
sqlite3 "$DATA/app.db" "VACUUM INTO '$OUT/app-$STAMP.db'"
tar -czf "$OUT/files-$STAMP.tar.gz" -C "$DATA" --exclude='app.db*' .
ls -1t "$OUT"/app-*.db | tail -n +15 | xargs -r rm -f
ls -1t "$OUT"/files-*.tar.gz | tail -n +15 | xargs -r rm -f
echo "Đã sao lưu: $OUT/app-$STAMP.db"
