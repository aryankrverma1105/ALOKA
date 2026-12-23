# QUALITY_GUIDE.md — Batch Quality Protection

Every unit produced enters a quarantined `production_batches` record (`releasedToStock = false`) alongside an auto-generated `quality_inspections` checklist covering:
1. Dielectric Hi-Pot Safety Test (1.5kV)
2. CCT & CRI Photometric Check
3. Surface Finish & Visual Inspection
4. Wiring & Strain Relief Continuity
5. Dimmer Flicker-Free Range Test

Defects are logged in `quality_defects`. Only when an authorized inspector with `quality.approve` marks a batch `PASS` does `passedQuantity` release into sellable finished goods inventory.
