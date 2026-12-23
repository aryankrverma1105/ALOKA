import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Sun, Moon } from 'lucide-react';
import { cn } from '../lib/api';
import { resolveLightingPreset } from './LightDimmer/lightingPresets';
import { computeLightingFrame } from './LightDimmer/LightingSimulation';
import type { UniversalLightingSettings } from './LightDimmer/types';

export interface LightDimmerProps {
  dayImage: string;
  nightImage?: string | null;
  dayAlt?: string;
  nightAlt?: string;
  dayFocalPoint?: { x: number; y: number };
  nightFocalPoint?: { x: number; y: number };
  lighting?: UniversalLightingSettings;
  min?: number;
  max?: number;
  initial?: number;
  step?: number;
  label?: string;
  className?: string;
  onChange?: (value: number) => void;
}

/**
 * ALOKA Interactive Lighting Dimmer — exact visual port of the glassmorphic pill dimmer
 * from E:\Lighting Website Chatgpt, supporting BOTH:
 * - Mode B: Pixel-aligned daylight ↔ illuminated night photo crossfade
 * - Mode A: Automatic CSS radial lighting simulation with 6 luminaire presets
 */
export function LightDimmer({
  dayImage,
  nightImage = null,
  dayAlt = 'Room illuminated by natural daylight',
  nightAlt = 'Same room illuminated by ALOKA luminaire at night',
  dayFocalPoint = { x: 50, y: 50 },
  nightFocalPoint = { x: 50, y: 50 },
  lighting,
  min = 100,
  max = 2000,
  initial = 100,
  step = 1,
  label = 'Room lighting',
  className,
  onChange,
}: LightDimmerProps) {
  const clampedInitial = Math.min(max, Math.max(min, initial));
  const [value, setValue] = useState(clampedInitial);
  const [nightFailed, setNightFailed] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const pendingValRef = useRef<number | null>(null);

  const useAiMode = Boolean(nightImage && !nightFailed);
  const preset = resolveLightingPreset(lighting?.preset);
  const focalX = lighting?.focal?.x ?? dayFocalPoint.x;
  const focalY = lighting?.focal?.y ?? dayFocalPoint.y;

  const commitValue = useCallback(
    (raw: number) => {
      const snapped = Math.round((raw - min) / step) * step + min;
      const clamped = Math.min(max, Math.max(min, snapped));
      pendingValRef.current = clamped;
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (pendingValRef.current !== null) {
            setValue(pendingValRef.current);
            onChange?.(pendingValRef.current);
          }
        });
      }
    },
    [min, max, step, onChange]
  );

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  const progress = max > min ? (value - min) / (max - min) : 0;
  const simFrame = !useAiMode
    ? computeLightingFrame({
        progress,
        preset,
        intensity: lighting?.intensity ?? 75,
        glowRadius: lighting?.glowRadius ?? 55,
        glowWarmth: lighting?.glowWarmth ?? 65,
        focalX,
        focalY,
      })
    : null;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      commitValue(min + ratio * (max - min));
    },
    [commitValue, min, max]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // already released
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const stepSize = e.shiftKey ? 100 : Math.max(step, 20);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitValue(value + stepSize);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue(value - stepSize);
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      commitValue(value + 200);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      commitValue(value - 200);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitValue(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitValue(max);
    }
  };

  const modeLabel = useAiMode ? 'Illuminated Preview' : 'Simulated Light';

  return (
    <div className={cn('relative w-full select-none', className)}>
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[2px] bg-[var(--paper-2)]">
        {/* Base Daylight Layer */}
        <img
          src={dayImage}
          alt={dayAlt}
          className="absolute inset-0 h-full w-full object-cover"
          style={{
            objectPosition: `${dayFocalPoint.x}% ${dayFocalPoint.y}%`,
            filter: simFrame?.imageFilter,
          }}
          draggable={false}
        />

        {/* Mode B: Crossfaded Illuminated Night Image */}
        {useAiMode && nightImage ? (
          <img
            src={nightImage}
            alt={nightAlt}
            onError={() => setNightFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover will-change-[opacity]"
            style={{
              opacity: progress,
              objectPosition: `${nightFocalPoint.x}% ${nightFocalPoint.y}%`,
            }}
            draggable={false}
          />
        ) : simFrame ? (
          /* Mode A: Automatic CSS Lighting Simulation */
          <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: simFrame.ambientBackground, opacity: simFrame.ambientOpacity }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: simFrame.poolBackground, opacity: simFrame.poolOpacity, mixBlendMode: 'soft-light' }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: simFrame.coreBackground, opacity: simFrame.coreOpacity, mixBlendMode: 'screen' }} />
          </>
        ) : null}

        {/* Subtle Top-Left Mode Badge */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-[var(--night)]/65 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[var(--paper)]/90 backdrop-blur-sm">
          {modeLabel}
        </span>

        {/* Floating Glassmorphic Pill Dimmer Control */}
        <div
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/35 bg-white/25 px-4 shadow-[0_12px_36px_rgba(20,17,14,0.22)] backdrop-blur-md md:bottom-5 md:gap-4 md:px-5"
          style={{ width: 'min(520px, calc(100% - 28px))', height: '52px' }}
        >
          <button
            type="button"
            onClick={() => commitValue(min)}
            aria-label="Set to full daylight"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/90 hover:text-white"
          >
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-orientation="horizontal"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={`${Math.round(progress * 100)}% evening illumination (${value})`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            className="group/slider relative flex min-h-[44px] flex-1 cursor-pointer touch-none items-center rounded-full outline-none focus-visible:outline-none"
          >
            <div className="relative h-1 w-full overflow-visible rounded-full bg-white/35">
              <div
                className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-[var(--glow)] will-change-transform"
                style={{ transform: `scaleX(${progress})` }}
              />
              <div
                className="absolute top-1/2 -ml-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.28)] transition-transform duration-150 hover:scale-105 group-focus-visible/slider:ring-4 group-focus-visible/slider:ring-white/50"
                style={{ left: `${progress * 100}%` }}
              >
                <span className="h-2 w-2 rounded-full bg-[var(--glow)]" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => commitValue(max)}
            aria-label="Set to full nighttime"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/90 hover:text-white"
          >
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
