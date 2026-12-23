import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { categoriesRouter } from './modules/categories/categories.routes.js';
import { collectionsRouter } from './modules/collections/collections.routes.js';
import { shopifyRouter } from './modules/shopify/shopify.routes.js';
import { shopifyWebhooksRouter } from './modules/shopify-webhooks/shopify-webhooks.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';
import { rawMaterialsRouter } from './modules/raw-materials/raw-materials.routes.js';
import { warehousesRouter } from './modules/warehouses/warehouses.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { bomRouter } from './modules/bom/bom.routes.js';
import { manufacturingRouter } from './modules/manufacturing/manufacturing.routes.js';
import { productionRouter } from './modules/production/production.routes.js';
import { workOrdersRouter } from './modules/work-orders/work-orders.routes.js';
import { qualityRouter } from './modules/quality/quality.routes.js';
import { staffRouter } from './modules/staff/staff.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { permissionsRouter } from './modules/permissions/permissions.routes.js';
import { auditLogsRouter } from './modules/audit-logs/audit-logs.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { cmsRouter } from './modules/cms/cms.routes.js';
import { openApiSpec } from './modules/openapi.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https://cdn.shopify.com', 'https://*.myshopify.com'],
          mediaSrc: ["'self'", 'blob:', 'https://res.cloudinary.com'],
          connectSrc: ["'self'", 'https://*.myshopify.com', 'https://api.cloudinary.com'],
        },
      },
    })
  );

  const allowedOrigins = Array.from(
    new Set([
      ...env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
      env.FRONTEND_URL.trim().replace(/\/+$/, ''),
    ])
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  // Capture rawBody strictly for Shopify HMAC webhook verification
  app.use(
    express.json({
      limit: '12mb',
      verify: (req: express.Request, _res, buf) => {
        if (req.originalUrl.startsWith('/api/v1/shopify-webhooks')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('short'));
  }

  // Rate limiting
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'production' ? 300 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/v1', apiLimiter);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'production' ? 20 : 200,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again shortly.' } },
  });
  app.use('/api/v1/auth/login', authLimiter);
  app.use('/api/v1/auth/register', authLimiter);

  const webDistDir = path.resolve(process.cwd(), '../web/dist');
  const hasWebDist = fs.existsSync(webDistDir);

  // Friendly root endpoint (only when API runs standalone without built SPA)
  if (!hasWebDist) {
    app.get('/', (_req, res) => {
      res.status(200).json({
        success: true,
        data: {
          service: 'ALOKA API Server',
          storefront: env.FRONTEND_URL,
          health: '/api/v1/health',
          docs: '/api/v1/openapi.json',
        },
      });
    });
  }

  // Health Check
  app.get('/api/v1/health', async (_req, res) => {
    let database = 'disconnected';
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = 'connected';
    } catch {
      database = 'unreachable';
    }
    res.status(200).json({
      success: true,
      data: {
        service: 'ALOKA API',
        status: 'ok',
        database,
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  });

  app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiSpec));

  // CSRF check for cookie-authenticated mutations
  app.use('/api/v1', csrfProtection);

  // Modular Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/collections', collectionsRouter);
  app.use('/api/v1/shopify', shopifyRouter);
  app.use('/api/v1/shopify-webhooks', shopifyWebhooksRouter);
  app.use('/api/v1/media', mediaRouter);
  app.use('/api/v1/raw-materials', rawMaterialsRouter);
  app.use('/api/v1/warehouses', warehousesRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/bom', bomRouter);
  app.use('/api/v1/manufacturing', manufacturingRouter);
  app.use('/api/v1/production', productionRouter);
  app.use('/api/v1/work-orders', workOrdersRouter);
  app.use('/api/v1/quality', qualityRouter);
  app.use('/api/v1/staff', staffRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/permissions', permissionsRouter);
  app.use('/api/v1/audit-logs', auditLogsRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/cms', cmsRouter);

  // Serve drag-and-drop uploaded images & production React SPA build (single-container Coolify/cloud mode)
  const uploadsDir = path.resolve(process.cwd(), '../web/public/uploads');
  if (fs.existsSync(uploadsDir)) {
    app.use('/uploads', express.static(uploadsDir));
  }

  if (hasWebDist) {
    app.use(express.static(webDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(webDistDir, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
