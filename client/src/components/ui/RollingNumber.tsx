import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

interface RollingNumberProps {
  value: number;
  formatter?: (val: number) => string;
  className?: string;
}

export function RollingNumber({
  value,
  formatter = (v) => Math.round(v).toLocaleString('en-US'),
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

  return <span className={`font-mono tabular-nums ${className}`}>{formatter(displayVal)}</span>;
}
