export const USER_TYPES = ['ADMIN', 'STAFF', 'CUSTOMER'] as const;
export type UserType = (typeof USER_TYPES)[number];

export const WORK_ORDER_STATUSES = [
  'DRAFT',
  'PLANNED',
  'RELEASED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const BOM_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ARCHIVED'] as const;
export type BomStatus = (typeof BOM_STATUSES)[number];

export const PRODUCTION_PLAN_STATUSES = ['DRAFT', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type ProductionPlanStatus = (typeof PRODUCTION_PLAN_STATUSES)[number];

export const INVENTORY_MOVEMENT_TYPES = [
  'OPENING',
  'RECEIPT',
  'ISSUE',
  'RETURN',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
  'WASTAGE',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'PRODUCTION_OUTPUT',
  'RESERVATION',
  'RESERVATION_RELEASE',
  'ORDER_FULFILLMENT',
] as const;
export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

export const QUALITY_STATUSES = ['PENDING', 'PASS', 'FAIL', 'REWORK'] as const;
export type QualityStatus = (typeof QUALITY_STATUSES)[number];

export const SYNC_STATUSES = ['PENDING', 'SYNCED', 'FAILED', 'STALE'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

/**
 * Default placeholder labels for the preserved 6-category ALOKA structure.
 * Admin can edit exact names, slugs, descriptions, and imagery in /admin/categories.
 * Category count stays anchored to the six original ALOKA categories unless explicitly changed.
 */
export const DEFAULT_SIX_CATEGORIES = [
  { sortOrder: 1, name: 'Table Lamps', slug: 'table-lamps', code: 'CAT-01', description: 'Sculptural luminaires designed for bedside, console, and desk intimacy.' },
  { sortOrder: 2, name: 'Floor Lamps', slug: 'floor-lamps', code: 'CAT-02', description: 'Standing architectural pieces that anchor living and reading spaces.' },
  { sortOrder: 3, name: 'Pendant Lights', slug: 'pendant-lights', code: 'CAT-03', description: 'Suspended fixtures calibrated for dining tables, foyers, and double-height volumes.' },
  { sortOrder: 4, name: 'Wall Sconces', slug: 'wall-sconces', code: 'CAT-04', description: 'Quiet wall-mounted emitters that graze plaster, stone, and timber.' },
  { sortOrder: 5, name: 'Ceiling Lights', slug: 'ceiling-lights', code: 'CAT-05', description: 'Flush and semi-flush forms bringing diffused warmth to every room.' },
  { sortOrder: 6, name: 'Linear & Architectural', slug: 'linear-architectural', code: 'CAT-06', description: 'Precision architectural fixtures engineered for bespoke interior compositions.' },
] as const;

export const LIGHT_DIMMER_DEFAULTS = {
  MIN: 100,
  MAX: 2000,
  INITIAL: 100,
  STEP: 1,
} as const;

export function formatINRFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}
