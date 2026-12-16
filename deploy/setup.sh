#!/usr/bin/env bash
# Cài ShiftReport lên 1 VPS Ubuntu 22.04/24.04 mới (chạy bằng root, 1 lần).
#   bash setup.sh <tên-miền> <link-git>
# Ví dụ:
#   bash setup.sh baocao.moonlightchill.vn https://github.com/NgKhiem69/appReport.git
set -euo pipefail

DOMAIN="${1:?Thiếu tên miền, vd baocao.tenquan.vn}"
REPO="${2:?Thiếu link git của dự án}"
APP_DIR=/opt/shiftreport
APP_USER=shiftreport

echo "== 1. Cập nhật hệ thống, cài git, tường lửa"
apt-get update -y
apt-get install -y git curl ufw sqlite3 ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable

echo "== 2. Cài Node.js 24"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "== 3. Cài Caddy (tự lấy chứng chỉ HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "== 4. Tạo người dùng chạy app + tải mã nguồn"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash "$APP_USER"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO" "$APP_DIR"
fi
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "== 5. File cấu hình server/.env"
ENV="$APP_DIR/server/.env"
if [ ! -f "$ENV" ]; then
  cat > "$ENV" <<CONF
PORT=4000
PUBLIC_URL=https://$DOMAIN
# Dán khóa Gemini vào đây rồi chạy: systemctl restart shiftreport
GEMINI_API_KEY=
GEMINI_MODEL=gemini-flash-lite-latest
PHOTO_RETENTION_HOURS=48
JWT_SECRET=$(openssl rand -hex 32)
CONF
  chown "$APP_USER:$APP_USER" "$ENV" && chmod 600 "$ENV"
fi

echo "== 6. Cài thư viện + build giao diện"
sudo -u "$APP_USER" bash -c "cd $APP_DIR/server && npm ci --omit=dev && cd $APP_DIR/web && npm ci && npm run build"

echo "== 7. Chạy app như dịch vụ (tự bật lại khi lỗi / khởi động lại máy)"
cp "$APP_DIR/deploy/shiftreport.service" /etc/systemd/system/shiftreport.service
systemctl daemon-reload
systemctl enable --now shiftreport

echo "== 8. Caddy: HTTPS cho $DOMAIN"
sed "s/__DOMAIN__/$DOMAIN/" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
# www.<tên miền> (nếu đã trỏ về VPS này) → chuyển về tên miền chính, cũng có HTTPS
MY_IP=$(curl -fs4 https://api.ipify.org || true)
WWW_IP=$(getent ahostsv4 "www.$DOMAIN" | awk 'NR==1{print $1}' || true)
if [ -n "$MY_IP" ] && [ "$WWW_IP" = "$MY_IP" ]; then
  printf '\nwww.%s {\n\tredir https://%s{uri} permanent\n}\n' "$DOMAIN" "$DOMAIN" >> /etc/caddy/Caddyfile
  echo "   + www.$DOMAIN chuyển về $DOMAIN"
else
  echo "   (bỏ qua www.$DOMAIN: chưa trỏ về VPS này – tạo bản ghi A 'www' rồi chạy lại setup.sh nếu cần)"
fi
systemctl reload caddy || systemctl restart caddy

echo "== 9. Sao lưu database mỗi đêm 3h00 (giữ 14 ngày)"
install -m 755 "$APP_DIR/deploy/backup.sh" /usr/local/bin/shiftreport-backup
echo "0 3 * * * $APP_USER /usr/local/bin/shiftreport-backup" > /etc/cron.d/shiftreport-backup

echo
echo "XONG. Mở https://$DOMAIN (chờ 1-2 phút để có HTTPS)."
echo "Việc còn lại: dán GEMINI_API_KEY vào $ENV rồi chạy: systemctl restart shiftreport"
echo "Xem log: journalctl -u shiftreport -f"
