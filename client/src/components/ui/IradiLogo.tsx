import { useId } from 'react';

interface IradiLogoProps {
  variant?: 'full' | 'mark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, ar: 'text-base', en: 'text-[10px]' },
  md: { icon: 36, ar: 'text-xl', en: 'text-[11px]' },
  lg: { icon: 48, ar: 'text-2xl', en: 'text-xs' },
};

export function IradiLogo({ variant = 'full', size = 'md', className = '' }: IradiLogoProps) {
  const gradId = useId();
  const dims = SIZE_MAP[size];

  const mark = (
    <svg
      width={dims.icon}
      height={dims.icon}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="إيرادي | IRADI"
      className="shrink-0"
    >
      <defs>
        <linearGradient id={gradId} x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C9993B" />
          <stop offset="55%" stopColor="#E2B75B" />
          <stop offset="100%" stopColor="#F3D58D" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="#111114"
        stroke="rgba(226, 183, 91, 0.28)"
        strokeWidth="1.5"
      />
      {/* Three ascending revenue chevrons forming an abstract Arabic "إ" silhouette */}
      <path d="M16 44L24 35V47H16V44Z" fill={`url(#${gradId})`} fillOpacity="0.72" />
      <path d="M28 33L36 24V47H28V33Z" fill={`url(#${gradId})`} fillOpacity="0.88" />
      <path d="M40 22L48 13V47H40V22Z" fill={`url(#${gradId})`} />
      {/* Subtle lower hamza-inspired bar */}
      <rect x="38" y="50.5" width="10" height="3" rx="1.5" fill="#F3D58D" />
    </svg>
  );

  if (variant === 'mark') {
    return <div className={`inline-flex items-center ${className}`}>{mark}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      {mark}
      <div className="flex flex-col leading-none">
        <span className={`font-bold tracking-tight text-zinc-100 ${dims.ar}`}>إيرادي</span>
        <span
          className={`mt-1 font-mono font-semibold uppercase tracking-[0.26em] text-[#E2B75B] ${dims.en}`}
        >
          IRADI
        </span>
      </div>
    </div>
  );
}
