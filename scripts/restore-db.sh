#!/usr/bin/env bash
set -euo pipefail

# ALOKA PostgreSQL Restore Script (Manual confirmation required!)
BACKUP_FILE="${1:-}"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: bash scripts/restore-db.sh /var/backups/aloka/aloka_erp_YYYYMMDD_HHMMSS.sql.gz"
  exit 1
fi

read -r -p "WARNING: This will restore $BACKUP_FILE into DATABASE_URL. Continue? [yes/NO] " confirm
if [ "$confirm" != "yes" ]; then
  echo "Aborted."
  exit 0
fi

gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL"
echo "✅ Database restored from $BACKUP_FILE"
