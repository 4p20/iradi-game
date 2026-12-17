import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

interface RollingNumberProps {
  value: number;
  formatter?: (val: number) => string;
  suffixAr?: string;
  className?: string;
}

function splitArabicUnit(formatted: string): { numPart: string; arPart: string } {
  if (formatted.endsWith(' ر.س')) {
    return { numPart: formatted.slice(0, -4), arPart: 'ر.س' };
  }
  if (formatted.endsWith(' وحدة')) {
    return { numPart: formatted.slice(0, -5), arPart: 'وحدة' };
  }
  return { numPart: formatted, arPart: '' };
}

export function RollingNumber({
  value,
  formatter = (v) => Math.round(v).toLocaleString('en-US'),
  suffixAr,
  className = '',
}: RollingNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const prevRef = useRef<number>(safeTarget);
  const [displayVal, setDisplayVal] = useState<number>(safeTarget);

  useEffect(() => {
    const startVal = prevRef.current;
    if (startVal === safeTarget) {
      setDisplayVal(safeTarget);
      return;
    }

    const controls = animate(startVal, safeTarget, {
      type: 'spring',
      stiffness: 380,
      damping: 30,
      mass: 0.7,
      onUpdate: (latest) => {
        setDisplayVal(latest);
      },
      onComplete: () => {
        prevRef.current = safeTarget;
        setDisplayVal(safeTarget);
      },
    });

    prevRef.current = safeTarget;
    return () => controls.stop();
  }, [safeTarget]);

  const raw = formatter(displayVal);
  const { numPart, arPart } = splitArabicUnit(raw);
  const finalSuffix = suffixAr ?? arPart;

  return (
    <span className={`inline-flex items-baseline gap-1 ${className}`}>
      <span dir="ltr" className="font-mono tabular-nums">
        {numPart}
      </span>
      {finalSuffix ? (
        <span className="font-sans text-[0.82em] font-bold tracking-normal">{finalSuffix}</span>
      ) : null}
    </span>
  );
}
