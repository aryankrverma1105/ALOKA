# DEPLOYMENT.md — Google Cloud Compute Engine VM Deployment

ALOKA deploys to a single Ubuntu Compute Engine VM behind Nginx with Let's Encrypt HTTPS. **Never deploy automatically from local tooling.**

## Target Stack
- Ubuntu 22.04/24.04 LTS
- Nginx (TLS termination, SPA static hosting, `/api/` reverse proxy)
- Node.js 20 LTS + PM2
- PostgreSQL 16 (bound strictly to `127.0.0.1` — never exposed publicly)
- Future migration path: point `DATABASE_URL` to Google Cloud SQL (Private IP or Cloud SQL Auth Proxy)

## Initial Server Provisioning
1. Install Node.js 20, PM2, Nginx, Certbot, and PostgreSQL 16.
2. Create PostgreSQL user and database:
   ```sql
   CREATE USER aloka WITH PASSWORD 'strong-random-password';
   CREATE DATABASE aloka_erp OWNER aloka;
   ```
3. Verify `/etc/postgresql/16/main/postgresql.conf` has `listen_addresses = 'localhost'`.
4. Clone the repository into `/var/www/aloka`.
5. Create `/var/www/aloka/.env` with production secrets (`COOKIE_SECURE=true`, strong JWT/CSRF secrets, Shopify & Cloudinary keys).
6. Run the deployment script:
   ```bash
   bash /var/www/aloka/scripts/deploy.sh
   ```
7. Install Nginx config from `scripts/nginx-aloka.conf`, enable TLS with Certbot:
   ```bash
   sudo cp scripts/nginx-aloka.conf /etc/nginx/sites-available/aloka
   sudo ln -s /etc/nginx/sites-available/aloka /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d aloka.in -d www.aloka.in
   ```
