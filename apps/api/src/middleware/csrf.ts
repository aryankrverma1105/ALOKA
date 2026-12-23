import type { Request, Response, NextFunction } from 'express';
import { CSRF_COOKIE_NAME } from './auth.js';
import { AppError } from '../utils/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PREFIXES = [
  '/api/v1/shopify-webhooks',
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/csrf',
  '/api/v1/shopify/cart',
];

/**
 * Double-submit cookie CSRF protection for cookie-authenticated state-changing requests.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (EXEMPT_PREFIXES.some((prefix) => req.originalUrl.startsWith(prefix))) return next();

  // Bearer token API clients without session cookies are not vulnerable to browser CSRF
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ') && !req.cookies?.aloka_access_token) {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || typeof headerToken !== 'string' || cookieToken !== headerToken) {
    return next(AppError.forbidden('Invalid or missing CSRF token', 'CSRF_INVALID'));
  }

  next();
}
