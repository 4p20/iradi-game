import { useCallback, useRef } from 'react';
import type React from 'react';

interface TactileSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue: (val: number) => string;
  onChange: (nextVal: number) => void;
  onStepTick?: () => void;
  accent?: 'gold' | 'emerald' | 'crimson' | 'sky' | 'amber' | 'violet';
  hint?: string;
  tickCount?: number;
  disabled?: boolean;
}

const ACCENT_STYLES = {
  gold: {
    track: 'bg-[#E2B75B]',
    thumbRing: 'border-[#E2B75B] bg-[#18181B]',
    valueText: 'text-[#F3D58D]',
  },
  emerald: {
    track: 'bg-emerald-500',
    thumbRing: 'border-emerald-400 bg-[#18181B]',
    valueText: 'text-emerald-400',
  },
  crimson: {
    track: 'bg-red-500',
    thumbRing: 'border-red-400 bg-[#18181B]',
    valueText: 'text-red-400',
  },
  sky: {
    track: 'bg-sky-400',
    thumbRing: 'border-sky-400 bg-[#18181B]',
    valueText: 'text-sky-300',
  },
  amber: {
    track: 'bg-amber-400',
    thumbRing: 'border-amber-400 bg-[#18181B]',
    valueText: 'text-amber-300',
  },
  violet: {
    track: 'bg-violet-400',
    thumbRing: 'border-violet-400 bg-[#18181B]',
    valueText: 'text-violet-300',
  },
};

export function TactileSlider({
  label,
  value,
  min,
  max,
  step = 1,
  formatValue,
  onChange,
  onStepTick,
  accent = 'gold',
  hint,
  tickCount = 9,
  disabled = false,
}: TactileSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<number>(value);

  const safeSpan = Math.max(step, max - min);
  const clampedValue = Math.min(max, Math.max(min, value));
  const pct = max <= min ? 0 : ((clampedValue - min) / (max - min)) * 100;
  const style = ACCENT_STYLES[accent];

  const snapValue = useCallback(
    (rawRatio: number): number => {
      const ratio = Math.min(1, Math.max(0, rawRatio));
      const raw = min + ratio * (max - min);
      const stepped = Math.round((raw - min) / step) * step + min;
      // Preserve clean float precision for decimal steps like 0.01
      const decimals = step < 1 ? 4 : 0;
      const rounded = Number(stepped.toFixed(decimals));
      return Math.min(max, Math.max(min, rounded));
    },
    [max, min, step]
  );

  const updateFromClientX = useCallback(
    (clientX: number) => {
      if (disabled || max <= min) return;
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;

      const isRtl = window.getComputedStyle(el).direction === 'rtl';
      const ratio = isRtl ? (rect.right - clientX) / rect.width : (clientX - rect.left) / rect.width;
      const next = snapValue(ratio);
      if (next !== lastEmittedRef.current) {
        lastEmittedRef.current = next;
        onStepTick?.();
        onChange(next);
      }
    },
    [disabled, max, min, onChange, onStepTick, snapValue]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || max <= min) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastEmittedRef.current = clampedValue;
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromClientX(e.clientX);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || max <= min) return;
    const isRtl =
      trackRef.current && window.getComputedStyle(trackRef.current).direction === 'rtl';
    let delta = 0;
    if (e.key === 'ArrowUp') delta = step;
    else if (e.key === 'ArrowDown') delta = -step;
    else if (e.key === 'ArrowLeft') delta = isRtl ? step : -step;
    else if (e.key === 'ArrowRight') delta = isRtl ? -step : step;
    else if (e.key === 'PageUp') delta = Math.max(step, safeSpan * 0.1);
    else if (e.key === 'PageDown') delta = -Math.max(step, safeSpan * 0.1);
    else return;

    e.preventDefault();
    const decimals = step < 1 ? 4 : 0;
    const next = Math.min(
      max,
      Math.max(min, Number((Math.round((clampedValue + delta - min) / step) * step + min).toFixed(decimals)))
    );
    if (next !== clampedValue) {
      onStepTick?.();
      onChange(next);
    }
  };

  return (
    <div className={`select-none ${disabled ? 'opacity-50' : ''}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-zinc-300">{label}</span>
        <span className={`font-mono text-sm font-semibold tabular-nums ${style.valueText}`}>
          {formatValue(clampedValue)}
        </span>
      </div>

      {/* 44px+ accessible touch target */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clampedValue}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onKeyDown={handleKeyDown}
        className="relative flex h-11 cursor-pointer touch-none items-center focus:outline-none"
      >
        {/* Base Rail */}
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-zinc-800/90 ring-1 ring-white/[0.06]">
          <div
            className={`absolute inset-y-0 start-0 rounded-full transition-[width] duration-75 ${style.track}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Ruler Tick Marks */}
        <div className="pointer-events-none absolute inset-x-0 top-8 flex justify-between px-0.5">
          {Array.from({ length: tickCount }).map((_, idx) => (
            <span
              key={idx}
              className={`block w-px ${idx % 2 === 0 ? 'h-1.5 bg-zinc-600' : 'h-1 bg-zinc-800'}`}
            />
          ))}
        </div>

        {/* 44px Hit Zone + Crisp Tactile Thumb */}
        <div
          className="pointer-events-none absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
          style={{ insetInlineStart: `${pct}%`, marginInlineStart: '-22px' }}
        >
          <div
            className={`flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-lg transition-transform ${style.thumbRing}`}
          >
            <div className="h-2 w-0.5 rounded-full bg-zinc-300/80" />
          </div>
        </div>
      </div>

      {hint ? <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{hint}</p> : null}
    </div>
  );
}
