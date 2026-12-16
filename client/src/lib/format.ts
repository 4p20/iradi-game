import type { DepartmentRole } from '@iradi/shared';

export function formatSar(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${safe.toLocaleString('en-US')} ر.س`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('en-US');
}

export function formatUnits(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${safe.toLocaleString('en-US')} وحدة`;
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
  dotClass: string;
  borderClass: string;
}

export const DEPT_META: Record<DepartmentRole, DepartmentMeta> = {
  finance: {
    role: 'finance',
    titleAr: 'المالية والخزينة',
    shortAr: 'المالية',
    subtitleAr: 'سقوف الإدارات، التسهيلات الائتمانية، والتحوط المالي',
    accentHex: '#E2B75B',
    dotClass: 'bg-[#E2B75B]',
    borderClass: 'border-[#E2B75B]/40',
  },
  supplyChain: {
    role: 'supplyChain',
    titleAr: 'سلاسل الإمداد',
    shortAr: 'سلاسل الإمداد',
    subtitleAr: 'الشحن، التخزين، الجمارك، والتدوير السريع للمخزون',
    accentHex: '#38BDF8',
    dotClass: 'bg-[#38BDF8]',
    borderClass: 'border-[#38BDF8]/40',
  },
  salesMarketing: {
    role: 'salesMarketing',
    titleAr: 'المبيعات والتسويق',
    shortAr: 'المبيعات',
    subtitleAr: 'التوقعات الاسمية، التسعير، القنوات، والإنفاق الإعلاني',
    accentHex: '#F59E0B',
    dotClass: 'bg-[#F59E0B]',
    borderClass: 'border-[#F59E0B]/40',
  },
  procurement: {
    role: 'procurement',
    titleAr: 'المشتريات والتوريد',
    shortAr: 'المشتريات',
    subtitleAr: 'تنويع الموردين، خصومات الحجم، وشروط الدفع والتعاقد',
    accentHex: '#A78BFA',
    dotClass: 'bg-[#A78BFA]',
    borderClass: 'border-[#A78BFA]/40',
  },
};
