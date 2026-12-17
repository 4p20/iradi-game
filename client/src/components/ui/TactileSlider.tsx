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
    track: 'bg-[#B8860B]',
    thumb: 'bg-[#FEF08A] border-[#1C1917]',
    badge: 'bg-[#FDF6E3] text-[#854D0E]',
  },
  emerald: {
    track: 'bg-[#1B5E3A]',
    thumb: 'bg-[#BBF7D0] border-[#1C1917]',
    badge: 'bg-[#E6F2EC] text-[#14532D]',
  },
  crimson: {
    track: 'bg-[#B91C1C]',
    thumb: 'bg-[#FECACA] border-[#1C1917]',
    badge: 'bg-[#FEE2E2] text-[#7F1D1D]',
  },
  sky: {
    track: 'bg-[#1D4ED8]',
    thumb: 'bg-[#BFDBFE] border-[#1C1917]',
    badge: 'bg-[#E8F0FE] text-[#1E3A8A]',
  },
  amber: {
    track: 'bg-[#B9382C]',
    thumb: 'bg-[#FED7AA] border-[#1C1917]',
    badge: 'bg-[#FCECE9] text-[#9A3412]',
  },
  violet: {
    track: 'bg-[#B8860B]',
    thumb: 'bg-[#FEF3C7] border-[#1C1917]',
    badge: 'bg-[#FDF6E3] text-[#78350F]',
  },
};

function renderSplitFormatted(formatted: string) {
  if (formatted.endsWith(' ر.س')) {
    return (
      <>
        <span dir="ltr" className="font-mono tabular-nums">
          {formatted.slice(0, -4)}
        </span>
        <span className="font-sans text-[11px] font-bold tracking-normal">ر.س</span>
      </>
    );
  }
  if (formatted.endsWith(' وحدة')) {
    return (
      <>
        <span dir="ltr" className="font-mono tabular-nums">
          {formatted.slice(0, -5)}
        </span>
        <span className="font-sans text-[11px] font-bold tracking-normal">وحدة</span>
      </>
    );
  }
  return (
    <span dir="ltr" className="font-mono tabular-nums">
      {formatted}
    </span>
  );
}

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
      Math.max(
        min,
        Number((Math.round((clampedValue + delta - min) / step) * step + min).toFixed(decimals))
      )
    );
    if (next !== clampedValue) {
      onStepTick?.();
      onChange(next);
    }
  };

  return (
    <div className={`select-none ${disabled ? 'opacity-50' : ''}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-sans text-xs font-bold tracking-normal text-[#1C1917]">{label}</span>
        <span
          className={`inline-flex shrink-0 items-baseline gap-1 rounded-lg border-2 border-[#1C1917] px-2 py-0.5 text-xs font-bold shadow-[2px_2px_0px_#1C1917] ${style.badge}`}
        >
          {renderSplitFormatted(formatValue(clampedValue))}
        </span>
      </div>

      {/* 44px+ accessible mechanical desk lever */}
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
        {/* Recessed Track */}
        <div className="relative h-3 w-full overflow-hidden rounded-full border-2 border-[#1C1917] bg-[#E8D7B4]">
          <div
            className={`absolute inset-y-0 start-0 transition-[width] duration-75 ${style.track}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Ruler Tick Marks */}
        <div className="pointer-events-none absolute inset-x-1 top-8 flex justify-between">
          {Array.from({ length: tickCount }).map((_, idx) => (
            <span
              key={idx}
              className={`block w-[1.5px] ${idx % 2 === 0 ? 'h-2 bg-[#57534E]' : 'h-1 bg-[#A8A29E]'}`}
            />
          ))}
        </div>

        {/* 44px Hit Zone + Mechanical Lever Thumb */}
        <div
          className="pointer-events-none absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
          style={{ insetInlineStart: `${pct}%`, marginInlineStart: '-22px' }}
        >
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border-2 shadow-[2px_2px_0px_#1C1917] ${style.thumb}`}
          >
            <div className="flex gap-0.5">
              <span className="h-3 w-[2px] rounded-full bg-[#1C1917]/60" />
              <span className="h-3 w-[2px] rounded-full bg-[#1C1917]/60" />
            </div>
          </div>
        </div>
      </div>

      {hint ? (
        <p className="mt-1 font-sans text-[11px] leading-relaxed tracking-normal text-[#57534E]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
