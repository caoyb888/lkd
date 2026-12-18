#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 一次性环境初始化（systemd + Nginx 部署方式）
# 支持：Ubuntu/Debian（apt）、openEuler/RHEL/Rocky（dnf）
# 安装 JDK17、Nginx、MySQL 客户端、中文字体（PDF 用）、Certbot（可选），
# 创建运行用户与目录，放行 HTTP/HTTPS。
#
# 用法:  sudo bash deploy/provision.sh                # 数据库在别处
#        sudo bash deploy/provision.sh --with-mysql   # 同机安装 MySQL 8.0 服务端
# ───────────────────────────────────────────────────────────────
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "请用 root / sudo 运行"; exit 1; }

WITH_MYSQL=false
[[ "${1:-}" == "--with-mysql" ]] && WITH_MYSQL=true

APP_USER=lingdong
APP_DIR=/opt/lingdong
WEB_DIR=/var/www/lingdong
DATA_DIR=/data/lingdong
BACKUP_DIR=/var/backups/lingdong

if command -v apt-get >/dev/null 2>&1; then
  PM=apt
elif command -v dnf >/dev/null 2>&1; then
  PM=dnf
else
  echo "不支持的系统：需要 apt 或 dnf"; exit 1
fi

echo "── 1/6 安装基础软件（$PM）──"
if [[ $PM == apt ]]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y openjdk-17-jre-headless nginx mysql-client fonts-wqy-zenhei \
                     curl ca-certificates rsync
  apt-get install -y certbot python3-certbot-nginx || echo "  ⚠ certbot 未安装（无域名可忽略）"
  $WITH_MYSQL && apt-get install -y mysql-server
else
  dnf -y install java-17-openjdk-headless nginx mysql wqy-zenhei-fonts curl ca-certificates rsync
  dnf -y install certbot python3-certbot-nginx || echo "  ⚠ certbot 未安装（无域名可忽略）"
  $WITH_MYSQL && dnf -y install mysql-server
fi

echo "── 2/6 MySQL 服务端 ──"
if $WITH_MYSQL; then
  systemctl enable --now mysqld 2>/dev/null || systemctl enable --now mysql
  echo "  ✓ MySQL 已启动；建库建用户见 deploy/README.md 第 2 步"
else
  echo "  跳过（使用独立 MySQL）"
fi

echo "── 3/6 创建运行用户 $APP_USER 与目录 ──"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" "$APP_DIR" "$APP_DIR/logs" "$DATA_DIR" "$DATA_DIR/uploads"
install -d -o root -g root "$WEB_DIR" /var/www/letsencrypt "$BACKUP_DIR"

echo "── 4/6 SELinux（如启用）──"
if command -v getenforce >/dev/null 2>&1 && [[ "$(getenforce)" == "Enforcing" ]]; then
  # 允许 Nginx 反代到本机 8080，并读取前端静态目录
  setsebool -P httpd_can_network_connect 1 || true
  chcon -R -t httpd_sys_content_t "$WEB_DIR" || true
  echo "  ✓ 已设置 httpd_can_network_connect 与静态目录上下文"
fi

echo "── 5/6 防火墙（放行 HTTP/HTTPS）──"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH || true; ufw allow 'Nginx Full' || true; ufw --force enable || true
elif command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld; then
  firewall-cmd --permanent --add-service=http --add-service=https && firewall-cmd --reload
fi
systemctl enable --now nginx

echo "── 6/6 完成 ──"
echo "  JDK : $(java -version 2>&1 | head -1)"
echo "  下一步见 deploy/README.md：建库、配置 env、发布 jar/dist、注册服务、启用 Nginx。"
