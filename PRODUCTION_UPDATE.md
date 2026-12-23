# PRODUCTION_UPDATE.md — Safe Git-Based Update Workflow

Follow this exact sequence whenever updating production after local Windows development:

1. **Modify locally** inside `d:\Lighting Gantri`.
2. **Test locally**: `npm run typecheck && npm run test`.
3. **Verify builds**: `npm run build`.
4. **Commit & push** to GitHub (never commit `.env` or secrets).
5. **SSH into the Google Cloud VM** and execute:
   ```bash
   cd /var/www/aloka
   bash scripts/update.sh main
   ```

What `scripts/update.sh` guarantees:
- Takes a compressed PostgreSQL backup **before** touching migrations.
- Uses `git pull --ff-only` and `npm ci`.
- Runs non-destructive `prisma migrate deploy` (never `migrate reset` or `db push --force-reset`).
- Rebuilds shared, API, and frontend bundles.
- Reloads PM2 and probes `GET /api/v1/health`.
- Preserves production `.env`, PostgreSQL data, orders, inventory history, manufacturing batches, and uploaded media.

## Rollback Instructions
1. Check out the previous known-good Git commit: `git checkout <prev-sha>`.
2. If a schema rollback is required, restore the pre-update backup via `bash scripts/restore-db.sh <backup-file>`.
3. Rebuild and run `pm2 reload aloka-api --update-env`.
