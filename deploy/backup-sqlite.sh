#!/usr/bin/env bash
# =====================================================================
# XP-Blog SQLite 在线热备份脚本（支持 WAL 模式零停机备份）
# 保留最近 14 天的压缩备份，自动清理过期文件。
#
# 使用方式：
#   chmod +x /opt/xp-blog/deploy/backup-sqlite.sh
#   /opt/xp-blog/deploy/backup-sqlite.sh
#
# crontab 定时任务示例（每天凌晨 03:30 执行，执行 `crontab -e` 添加）：
#   30 3 * * * /opt/xp-blog/deploy/backup-sqlite.sh >> /var/log/xp-blog-backup.log 2>&1
# =====================================================================

set -euo pipefail

# 可通过环境变量覆盖默认路径
DB_PATH="${DB_PATH:-/opt/xp-blog/apps/server/data/xp-blog.db}"
BACKUP_DIR="${BACKUP_DIR:-/opt/xp-blog/backups}"
APP_SERVER_DIR="${APP_SERVER_DIR:-/opt/xp-blog/apps/server}"
KEEP_DAYS="${KEEP_DAYS:-14}"

TIMESTAMP="$(date +"%Y%m%d-%H%M%S")"
TMP_BACKUP="${BACKUP_DIR}/xp-blog-${TIMESTAMP}.db"
FINAL_ARCHIVE="${TMP_BACKUP}.gz"

# 检查数据库文件是否存在
if [[ ! -f "${DB_PATH}" ]]; then
  echo "[$(date -Is)] 错误：未找到数据库文件 ${DB_PATH}" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Is)] 开始在线热备份 SQLite 数据库: ${DB_PATH}"

# 优先使用系统 sqlite3 命令的 .backup API（WAL 安全）
if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "${DB_PATH}" ".backup '${TMP_BACKUP}'"
else
  # 若系统未安装 sqlite3 CLI，则回退使用项目内置 better-sqlite3 的在线备份方法
  echo "[$(date -Is)] 未检测到 sqlite3 CLI，回退使用 Node.js better-sqlite3 backup() API..."
  node -e "
    const path = require('path');
    const Database = require(path.resolve('${APP_SERVER_DIR}', 'node_modules/better-sqlite3'));
    const db = new Database('${DB_PATH}', { readonly: true });
    db.backup('${TMP_BACKUP}')
      .then(() => { db.close(); process.exit(0); })
      .catch((err) => { console.error(err); process.exit(1); });
  "
fi

# 使用 gzip 最高压缩比压缩备份文件，同时删除未压缩临时文件
gzip -9 -f "${TMP_BACKUP}"

# 清理超过 KEEP_DAYS 天的历史备份文件
DELETED_COUNT="$(find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'xp-blog-*.db.gz' -mtime +"${KEEP_DAYS}" -print -delete | wc -l)"

BACKUP_SIZE="$(du -h "${FINAL_ARCHIVE}" | cut -f1)"
echo "[$(date -Is)] 备份完成: ${FINAL_ARCHIVE} (${BACKUP_SIZE})，已清理过期备份 ${DELETED_COUNT} 份"
