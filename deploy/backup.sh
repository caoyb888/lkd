#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 每日备份：MySQL（mysqldump 一致性快照）+ 上传件 + N 天轮转
#
# 用法（手动）:  sudo bash /opt/lingdong/deploy/backup.sh
# 定时（cron）:  sudo crontab -e
#   0 2 * * *  /opt/lingdong/deploy/backup.sh >> /var/log/lingdong-backup.log 2>&1
#
# 依赖:  mysqldump（provision.sh 已安装 MySQL 客户端）
# 环境:  从 /opt/lingdong/lingdong.env 读取 DB_HOST/DB_PORT/DB_NAME/DB_USERNAME/DB_PASSWORD
#        备份账号需要 SELECT, SHOW VIEW, TRIGGER, LOCK TABLES, PROCESS 权限
#
# 恢复:  gunzip -c lingdong_archive_YYYYmmdd_HHMMSS.sql.gz | mysql -h<host> -u<user> -p <库名>
#        tar -xzf uploads_YYYYmmdd_HHMMSS.tar.gz -C /data/lingdong
# ───────────────────────────────────────────────────────────────
set -euo pipefail

ENV_FILE="${LINGDONG_ENV:-/opt/lingdong/lingdong.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/lingdong}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

command -v mysqldump >/dev/null || { echo "未找到 mysqldump，请先安装 MySQL 客户端"; exit 1; }
[[ -f "$ENV_FILE" ]] || { echo "未找到 env 文件: $ENV_FILE"; exit 1; }
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
UPLOAD_DIR="${UPLOAD_DIR:-/data/lingdong/uploads}"

TS="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# 密码写入临时 option 文件，避免出现在进程列表
CNF="$(mktemp)"; chmod 600 "$CNF"
trap 'rm -f "$CNF"' EXIT
cat > "$CNF" <<CNF
[client]
host=${DB_HOST:-127.0.0.1}
port=${DB_PORT:-3306}
user=${DB_USERNAME}
password=${DB_PASSWORD}
default-character-set=utf8mb4
CNF

DUMP_FILE="$BACKUP_DIR/${DB_NAME}_${TS}.sql.gz"
echo "[$(date '+%F %T')] 开始备份数据库 $DB_NAME → $DUMP_FILE"
mysqldump --defaults-extra-file="$CNF" \
  --single-transaction --quick --routines --triggers --hex-blob \
  --set-gtid-purged=OFF --no-tablespaces \
  "$DB_NAME" | gzip -c > "$DUMP_FILE"
# 校验：gzip 完整且包含结尾标记
gzip -t "$DUMP_FILE" && zcat "$DUMP_FILE" | tail -1 | grep -q "Dump completed" \
  || { echo "  ✗ 备份文件校验失败"; exit 1; }
echo "  ✓ 数据库备份完成（$(du -h "$DUMP_FILE" | cut -f1)）"

if [[ -d "$UPLOAD_DIR" ]]; then
  FILES_TGZ="$BACKUP_DIR/uploads_${TS}.tar.gz"
  tar -czf "$FILES_TGZ" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
  echo "  ✓ 上传件备份完成: $FILES_TGZ"
fi

find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
find "$BACKUP_DIR" -name "uploads_*.tar.gz"   -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
echo "  ✓ 已清理 ${RETENTION_DAYS} 天前的旧备份"

# ★ 强烈建议：把 $BACKUP_DIR 同步到异地/对象存储（取消注释并配置）
# rsync -az "$BACKUP_DIR/" backup-host:/remote/lingdong/

echo "[$(date '+%F %T')] 备份流程结束"
