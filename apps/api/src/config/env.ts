import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  APP_NAME: z.string().default('ALOKA'),
  API_PREFIX: z.string().default('/api/v1'),
  LOG_LEVEL: z.string().default('info'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  DATABASE_URL: z.string().min(1).default('postgresql://aloka:aloka_local_dev_password@localhost:5432/aloka_erp?schema=public'),

  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_replace_in_production_32ch'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_replace_in_production_32ch'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN_DAYS: z.coerce.number().int().min(1).default(7),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().optional(),
  CSRF_SECRET: z.string().min(16).default('dev_csrf_secret_replace_in_production_32ch'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  COMMERCE_PROVIDER: z.enum(['auto', 'shopify', 'local']).optional().default('auto'),
  SHOPIFY_STORE_DOMAIN: z.string().optional().default(''),
  SHOPIFY_STOREFRONT_ACCESS_TOKEN: z.string().optional().default(''),
  SHOPIFY_ADMIN_ACCESS_TOKEN: z.string().optional().default(''),
  /** Alias supported for compatibility with earlier ALOKA setups (same Admin shpat_ token). */
  SHOPIFY_API: z.string().optional().default(''),
  /** New Shopify Dev Dashboard Client Credentials Grant (auto-exchanges for Admin access token). */
  SHOPIFY_CLIENT_ID: z.string().optional().default(''),
  SHOPIFY_CLIENT_SECRET: z.string().optional().default(''),
  SHOPIFY_API_VERSION: z.string().optional().default('2025-01'),
  SHOPIFY_WEBHOOK_SECRET: z.string().optional().default(''),
  SHOPIFY_INVENTORY_SYNC_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SHOPIFY_DEFAULT_LOCATION_ID: z.string().optional().default(''),
  SHOPIFY_LOCATION_ID: z.string().optional().default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_UPLOAD_FOLDER: z.string().optional().default('aloka'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('ALOKA Lighting <studio@aloka.in>'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const getShopifyAdminToken = (): string =>
  (env.SHOPIFY_ADMIN_ACCESS_TOKEN || env.SHOPIFY_API || '').trim();

export const normalizeShopifyDomain = (raw?: string): string =>
  (raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

export const hasShopifyClientCredentials = (): boolean =>
  Boolean(env.SHOPIFY_CLIENT_ID.trim() && env.SHOPIFY_CLIENT_SECRET.trim());

export const isShopifyStorefrontConfigured = (): boolean =>
  Boolean(
    normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN) &&
      (env.SHOPIFY_STOREFRONT_ACCESS_TOKEN.trim() || getShopifyAdminToken() || hasShopifyClientCredentials())
  );

export const isShopifyAdminConfigured = (): boolean =>
  Boolean(normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN) && (getShopifyAdminToken() || hasShopifyClientCredentials()));

export const isCloudinaryConfigured = (): boolean =>
  Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

export const isSmtpConfigured = (): boolean =>
  Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
