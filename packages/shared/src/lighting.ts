import { z } from 'zod';

export const LIGHTING_PRESET_KEYS = [
  'AUTO',
  'TABLE_LAMP',
  'FLOOR_LAMP',
  'PENDANT_LIGHT',
  'WALL_LIGHT',
  'CEILING_LIGHT',
  'OUTDOOR_LIGHT',
] as const;

export type LightingPresetKey = (typeof LIGHTING_PRESET_KEYS)[number];

export function inferLightingPresetFromCategory(categorySlugOrName?: string | null): Exclude<LightingPresetKey, 'AUTO'> {
  const s = (categorySlugOrName || '').toLowerCase();
  if (s.includes('table') || s.includes('desk') || s.includes('portable') || s.includes('bedside')) {
    return 'TABLE_LAMP';
  }
  if (s.includes('floor') || s.includes('standing')) {
    return 'FLOOR_LAMP';
  }
  if (s.includes('pendant') || s.includes('chandelier') || s.includes('suspension')) {
    return 'PENDANT_LIGHT';
  }
  if (s.includes('wall') || s.includes('sconce')) {
    return 'WALL_LIGHT';
  }
  if (s.includes('ceiling') || s.includes('flush') || s.includes('plafond')) {
    return 'CEILING_LIGHT';
  }
  if (s.includes('outdoor') || s.includes('garden') || s.includes('bollard') || s.includes('terrace')) {
    return 'OUTDOOR_LIGHT';
  }
  return 'TABLE_LAMP';
}

export const updateProductLightingSchema = z.object({
  enabled: z.boolean().default(true),
  lightingPreset: z.enum(LIGHTING_PRESET_KEYS).default('AUTO'),
  intensity: z.number().int().min(10).max(100).default(75),
  glowRadius: z.number().int().min(15).max(100).default(55),
  glowWarmth: z.number().int().min(0).max(100).default(65),
  focalX: z.number().int().min(0).max(100).default(50),
  focalY: z.number().int().min(0).max(100).default(42),
  sourceImageId: z.string().uuid().optional(),
});

export type UpdateProductLightingInput = z.infer<typeof updateProductLightingSchema>;
