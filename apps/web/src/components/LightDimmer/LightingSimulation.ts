import type { LightingPresetConfig } from './types';

function clamp(v: number, min: number, max: number): number { return Math.min(max, Math.max(min, v)); }
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

export function computeLightingFrame(params: {
  progress: number;
  preset: LightingPresetConfig;
  intensity: number;
  glowRadius: number;
  glowWarmth: number;
  focalX: number;
  focalY: number;
}) {
  const p = clamp(params.progress, 0, 1);
  const intensityFactor = clamp(params.intensity / 75, 0.25, 1.35);
  const radiusFactor = clamp(params.glowRadius / 55, 0.45, 1.75);
  const warmthT = clamp(params.glowWarmth / 100, 0, 1);

  const gCore = Math.round(lerp(244, 212, warmthT));
  const bCore = Math.round(lerp(220, 140, warmthT));
  const rHalo = Math.round(lerp(250, 236, warmthT));
  const gHalo = Math.round(lerp(215, 162, warmthT));
  const bHalo = Math.round(lerp(168, 66, warmthT));

  const fx = clamp(params.focalX, 5, 95);
  const fy = clamp(params.focalY, 5, 95);
  const poolY = clamp(fy + params.preset.poolOffsetY, 5, 96);

  const brightness = 1 - p * 0.14 * (params.preset.ambientVignetteStrength / 0.45);
  const contrast = 1 + p * 0.06;
  const imageFilter = `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)})`;

  const innerClear = Math.round(22 * radiusFactor);
  const outerStop = Math.round(78 * Math.min(1.2, radiusFactor));
  const ambientOpacity = clamp(p * params.preset.ambientVignetteStrength, 0, 0.72);
  const ambientBackground = `radial-gradient(ellipse ${Math.round(52 * params.preset.poolScaleX * radiusFactor)}% ${Math.round(52 * params.preset.poolScaleY * radiusFactor)}% at ${fx}% ${fy}%, rgba(20, 17, 14, 0) ${innerClear}%, rgba(20, 17, 14, 0.35) ${outerStop}%, rgba(14, 11, 9, 0.92) 100%)`;

  const coreRadius = Math.round(28 * radiusFactor);
  const coreOpacity = clamp(p * params.preset.coreGlowStrength * intensityFactor, 0, 0.78);
  const coreBackground = `radial-gradient(circle ${coreRadius}% at ${fx}% ${fy}%, rgba(255, ${gCore}, ${bCore}, 0.92) 0%, rgba(${rHalo}, ${gHalo}, ${bHalo}, 0.42) 44%, rgba(${rHalo}, ${gHalo}, ${bHalo}, 0) 100%)`;

  const poolRx = Math.round(42 * params.preset.poolScaleX * radiusFactor);
  const poolRy = Math.round(38 * params.preset.poolScaleY * radiusFactor);
  const poolOpacity = clamp(p * (0.36 + params.preset.upwashOpacity * 0.45) * intensityFactor, 0, 0.65);
  const poolBackground = `radial-gradient(ellipse ${poolRx}% ${poolRy}% at ${fx}% ${poolY}%, rgba(${rHalo}, ${gHalo}, ${bHalo}, 0.72) 0%, rgba(${rHalo}, ${gHalo}, ${bHalo}, 0.22) 55%, rgba(${rHalo}, ${gHalo}, ${bHalo}, 0) 100%)`;

  return { imageFilter, ambientOpacity, ambientBackground, coreOpacity, coreBackground, poolOpacity, poolBackground };
}
