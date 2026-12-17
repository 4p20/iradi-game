import type { DepartmentRole } from '@iradi/shared';

export function formatNumeric(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('en-US');
}

export function formatSar(value: number): string {
  return `${formatNumeric(value)} ر.س`;
}

export function formatNumber(value: number): string {
  return formatNumeric(value);
}

export function formatUnits(value: number): string {
  return `${formatNumeric(value)} وحدة`;
}

export function formatPct(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function formatSignedPct(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  const prefix = safe > 0 ? '+' : '';
  return `${prefix}${safe.toFixed(decimals)}%`;
}

export interface DepartmentMeta {
  role: DepartmentRole;
  titleAr: string;
  shortAr: string;
  subtitleAr: string;
  accentHex: string;
  softBgHex: string;
  dotClass: string;
  borderClass: string;
}

export const DEPT_META: Record<DepartmentRole, DepartmentMeta> = {
  finance: {
    role: 'finance',
    titleAr: 'المالية والخزينة',
    shortAr: 'المالية',
    subtitleAr: 'سقوف الإدارات، التسهيلات الائتمانية، والتحوط المالي',
    accentHex: '#1B5E3A',
    softBgHex: '#E6F2EC',
    dotClass: 'bg-[#1B5E3A]',
    borderClass: 'border-[#1B5E3A]',
  },
  supplyChain: {
    role: 'supplyChain',
    titleAr: 'سلاسل الإمداد',
    shortAr: 'سلاسل الإمداد',
    subtitleAr: 'الشحن، التخزين، الجمارك، والتدوير السريع للمخزون',
    accentHex: '#1D4ED8',
    softBgHex: '#E8F0FE',
    dotClass: 'bg-[#1D4ED8]',
    borderClass: 'border-[#1D4ED8]',
  },
  salesMarketing: {
    role: 'salesMarketing',
    titleAr: 'المبيعات والتسويق',
    shortAr: 'المبيعات',
    subtitleAr: 'التوقعات الاسمية، التسعير، القنوات، والإنفاق الإعلاني',
    accentHex: '#B9382C',
    softBgHex: '#FCECE9',
    dotClass: 'bg-[#B9382C]',
    borderClass: 'border-[#B9382C]',
  },
  procurement: {
    role: 'procurement',
    titleAr: 'المشتريات والتوريد',
    shortAr: 'المشتريات',
    subtitleAr: 'تنويع الموردين، خصومات الحجم، وشروط الدفع والتعاقد',
    accentHex: '#B8860B',
    softBgHex: '#FDF6E3',
    dotClass: 'bg-[#B8860B]',
    borderClass: 'border-[#B8860B]',
  },
};
