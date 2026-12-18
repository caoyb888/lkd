#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 构建 + 发布脚本（systemd + Nginx 部署方式）
#   build   构建后端 jar + 前端 dist
#   push    构建并 rsync 到目标机
#   local   在目标机上就位产物并重启服务
#   release 在发布包（scripts/release.sh 生成）解压目录里执行：安装 app/ web/ 后同 local
#
# 用法:
#   bash deploy/deploy.sh build
#   bash deploy/deploy.sh push root@目标机
#   sudo bash /opt/lingdong/deploy/deploy.sh local
#   sudo bash deploy/deploy.sh release        # 在发布包解压目录中
#
# 可选环境变量:
#   NPM_REGISTRY   npm 镜像，如 https://registry.npmmirror.com（国内网络推荐）
# ───────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FE="$ROOT/lkda-web-react"

APP_DIR=/opt/lingdong
WEB_DIR=/var/www/lingdong
SERVICE=lingdong-archive

build() {
  echo "── 构建后端（mvn package）──"
  ( cd "$ROOT" && mvn -q -B clean package -DskipTests )
  JAR="$(ls "$ROOT"/target/archive-*.jar | grep -v original | head -1)"
  [[ -f "$JAR" ]] || { echo "✗ 未生成 jar"; exit 1; }
  echo "── 构建前端（npm ci && build）──"
  local npm_opts=()
  [[ -n "${NPM_REGISTRY:-}" ]] && npm_opts=(--registry="$NPM_REGISTRY" --replace-registry-host=always)
  ( cd "$FE" && npm ci --no-audit --no-fund "${npm_opts[@]}" && npm run build )
  echo "✓ 构建完成: $JAR  +  $FE/dist"
}

push() {
  local target="${1:-}"; [[ -n "$target" ]] || { echo "用法: deploy.sh push user@host"; exit 1; }
  build
  echo "── 推送到 $target ──"
  rsync -az "$JAR"               "$target:$APP_DIR/archive.jar.new"
  rsync -az --delete "$FE/dist/" "$target:$WEB_DIR.new/"
  rsync -az --delete "$ROOT/deploy/" "$target:$APP_DIR/deploy/"
  rsync -az --delete "$ROOT/sql/"    "$target:$APP_DIR/sql/"
  echo "✓ 已推送。请在目标机执行: sudo bash $APP_DIR/deploy/deploy.sh local"
}

local_release() {
  [[ $EUID -eq 0 ]] || { echo "请用 sudo 运行 local 模式"; exit 1; }
  if [[ -f "$APP_DIR/archive.jar.new" ]]; then
    [[ -f "$APP_DIR/archive.jar" ]] && cp -f "$APP_DIR/archive.jar" "$APP_DIR/archive.jar.prev"
    mv -f "$APP_DIR/archive.jar.new" "$APP_DIR/archive.jar"
  fi
  if [[ -d "$WEB_DIR.new" ]]; then
    rm -rf "$WEB_DIR.prev"; [[ -d "$WEB_DIR" ]] && mv "$WEB_DIR" "$WEB_DIR.prev"
    mv "$WEB_DIR.new" "$WEB_DIR"
    command -v restorecon >/dev/null && restorecon -R "$WEB_DIR" || true
  fi
  chown -R lingdong:lingdong "$APP_DIR"
  echo "── 重启后端 ──"
  systemctl restart "$SERVICE"
  for _ in $(seq 1 30); do
    sleep 2
    curl -fs http://127.0.0.1:8080/api/system/branding >/dev/null && { echo "  ✓ 后端已就绪"; break; }
  done
  systemctl --no-pager --lines=0 status "$SERVICE" || true
  echo "── 重载 Nginx ──"
  nginx -t && systemctl reload nginx
  echo "✓ 发布完成（回滚：archive.jar.prev / $WEB_DIR.prev）"
}

# 发布包：app/archive.jar + web/ → 就位到 .new，再走 local 流程
from_package() {
  [[ $EUID -eq 0 ]] || { echo "请用 sudo 运行 release 模式"; exit 1; }
  [[ -f "$ROOT/app/archive.jar" && -d "$ROOT/web" ]] || { echo "✗ 当前目录不是发布包（缺 app/archive.jar 或 web/）"; exit 1; }
  install -d "$APP_DIR"
  cp -f "$ROOT/app/archive.jar" "$APP_DIR/archive.jar.new"
  rm -rf "$WEB_DIR.new" && cp -a "$ROOT/web" "$WEB_DIR.new"
  rm -rf "$APP_DIR/deploy" "$APP_DIR/sql"
  cp -a "$ROOT/deploy" "$APP_DIR/deploy"
  cp -a "$ROOT/sql" "$APP_DIR/sql"
  local_release
}

case "${1:-}" in
  build)  build ;;
  push)   push "${2:-}" ;;
  local)  local_release ;;
  release) from_package ;;
  *) echo "用法: deploy.sh [build | push user@host | local | release]"; exit 1 ;;
esac
