import type { LightingPresetKey } from '@aloka/shared';

export interface DimmerImageSource {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
}

export interface UniversalLightingSettings {
  enabled?: boolean;
  preset?: LightingPresetKey | string;
  intensity?: number;
  glowRadius?: number;
  glowWarmth?: number;
  focal?: { x: number; y: number };
}

export interface LightingPresetConfig {
  key: Exclude<LightingPresetKey, 'AUTO'>;
  label: string;
  defaultFocalY: number;
  ambientVignetteStrength: number;
  coreGlowStrength: number;
  poolScaleX: number;
  poolScaleY: number;
  poolOffsetY: number;
  upwashOpacity: number;
}
