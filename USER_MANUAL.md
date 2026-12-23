# ALOKA — Complete Step-by-Step User Manual (From Setup to Production & Fulfillment)

This manual explains **every single step** to run, manufacture, inspect, sell, monitor, and maintain the **ALOKA** platform in plain, simple language.

---

## 1. Quick Access URLs & Default Local Login

| Portal | URL | Purpose |
| --- | --- | --- |
| **Customer Storefront** | `http://localhost:5173` | Browse lighting, use Day/Night `LightDimmer`, add to bag, checkout via Shopify |
| **Admin Portal** | `http://localhost:5173/admin` | Full control of Shopify, catalog, manufacturing ERP, users/admins, logs & reports |
| **Staff ERP Portal** | `http://localhost:5173/staff` | Shop-floor workspace for supervisors, QC inspectors, and inventory staff |
| **Backend API** | `http://localhost:5000` | Node.js/Express REST API (not a webpage) |
| **API Health Check** | `http://localhost:5000/api/v1/health` | Verifies API and PostgreSQL database connectivity |
| **API Documentation** | `http://localhost:5000/api/v1/openapi.json` | OpenAPI 3.1 machine-readable spec |

- **Local Admin Login**: `admin@aloka.in` / `Admin@123` *(change immediately in production!)*
- **Sample Staff Logins** *(password: `AlokaTemp#2026!`)*:
  - `manufacturing@aloka.in` (Manufacturing Manager)
  - `supervisor@aloka.in` (Production Supervisor)
  - `quality@aloka.in` (Quality Inspector)
  - `inventory@aloka.in` (Inventory Manager)

---

## 2. Starting & Stopping the Platform on Windows

### Daily Start
1. Open **Docker Desktop** and wait until the bottom-left says **`Engine running`**.
2. Open a terminal inside `d:\Lighting Gantri` and run:
   ```powershell
   docker compose up -d
   npm run dev
   ```
   *(First time only, run `powershell -ExecutionPolicy Bypass -File "d:\Lighting Gantri\scripts\start-aloka-db.ps1"` to pull PostgreSQL, apply migrations, and seed data.)*

### Verify Everything Is Running
- Open `http://localhost:5000/api/v1/health` — confirm `"database": "connected"`.
- Open `http://localhost:5173` — confirm the storefront loads.

---

## 3. How ALOKA Connects to Shopify (Simple Overview)

Think of **Shopify** as your **Cash Register & Store Counter**, and **ALOKA PostgreSQL** as your **Factory & Operations Brain**.

```text
Customer Browser (localhost:5173)
        │
        ▼
ALOKA Backend API (localhost:5000)   ◄── Keeps ALL secret keys safe
   │                           │
   ├──► Shopify Admin API      └──► Shopify Storefront API
   │    (Client ID + Secret)         (My Store Headless token)
   │    Syncs products, orders,      Powers Cart & Hosted Checkout
   │    locations & stock
   │
   ▼
PostgreSQL Factory Database (Docker)
   BOM, raw materials, work orders, QC, finished goods, users, logs
```

### Connected Store Details
- **Domain**: `jdgubt-2z.myshopify.com` (`My Store`, Currency: INR)
- **Dev Dashboard App**: `ALOKA Platform` (App ID `463355019265`) — uses `SHOPIFY_CLIENT_ID` + `SHOPIFY_CLIENT_SECRET` in `apps/api/.env` (the backend exchanges them for short-lived Admin tokens automatically).
- **Headless Channel**: `My Store Headless` — uses `SHOPIFY_STOREFRONT_ACCESS_TOKEN` in `apps/api/.env` with the `Shopify-Storefront-Private-Token` header.
- **Default Shopify Location**: `Road Number 6` (`gid://shopify/Location/86775496797`).

---

## 4. End-to-End Manufacturing Flow (Raw Material → Ready for Sale)

Follow these exact steps for every lighting batch:

### Step 1: Set Up Raw Materials
1. Go to **Admin → Raw Materials** (`/admin/raw-materials`).
2. Review all raw components (metal bodies, LED engines, drivers, opal glass, braided cable, packaging).
3. Watch for **Low Stock** alerts when available stock drops to or below the reorder level.

### Step 2: Manage Warehouses & Stock Movements
1. Go to **Admin → Warehouses** (`/admin/warehouses`) to view factories (`WH-BLR-01`, `WH-MUM-01`) and storage bins.
2. Go to **Admin → Inventory & Ledger** (`/admin/inventory`).
3. Click **`Record Stock Movement`** to log **Receipt (+)** when supplier goods arrive, **Return (+)**, **Issue (-)**, **Wastage (-)**, or **Adjustments**.
   - **Safety Rule**: Negative inventory is strictly blocked by PostgreSQL transactions.
   - Every movement is recorded permanently in the **Recent Movement Ledger**.

### Step 3: Engineer & Approve the Bill of Materials (BOM)
1. Go to **Admin → Bills of Materials** (`/admin/bom`).
2. Each product lists its exact components, unit quantities, wastage %, labor cost, and overhead cost.
3. Click **`Approve for Production`** on a draft version to lock it as **`APPROVED`**.
   - **Safety Rule**: Only **`APPROVED`** BOM versions can be used to start a work order.

### Step 4: Create a Production Plan
1. Go to **Admin → Production Plans** (`/admin/production-plans`).
2. Plans automatically check raw material stock against the approved BOM and flag whether materials are **`Ready`** or have a **`Shortage`**.

### Step 5: Release & Execute a Work Order
1. Go to **Admin → Work Orders** (`/admin/work-orders`) — or **Staff → My Work Orders** (`/staff/work-orders`).
2. **Lifecycle**: `PLANNED` → **`Release to Floor`** (`RELEASED`) → **`Start / Resume`** (`IN_PROGRESS`) → optionally **`Pause`** (`ON_HOLD`).
3. Use **`Scheduling Board`** (`/admin/schedule`) to monitor work center load (`WC-FAB`, `WC-FIN`, `WC-ASM`, `WC-QC`) and capacity.
4. As finished units are assembled, click **`Log +1 Unit Output (→ QC)`**.
   - **Safety Rule #1**: Staff cannot exceed the authorized production quantity without manager approval.
   - **Safety Rule #2**: Produced units **never** go straight into sellable stock — they enter a **quarantined production batch** waiting for Quality Control!

### Step 6: Quality Control (QC) Inspection & Batch Approval
1. Go to **Admin → Quality Control** (`/admin/quality`) — or **Staff → Quality Inspections** (`/staff/quality`).
2. Complete the 5-point lighting inspection checklist:
   - Dielectric Hi-Pot Safety Test (1.5kV)
   - CCT & CRI Photometric Check
   - Surface Finish & Visual Inspection
   - Wiring & Strain Relief Continuity
   - Dimmer Flicker-Free Range Test
3. Choose the final batch disposition:
   - **`Approve & Release Batch` (`PASS`)**: Releases passed units into sellable **Finished Goods** inventory (and updates Shopify when `SHOPIFY_INVENTORY_SYNC_ENABLED=true`).
   - **`Mark Rework` (`REWORK`)**: Keeps batch quarantined for repair.
   - **`Reject Batch` (`FAIL`)**: Blocks defective units from ever entering Shopify or sellable inventory.

### Step 7: Verify Finished Goods & Shopify Inventory
1. Go to **Admin → Finished Goods** (`/admin/finished-goods`).
2. Check **On Hand**, **Reserved** (held for open Shopify orders), and **Available** (`On Hand − Reserved − Quarantine`).

---

## 5. Adding, Editing & Managing Products + Day/Night LightDimmer

### Option A: Add/Edit Products in ALOKA Admin
1. Go to **Admin → Products** (`/admin/products`).
2. Click **`+ Add Product`**:
   - Enter Title, Category, SKU, Finish, Price (₹), and Description.
   - **Drag & drop** your Primary / Daylight image onto the dashed box (JPG/PNG/WebP/AVIF, max 8 MB).
   - Optionally drag & drop a matching **Night Illuminated Image** (or leave empty!).
   - Click **`Create Product (Auto-Dimmer Enabled)`**.
3. Click **`Edit`** on any existing product row to update:
   - Title, Subtitle, Category, Description, SKU, Finish, Price (₹), Stock Qty
   - Technical specifications (Material, Dimensions, Designer, Wattage, Lumens, CCT, CRI, Lead Time, Warranty)
   - Drag & drop replacement Daylight/Night images
   - Toggles: Published, Featured, Enable `LightDimmer`
   - **`Archive Product`** to softly remove a product from the storefront.

### Automatic Day/Night `LightDimmer`
Every product gets the interactive slider **automatically**:
- **Single photo uploaded (`Auto Sim` mode)**: Applies a realistic category-matched warm glow simulation (Table Lamp, Floor Lamp, Pendant, Wall Sconce, Ceiling, Outdoor).
- **Day + Night photos uploaded (`Photo Pair` mode)**: Automatically crossfades cleanly between your two aligned photographs.
- You can also configure dimmer pairs anytime at **Admin → LightDimmer** (`/admin/dimmer`).

### Option B: Sync Products from Shopify (Live Checkout)
1. In **Shopify Admin → Products → Add product**, create your product with SKU and INR price.
2. Under **Publishing → Sales channels**, tick **`Headless`** (`My Store Headless`) and save.
3. In **ALOKA Admin → Connection & Sync** (`/admin/shopify`), click **`Test Connection`** then **`Sync Products Now`**.
4. Shopify-synced products lock their title/description/price inside ALOKA so Shopify remains the single source of truth, while allowing you to edit manufacturing specs, categories, and `LightDimmer` photos in ALOKA.

---

## 6. Processing Orders & Fulfillment

1. A customer adds a luminaire to their bag on `http://localhost:5173` and clicks **`Proceed to Shopify Checkout`**.
2. Payment and taxes are processed securely by **Shopify**.
3. Shopify sends an HMAC-signed webhook to `/api/v1/shopify-webhooks/orders-create`.
4. ALOKA verifies the signature, records the order in **Admin → Shopify Orders** (`/admin/orders`), reserves approved finished goods stock, and creates a **`manufacturing_demand`** record if stock is short.
5. Cancelled orders automatically release active stock reservations back to available inventory.

---

## 7. Managing Users, Creating Admins & Controlling Access

1. Go to **Admin → Users & Admins** (`/admin/users`).
2. Click **`+ Create Account`** and choose:
   - **`ADMIN`**: Full platform access (Shopify, ERP, Users, Security Logs, Settings).
   - **`STAFF`**: Select employee code, department, and one of the 8 system roles (`Order Manager`, `Inventory Manager`, `Manufacturing Manager`, `Production Supervisor`, `Quality Inspector`, `Warehouse Operator`, `Content Editor`, `Customer Support`).
   - **`CUSTOMER`**: Storefront customer account.
3. Tick **"Force user to change password on first login"** for temporary passwords.
4. Click **`Edit`** on any user to update details, change roles, or **deactivate** (disabling signs the user out everywhere immediately).
5. Click the **Key icon** to **Reset Password** for any account (revokes all existing login sessions immediately).
6. Review permission matrices at **Admin → Roles & Permissions** (`/admin/roles`).
   - **Safety Rules**: Admins cannot deactivate or demote themselves, and the last active Admin account cannot be disabled.

---

## 8. Monitoring Who Is Logged In & Activity Audit Logs

Go to **Admin → Sessions & Activity Log** (`/admin/audit-logs`):

### Tab 1: `Activity & Audit Trail`
Shows a permanent chronological record of every action across the platform:
- **Date & Time** (with seconds)
- **Who** (Name, email, and role: `ADMIN` / `STAFF` / `CUSTOMER`)
- **Action** (color-coded badges: `USER_LOGIN`, `USER_LOGIN_FAILED`, `USER_LOGOUT`, `SESSION_REVOKED`, `ADMIN_ACCOUNT_CREATED`, `STAFF_ACCOUNT_CREATED`, `USER_PASSWORD_RESET`, `PRODUCT_CREATED`, `PRODUCT_UPDATED`, `INVENTORY_RECEIPT`, `WORK_ORDER_OUTPUT_RECORDED`, `QUALITY_BATCH_PASS`, etc.)
- **Entity & Details** (what changed)
- **IP Address** & **Device / Browser / OS** (e.g., `Chrome · Windows (Desktop)`)
- Search by email/IP/action/entity, or filter by exact action type.

### Tab 2: `Who Is Logged In`
Shows all currently active login sessions:
- User name, email, and role
- Client **IP address**
- **Browser / OS / Device**
- Login timestamp and session status (`Online` / `Signed Out`)
- Click **`Force Logout`** to immediately kick out any suspicious or stale session!
- Tick **"Show signed-out / revoked history"** to review past sessions.

---

## 9. Pushing Updates to GitHub & Production Deployment

### Safe Local → GitHub Workflow
```powershell
git status                      # Confirm .env and node_modules are NOT staged!
git add .
git commit -m "Describe update"
git push origin main
```

### Safe Google Cloud VM Deployment & Updates
- **First-time setup**: See `DEPLOYMENT.md` (`scripts/deploy.sh` + `scripts/nginx-aloka.conf` + `scripts/ecosystem.config.cjs`).
- **Routine updates**: SSH into your VM and run:
  ```bash
  cd /var/www/aloka
  bash scripts/update.sh main
  ```
  This automatically backs up PostgreSQL first, pulls code, runs non-destructive migrations, rebuilds, reloads PM2, and verifies `/api/v1/health`.
- **Database backups & recovery**: See `BACKUP_RESTORE.md` (`scripts/backup-db.sh` & `scripts/restore-db.sh`).

---

## 10. Troubleshooting Quick Reference

| Issue | Fix |
| --- | --- |
| `localhost:5173` won't open | Run `npm run dev` inside `d:\Lighting Gantri`. |
| `localhost:5000` shows JSON links | Normal — port `5000` is the API. Use `http://localhost:5173` for the site. |
| API says `database: unreachable` | Open **Docker Desktop**, wait for **`Engine running`**, then run `docker compose up -d`. |
| Admin password rejected | Make sure passwords containing `#` are wrapped in quotes in `.env` (e.g. `SEED_ADMIN_PASSWORD="Admin@123"`). |
| Shopify Storefront returns `0` products | In Shopify Admin, edit each product and enable **Publishing → `Headless` (`My Store Headless`)**. |
| Need to change Shopify credentials | Update `apps/api/.env` (never commit `.env` to GitHub!) and restart `npm run dev`. |
