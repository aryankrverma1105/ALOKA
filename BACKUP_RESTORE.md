# BACKUP_RESTORE.md — PostgreSQL Backup & Recovery

## Automated Backups
Use `scripts/backup-db.sh` via cron (recommended daily at 02:30 UTC):

```cron
30 2 * * * /bin/bash /var/www/aloka/scripts/backup-db.sh >> /var/log/aloka-backup.log 2>&1
```

Backups are stored compressed in `/var/backups/aloka/` with automatic 14-day retention pruning. Copy encrypted snapshots off-VM to Google Cloud Storage (`gsutil cp` / `gcloud storage cp`) for disaster recovery.

## Manual Restore
Restoring overwrites target database tables. Always verify the backup filename and run on a staging database first when testing recovery:

```bash
export DATABASE_URL="postgresql://aloka:***@127.0.0.1:5432/aloka_erp"
bash scripts/restore-db.sh /var/backups/aloka/aloka_erp_20261221_023000.sql.gz
```
