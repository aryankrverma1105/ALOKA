# SECURITY.md — Security Controls

- **Authentication**: HTTP-only JWT access cookies (`15m`) + rotating opaque refresh tokens (`7d`) stored as SHA-256 hashes in `refresh_sessions` with family-based reuse detection.
- **Passwords**: `bcrypt` with configurable rounds (`BCRYPT_ROUNDS=12`).
- **CSRF**: Double-submit cookie (`aloka_csrf_token` + `X-CSRF-Token` header) on cookie-authenticated mutations.
- **API Hardening**: Helmet security headers, strict CORS allowlist, express-rate-limit (stricter on auth endpoints), Zod input validation on every write route.
- **Webhook Integrity**: Raw-body HMAC SHA-256 timing-safe verification (`crypto.timingSafeEqual`).
- **Secrets Isolation**: Shopify Admin tokens and Cloudinary API secrets remain strictly server-side.
- **Audit Logging**: Sensitive mutations write to `audit_logs`.
