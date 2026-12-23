#!/usr/bin/env bash
set -euo pipefail

# ALOKA PostgreSQL Automated Backup Script
BACKUP_DIR="${BACKUP_DIR:-/var/backups/aloka}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/aloka_erp_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

if [ -z "${DATABASE_URL:-}" ] && [ -f /var/www/aloka/.env ]; then
  set -a
  source /var/www/aloka/.env
  set +a
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set."
  exit 1
fi

echo "Creating compressed backup: $BACKUP_FILE"
pg_dump "$DATABASE_URL" | gzip > "$BACKUP_FILE"

echo "Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "aloka_erp_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "✅ Backup created: $(du -h "$BACKUP_FILE" | cut -f1)"
