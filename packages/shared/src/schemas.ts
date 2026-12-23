import { z } from 'zod';

export const uuidSchema = z.string().uuid();

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  sortBy: z.string().trim().max(64).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const dimmerConfigSchema = z.object({
  enabled: z.boolean().default(true),
  dayImageUrl: z.string().url().or(z.string().startsWith('/')).nullable().optional(),
  dayImagePublicId: z.string().max(255).nullable().optional(),
  dayAltText: z.string().max(255).nullable().optional(),
  dayFocalPoint: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    })
    .optional(),
  nightImageUrl: z.string().url().or(z.string().startsWith('/')).nullable().optional(),
  nightImagePublicId: z.string().max(255).nullable().optional(),
  nightAltText: z.string().max(255).nullable().optional(),
  nightFocalPoint: z
    .object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    })
    .optional(),
  minVal: z.number().int().min(0).default(100),
  maxVal: z.number().int().min(100).default(2000),
  initialVal: z.number().int().default(100),
  step: z.number().int().min(1).default(1),
});

export const rawMaterialSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(180),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  unitId: z.string().uuid(),
  unitCostPaise: z.number().int().min(0),
  reorderLevel: z.number().min(0).default(0),
  preferredSupplier: z.string().max(200).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const bomItemInputSchema = z.object({
  rawMaterialId: z.string().uuid(),
  subBomId: z.string().uuid().nullable().optional(),
  quantity: z.number().positive(),
  unitId: z.string().uuid(),
  wastagePercent: z.number().min(0).max(100).default(0),
  notes: z.string().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const inventoryAdjustmentSchema = z.object({
  warehouseId: z.string().uuid(),
  locationId: z.string().uuid().nullable().optional(),
  itemType: z.enum(['RAW_MATERIAL', 'FINISHED_GOOD']),
  rawMaterialId: z.string().uuid().nullable().optional(),
  variantId: z.string().uuid().nullable().optional(),
  movementType: z.enum([
    'OPENING',
    'RECEIPT',
    'ISSUE',
    'RETURN',
    'ADJUSTMENT_IN',
    'ADJUSTMENT_OUT',
    'WASTAGE',
  ]),
  quantity: z.number().positive(),
  unitCostPaise: z.number().int().min(0).nullable().optional(),
  referenceType: z.string().max(64).nullable().optional(),
  referenceId: z.string().max(128).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});
