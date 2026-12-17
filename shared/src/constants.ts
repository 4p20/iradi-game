import type { AiEconomyModifiers, DepartmentRole, SupplierId } from './types.js';

export const TOTAL_ROUNDS = 6;
export const MONTHS_PER_ROUND = 2;

export const STARTING_CASH = 2_000_000;
export const OWNED_WAREHOUSE_CAPACITY = 8_000;
export const STARTING_INVENTORY_UNITS = 3_000;
export const STARTING_INVENTORY_UNIT_COST = 175;
export const FIXED_OVERHEAD_PER_ROUND = 60_000;

export const MAX_CREDIT_LINE = 1_200_000;
export const MAX_SHORT_TERM_LOAN = 600_000;
export const SHORT_TERM_LOAN_INSTALLMENTS = 2;
export const DEFAULT_BASE_ANNUAL_INTEREST_RATE = 0.08;
export const MIN_ANNUAL_INTEREST_RATE = 0.04;
export const MAX_ANNUAL_INTEREST_RATE = 0.24;

export const MAX_SUPPLIER_NET60_CAP = 1_500_000;

export const MAX_ORDER_UNITS_PER_ROUND = 15_000;
export const ORDER_UNIT_STEP = 100;

export const EXTERNAL_3PL_COST_PER_UNIT = 28;
export const FORCED_SALVAGE_PRICE_PER_UNIT = 110;
export const B2B_SLA_PENALTY_PER_UNIT = 60;

export const PRICE_MIN = 320;
export const PRICE_MAX = 480;
export const REFERENCE_SELLING_PRICE = 390;

export const PROMO_DISCOUNT_MIN = 0;
export const PROMO_DISCOUNT_MAX = 0.2;

export const MARKETING_PERF_ADS_MAX = 150_000;
export const MARKETING_BRAND_MAX = 100_000;

export const REPUTATION_MIN = 20;
export const REPUTATION_MAX = 100;
export const STARTING_REPUTATION = 72;

export const HEDGING_COST_PER_ROUND = 35_000;
export const EMERGENCY_CLEARANCE_FEE = 10_000;
export const EMERGENCY_CLEARANCE_DISCOUNT = 0.22;

export const PRE_SHIPMENT_INSPECTION_FLAT = 18_000;
export const PRE_SHIPMENT_INSPECTION_PER_UNIT = 3;
export const PRE_SHIPMENT_DEFECT_MULTIPLIER = 0.35;

export const FRAMEWORK_CONTRACT_ROUNDS = 3;
export const FRAMEWORK_CONTRACT_MIN_UNITS = 2_500;
export const FRAMEWORK_CONTRACT_DISCOUNT = 0.035;
export const FRAMEWORK_SHORTFALL_PENALTY_PER_UNIT = 35;

export const PREPAID_EARLY_DISCOUNT = 0.025;

export const PACKAGING_QC_FLAT_COST = 12_000;
export const PACKAGING_QC_PER_UNIT_COST = 2.5;
export const PACKAGING_QC_DAMAGE_MULTIPLIER = 0.35;

export const FEFO_BASE_COST = 36_000;
export const FEFO_PER_UNIT_COST = 5;
export const STANDARD_ROTATION_BASE_COST = 18_000;
export const STANDARD_ROTATION_PER_UNIT_COST = 2;

export const CLIMATE_STORAGE_BASE_COST = 38_000;
export const CLIMATE_STORAGE_PER_UNIT_COST = 4.5;
export const ECONOMY_STORAGE_BASE_COST = 15_000;
export const ECONOMY_STORAGE_PER_UNIT_COST = 1.5;

export const STANDARD_CUSTOMS_FLAT = 12_000;
export const STANDARD_CUSTOMS_PER_UNIT = 2;
export const VIP_CUSTOMS_FLAT = 28_000;
export const VIP_CUSTOMS_PER_UNIT = 1.5;
export const STANDARD_CUSTOMS_DEMURRAGE_PER_UNIT = 6.5;
export const VIP_CUSTOMS_DEMURRAGE_PER_UNIT = 0.8;

export const CUSTOMER_CREDIT_TERMS = {
  cash: {
    demandMultiplier: 0.94,
    deferredShare: 0,
    badDebtRate: 0,
    labelAr: 'نقدي فوري',
  },
  net30: {
    demandMultiplier: 1.06,
    deferredShare: 0.45,
    badDebtRate: 0.015,
    labelAr: 'آجل 30 يوم',
  },
  net60: {
    demandMultiplier: 1.15,
    deferredShare: 0.75,
    badDebtRate: 0.035,
    labelAr: 'آجل 60 يوم',
  },
} as const;

export interface SupplierSpec {
  id: SupplierId;
  labelAr: string;
  unitCostSar: number;
  leadTimeRounds: number;
  baseDefectRate: number;
  isOverseas: boolean;
}

export const SUPPLIER_CONFIG: Record<SupplierId, SupplierSpec> = {
  economy: {
    id: 'economy',
    labelAr: 'المورد الاقتصادي الخارجي',
    unitCostSar: 140,
    leadTimeRounds: 1,
    baseDefectRate: 0.075,
    isOverseas: true,
  },
  standard: {
    id: 'standard',
    labelAr: 'المورد القياسي (الفئة الأولى)',
    unitCostSar: 185,
    leadTimeRounds: 1,
    baseDefectRate: 0.025,
    isOverseas: true,
  },
  nearshore: {
    id: 'nearshore',
    labelAr: 'المورد الإقليمي السريع',
    unitCostSar: 205,
    leadTimeRounds: 0,
    baseDefectRate: 0.008,
    isOverseas: false,
  },
};

export const VOLUME_DISCOUNT_TIERS: ReadonlyArray<{ minUnits: number; discountPct: number }> = [
  { minUnits: 10_000, discountPct: 0.12 },
  { minUnits: 7_000, discountPct: 0.09 },
  { minUnits: 4_000, discountPct: 0.06 },
  { minUnits: 2_000, discountPct: 0.03 },
];

export const FREIGHT_CONFIG = {
  economyOcean: {
    costPerUnitSar: 14,
    leadTimeRounds: 1,
    transitDamageRate: 0.024,
    labelAr: 'شحن بحري اقتصادي',
  },
  expressOcean: {
    costPerUnitSar: 26,
    leadTimeRounds: 1,
    transitDamageRate: 0.011,
    labelAr: 'شحن بحري سريع',
  },
  emergencyAir: {
    costPerUnitSar: 68,
    leadTimeRounds: 0,
    transitDamageRate: 0.004,
    labelAr: 'شحن جوي طارئ',
  },
  cifBundledOceanPerUnitSar: 14,
} as const;

export const AI_MODIFIER_BOUNDS: Record<keyof AiEconomyModifiers, readonly [number, number]> = {
  marketDemandMultiplier: [0.75, 1.3],
  baseInterestRateDelta: [-0.02, 0.04],
  spoilageRiskMultiplier: [0.85, 1.35],
  wasteRiskMultiplier: [0.85, 1.35],
  freightCostMultiplier: [0.85, 1.4],
  supplierDiscountBonus: [0, 0.08],
};

export const DEFAULT_AI_MODIFIERS: AiEconomyModifiers = {
  marketDemandMultiplier: 1.0,
  baseInterestRateDelta: 0,
  spoilageRiskMultiplier: 1.0,
  wasteRiskMultiplier: 1.0,
  freightCostMultiplier: 1.0,
  supplierDiscountBonus: 0,
};

export const DEPARTMENT_LABELS_AR: Record<DepartmentRole, string> = {
  finance: 'المالية والخزينة',
  supplyChain: 'سلاسل الإمداد والعمليات',
  salesMarketing: 'المبيعات والتسويق',
  procurement: 'المشتريات والتوريد',
};

export const DEPARTMENT_ORDER: readonly DepartmentRole[] = [
  'finance',
  'supplyChain',
  'salesMarketing',
  'procurement',
];

export const DIFFICULTY_CASH_MAP = {
  easy: 3_000_000,
  balanced: 2_000_000,
  challenge: 1_200_000,
} as const;

export const ALLOWED_ROUND_DURATIONS = [2, 3, 4, 6, 8] as const;
export const ALLOWED_TOTAL_ROUNDS = [3, 5, 6, 8] as const;

export const DEFAULT_COMPANY_NAMES_AR = [
  'شركة ألفا',
  'بوابة الخليج',
  'شركة النخبة',
  'شركة الرواد',
] as const;
