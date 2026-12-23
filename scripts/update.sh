#!/usr/bin/env bash
set -euo pipefail

# ALOKA Safe Git-Based Production Update Script
# Preserves production .env, PostgreSQL data, uploaded media, orders, and ERP history.

APP_DIR="/var/www/aloka"
BRANCH="${1:-main}"

cd "$APP_DIR"

echo "1. Backing up PostgreSQL before update..."
bash scripts/backup-db.sh

echo "2. Pulling latest code from origin/$BRANCH..."
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "3. Installing dependencies..."
npm ci

echo "4. Building shared package & generating Prisma client..."
npm run build:shared
npm run db:generate --workspace=@aloka/api

echo "5. Applying non-destructive Prisma migrations..."
npm run db:migrate:deploy --workspace=@aloka/api

echo "6. Rebuilding backend & frontend..."
npm run build:api
npm run build:web

echo "7. Reloading backend service (PM2)..."
pm2 reload aloka-api --update-env

echo "8. Health verification..."
sleep 2
curl -sf http://127.0.0.1:5000/api/v1/health
echo ""
echo "✅ Production update verified successfully."
