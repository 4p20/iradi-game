import { useId } from 'react';

interface IradiLogoProps {
  variant?: 'full' | 'mark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 34, ar: 'text-lg', en: 'text-[10px]' },
  md: { icon: 44, ar: 'text-2xl', en: 'text-[11px]' },
  lg: { icon: 54, ar: 'text-3xl', en: 'text-xs' },
};

/**
 * Custom illustrated wax-seal & boardroom gavel emblem for إيرادي | IRADI.
 */
export function IradiLogo({ variant = 'full', size = 'md', className = '' }: IradiLogoProps) {
  const rimGradId = useId();
  const brassGradId = useId();
  const dims = SIZE_MAP[size];

  const mark = (
    <svg
      width={dims.icon}
      height={dims.icon}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="إيرادي | IRADI"
      className="shrink-0 drop-shadow-[2px_2px_0px_#1C1917]"
    >
      <defs>
        <linearGradient id={rimGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A92820" />
          <stop offset="100%" stopColor="#721611" />
        </linearGradient>
        <linearGradient id={brassGradId} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EAB308" />
          <stop offset="55%" stopColor="#CA8A04" />
          <stop offset="100%" stopColor="#854D0E" />
        </linearGradient>
      </defs>

      {/* Outer Wax Seal Medallion */}
      <circle cx="32" cy="32" r="29" fill={`url(#${rimGradId})`} stroke="#1C1917" strokeWidth="3.5" />
      <circle
        cx="32"
        cy="32"
        r="24.5"
        fill="none"
        stroke="#FDE68A"
        strokeWidth="1.5"
        strokeDasharray="3 2.5"
        opacity="0.85"
      />

      {/* Inner Parchment Disc */}
      <circle cx="32" cy="32" r="21" fill="#FFFDF7" stroke="#1C1917" strokeWidth="2.5" />

      {/* Tiny Executive Crown Crest */}
      <path
        d="M24 19L27.5 14L32 17.5L36.5 14L40 19H24Z"
        fill={`url(#${brassGradId})`}
        stroke="#1C1917"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Walnut & Brass Boardroom Gavel */}
      <path
        d="M21 41L36.5 25.5"
        stroke="#6B4223"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <path
        d="M21 41L36.5 25.5"
        stroke="#1C1917"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.35"
      />
      <g transform="rotate(45 38.5 24.5)">
        <rect
          x="30"
          y="19"
          width="17"
          height="10.5"
          rx="3"
          fill="#8B5A2B"
          stroke="#1C1917"
          strokeWidth="2.4"
        />
        <rect x="30" y="19" width="3.5" height="10.5" rx="1.5" fill={`url(#${brassGradId})`} />
        <rect x="43.5" y="19" width="3.5" height="10.5" rx="1.5" fill={`url(#${brassGradId})`} />
      </g>

      {/* Striking Block */}
      <rect
        x="18"
        y="44"
        width="28"
        height="5.5"
        rx="2.5"
        fill="#1C1917"
      />
      <rect x="21" y="45.2" width="22" height="1.5" rx="0.75" fill="#B45309" />
    </svg>
  );

  if (variant === 'mark') {
    return <div className={`inline-flex items-center ${className}`}>{mark}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      {mark}
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-2">
          <span className={`font-display font-bold tracking-normal text-[#1C1917] ${dims.ar}`}>
            إيرادي
          </span>
          <span className="rounded-md border border-[#1C1917] bg-[#FEF08A] px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-normal text-[#1C1917]">
            مجلس الإدارة
          </span>
        </div>
        <span
          dir="ltr"
          className={`mt-1 font-mono font-bold uppercase tracking-[0.22em] text-[#8B5A2B] ${dims.en}`}
        >
          IRADI BOARDROOM
        </span>
      </div>
    </div>
  );
}
