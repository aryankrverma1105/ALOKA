# PRODUCTION_GUIDE.md — Planning, Work Orders & Scheduling

- **Statuses**: `DRAFT` → `PLANNED` → `RELEASED` → `IN_PROGRESS` ↔ `ON_HOLD` → `COMPLETED` (or `CANCELLED`).
- **Over-production guard**: Staff cannot log output exceeding `authorizedQuantity` without an authorized manager adjustment (`EXCEEDS_AUTHORIZED_QUANTITY`).
- **Scheduling Board**: Groups active work orders by Work Center with capacity-per-day indicators and automated delay detection (`plannedEnd < now`).
