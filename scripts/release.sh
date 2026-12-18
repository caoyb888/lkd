#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 生成发布包
#
#   bash scripts/release.sh                 # 构建 jar + dist，打包
#   bash scripts/release.sh --test          # 先跑 mvn test 和 npm run lint
#   bash scripts/release.sh --with-images   # 同时导出 Docker 镜像（需先 docker compose build）
#
# 产物：release/lingdong-archive-v<版本>.tar.gz（版本取自 pom.xml）
#   app/archive.jar          后端
#   web/                     React dist
#   sql/                     init.sql、upgrade/、maint/
#   deploy/                  systemd、Nginx、provision、backup、deploy、TLS 脚本
#   docker/ docker-compose.yml .env.example   Docker 部署
#   images/                  （--with-images 时）离线镜像
#   README-部署.md
#
# 可选环境变量：NPM_REGISTRY（npm 镜像）
# ───────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FE="$ROOT/lkda-web-react"

RUN_TEST=0; WITH_IMAGES=0
for a in "$@"; do
  case "$a" in
    --test) RUN_TEST=1 ;;
    --with-images) WITH_IMAGES=1 ;;
    *) echo "未知参数 $a（可用 --test --with-images）"; exit 1 ;;
  esac
done

VERSION="$(sed -n '/<artifactId>archive<\/artifactId>/{n;s/.*<version>\(.*\)<\/version>.*/\1/p;q}' "$ROOT/pom.xml")"
[[ -n "$VERSION" ]] || { echo "✗ 读不到 pom.xml 版本号"; exit 1; }
NAME="lingdong-archive-v$VERSION"
STAGE="$ROOT/release/$NAME"
echo "═══ 生成发布包 $NAME ═══"

# 上传上限与 .env 保持一致（前端提示用）
if [[ -z "${UPLOAD_MAX_MB:-}" && -f "$ROOT/.env" ]]; then UPLOAD_MAX_MB="$(sed -n 's/^UPLOAD_MAX_MB=//p' "$ROOT/.env" | tail -1)"; fi
UPLOAD_MAX_MB="${UPLOAD_MAX_MB:-100}"

npm_opts=()
[[ -n "${NPM_REGISTRY:-}" ]] && npm_opts=(--registry="$NPM_REGISTRY" --replace-registry-host=always)

if [[ $RUN_TEST -eq 1 ]]; then
  echo "── 后端测试（mvn test）──"
  ( cd "$ROOT" && mvn -q -B test )
fi

echo "── 构建后端 ──"
( cd "$ROOT" && mvn -q -B clean package -DskipTests )
JAR="$(ls "$ROOT"/target/archive-*.jar | grep -v original | head -1)"

echo "── 构建前端（上传上限 ${UPLOAD_MAX_MB}MB）──"
( cd "$FE" && npm ci --no-audit --no-fund "${npm_opts[@]}" )
if [[ $RUN_TEST -eq 1 ]]; then
  echo "── 前端检查（npm run lint）──"
  ( cd "$FE" && npm run lint )
fi
( cd "$FE" && VITE_UPLOAD_MAX_MB="$UPLOAD_MAX_MB" npm run build )

echo "── 组装 ──"
rm -rf "$STAGE"; mkdir -p "$STAGE/app" "$STAGE/sql"
cp "$JAR" "$STAGE/app/archive.jar"
cp -a "$FE/dist" "$STAGE/web"
cp -a "$ROOT/sql/init.sql" "$ROOT/sql/upgrade" "$ROOT/sql/maint" "$STAGE/sql/"
cp -a "$ROOT/deploy" "$ROOT/docker" "$ROOT/docker-compose.yml" "$ROOT/.env.example" "$STAGE/"
cp -a "$ROOT/deploy/README.md" "$STAGE/README-部署.md"
# 发布包不含源码：Docker 方式需用 images/ 里导出的镜像（docker load 后 up -d，不加 --build）
if [[ $WITH_IMAGES -eq 1 ]]; then
  bash "$ROOT/scripts/docker-save.sh" "$STAGE/images"
fi
GIT_REV="${GIT_REV:-$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)}"
printf 'version=%s\ncommit=%s\nbuilt=%s\n' "$VERSION" "$GIT_REV" "$(date '+%F %T')" > "$STAGE/VERSION"

tar -C "$ROOT/release" -czf "$ROOT/release/$NAME.tar.gz" "$NAME"
( cd "$ROOT/release" && sha256sum "$NAME.tar.gz" > "$NAME.tar.gz.sha256" )
echo "✓ 发布包：$ROOT/release/$NAME.tar.gz"
ls -lh "$ROOT/release/$NAME.tar.gz"
