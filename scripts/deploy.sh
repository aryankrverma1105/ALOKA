#!/usr/bin/env bash
set -euo pipefail

# ALOKA Initial Ubuntu VM Deployment Script (Google Cloud Compute Engine)
# Run manually on the VM ONLY after reviewing environment secrets.

APP_DIR="/var/www/aloka"
echo "=== ALOKA VM Deployment ==="

if [ ! -f "$APP_DIR/.env" ]; then
  echo "ERROR: Missing $APP_DIR/.env — copy .env.example and configure production secrets first."
  exit 1
fi

cd "$APP_DIR"
npm ci
npm run build:shared
npm run db:generate --workspace=@aloka/api
npm run db:migrate:deploy --workspace=@aloka/api
npm run build:api
npm run build:web

echo "Starting/reloading PM2 backend..."
pm2 startOrReload scripts/ecosystem.config.cjs --env production
pm2 save

echo "Verifying API health..."
curl -sf http://127.0.0.1:5000/api/v1/health | head -c 300
echo ""
echo "✅ ALOKA deployment completed."
