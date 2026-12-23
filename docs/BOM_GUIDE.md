# BOM_GUIDE.md — Multi-Level Bill of Materials

- Every manufactured luminaire maintains versioned BOM records (`DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `ARCHIVED`).
- Each line item specifies `rawMaterialId`, optional `subBomId` (for multi-level sub-assemblies), `quantity`, `unitId`, and `wastagePercent`.
- The backend **strictly blocks** creating work orders from non-approved BOM versions (`BOM_NOT_APPROVED`).
- Use `POST /api/v1/bom/versions/:versionId/calculate` to preview exact required material quantities, shortages, labor, overhead, and unit cost estimates in integer paise.
