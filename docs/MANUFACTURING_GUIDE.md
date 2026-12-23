# MANUFACTURING_GUIDE.md — End-to-End Manufacturing ERP

ALOKA's ERP models the complete Bengaluru lighting factory lifecycle:

1. **Raw Materials** → Receive vendor lots into `WH-BLR-01` via stock ledger transactions.
2. **Bill of Materials (BOM)** → Engineer versioned component recipes and approve v1.0 for production.
3. **Production Plan** → Check material readiness & shortages automatically from approved BOM.
4. **Work Order** → Release to shop floor (`WC-FAB`, `WC-FIN`, `WC-ASM`, `WC-QC`).
5. **Production Execution** → Staff start/pause work, record material consumption + wastage, and log output.
6. **Batch Quarantine & QC** → Output enters a pending `production_batches` record with a 5-point lighting inspection checklist.
7. **Release to Sellable Stock** → Only QC-approved passed units increase sellable Finished Goods stock and optionally reconcile to Shopify.
