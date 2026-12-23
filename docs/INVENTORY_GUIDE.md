# INVENTORY_GUIDE.md — Inventory & Warehouse Operations

- **Multi-warehouse support**: Track balances per warehouse (`WH-BLR-01`, `WH-MUM-01`) and optional bin location.
- **No negative stock**: All decreasing movements (`ISSUE`, `ADJUSTMENT_OUT`, `WASTAGE`, `TRANSFER_OUT`, `ORDER_FULFILLMENT`) execute inside Prisma transactions and fail with HTTP 409 if on-hand stock would fall below zero.
- **Immutable ledger**: Every change writes a row to `inventory_movements` with `balanceAfter`, `referenceType`, `referenceId`, and `actorUserId`.
- **Available stock formula**: `available = onHand - reserved - quarantine`.
