#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 导出 Docker 镜像（内网离线部署）
#
# 在能联网的构建机上：
#   docker compose build                     # 先构建 app / web 镜像
#   bash scripts/docker-save.sh [输出目录]    # 默认 release/images
# 拷到目标机后：
#   for f in images/*.tar.gz; do docker load -i "$f"; done
#   docker compose up -d                     # 不要加 --build
#
# 镜像名与版本取自 .env（IMAGE_PREFIX、APP_VERSION），未设置时用默认值。
# ───────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/release/images}"

# 只读取需要的两个变量，不 source 整个 .env（里面有密码，也可能含空格）
env_get() { if [[ -f "$ROOT/.env" ]]; then sed -n "s/^$1=//p" "$ROOT/.env" | tail -1; fi; }
PREFIX="${IMAGE_PREFIX:-$(env_get IMAGE_PREFIX)}"; PREFIX="${PREFIX:-lingdong}"
VERSION="${APP_VERSION:-$(env_get APP_VERSION)}";  VERSION="${VERSION:-1.0.0}"

IMAGES=("$PREFIX/archive-app:$VERSION" "$PREFIX/archive-web:$VERSION" "mysql:8.0")

mkdir -p "$OUT"
for img in "${IMAGES[@]}"; do
  if ! docker image inspect "$img" >/dev/null 2>&1; then
    if [[ "$img" == mysql:* ]]; then
      echo "── 拉取 $img ──"; docker pull "$img"
    else
      echo "✗ 本机没有镜像 $img，请先执行 docker compose build"; exit 1
    fi
  fi
  file="$OUT/$(echo "$img" | tr '/:' '__').tar.gz"
  echo "── 导出 $img → $file ──"
  docker save "$img" | gzip > "$file"
done
( cd "$OUT" && sha256sum ./*.tar.gz > SHA256SUMS )
echo "✓ 镜像已导出到 $OUT"
ls -lh "$OUT"
