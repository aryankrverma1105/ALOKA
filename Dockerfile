# ==============================================================================
# ALOKA Platform — Single-Container Production Dockerfile (Coolify / Cloud Ready)
# Serves BOTH the React 18 Storefront/Admin/Staff SPA and the Express + Prisma API
# on port 5000 (same-origin cookies, zero CORS headaches, auto-migrations on boot).
# ==============================================================================

FROM node:20-alpine AS builder

WORKDIR /app

# OpenSSL required by Prisma query engine on Alpine
RUN apk add --no-cache openssl

# Copy workspace manifests first for fast Docker layer caching
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

RUN npm ci

# Copy source code
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY apps/web ./apps/web

# Build shared -> generate Prisma client -> build API -> build React SPA
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build:shared \
 && npm run db:generate --workspace=@aloka/api \
 && npm run build:api \
 && npm run build:web

# Runtime stage (slim)
FROM node:20-alpine AS runner

WORKDIR /app
RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV PORT=5000

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY --from=builder /app/apps/web/public/uploads ./apps/web/public/uploads

RUN mkdir -p /app/apps/web/public/uploads

WORKDIR /app/apps/api

EXPOSE 5000

# Run non-destructive Prisma migrations before starting the server.
# Optional one-time seed when RUN_SEED=true is set in Coolify Environment Variables.
CMD ["sh", "-c", "npx prisma migrate deploy && (if [ \"$RUN_SEED\" = \"true\" ]; then npx tsx prisma/seed.ts; fi) && node dist/server.js"]
