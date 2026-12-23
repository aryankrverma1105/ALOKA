import { inferLightingPresetFromCategory, type LightingPresetKey } from '@aloka/shared';
import type { LightingPresetConfig } from './types';

export const LIGHTING_PRESETS: Record<Exclude<LightingPresetKey, 'AUTO'>, LightingPresetConfig> = {
  TABLE_LAMP: { key: 'TABLE_LAMP', label: 'Table Lamp', defaultFocalY: 42, ambientVignetteStrength: 0.42, coreGlowStrength: 0.56, poolScaleX: 1.0, poolScaleY: 0.85, poolOffsetY: 18, upwashOpacity: 0.14 },
  FLOOR_LAMP: { key: 'FLOOR_LAMP', label: 'Floor Lamp', defaultFocalY: 34, ambientVignetteStrength: 0.36, coreGlowStrength: 0.58, poolScaleX: 1.35, poolScaleY: 1.35, poolOffsetY: 22, upwashOpacity: 0.25 },
  PENDANT_LIGHT: { key: 'PENDANT_LIGHT', label: 'Pendant Light', defaultFocalY: 36, ambientVignetteStrength: 0.46, coreGlowStrength: 0.62, poolScaleX: 0.95, poolScaleY: 1.45, poolOffsetY: 28, upwashOpacity: 0.08 },
  WALL_LIGHT: { key: 'WALL_LIGHT', label: 'Wall Light', defaultFocalY: 46, ambientVignetteStrength: 0.44, coreGlowStrength: 0.54, poolScaleX: 1.15, poolScaleY: 1.35, poolOffsetY: 0, upwashOpacity: 0.42 },
  CEILING_LIGHT: { key: 'CEILING_LIGHT', label: 'Ceiling Light', defaultFocalY: 24, ambientVignetteStrength: 0.28, coreGlowStrength: 0.5, poolScaleX: 1.55, poolScaleY: 1.45, poolOffsetY: 20, upwashOpacity: 0.18 },
  OUTDOOR_LIGHT: { key: 'OUTDOOR_LIGHT', label: 'Outdoor Light', defaultFocalY: 44, ambientVignetteStrength: 0.64, coreGlowStrength: 0.62, poolScaleX: 0.85, poolScaleY: 1.1, poolOffsetY: 20, upwashOpacity: 0.1 },
};

export function resolveLightingPreset(preset?: string | null, categoryHint?: string | null): LightingPresetConfig {
  if (preset && preset !== 'AUTO' && preset in LIGHTING_PRESETS) {
    return LIGHTING_PRESETS[preset as Exclude<LightingPresetKey, 'AUTO'>];
  }
  return LIGHTING_PRESETS[inferLightingPresetFromCategory(categoryHint)];
}
