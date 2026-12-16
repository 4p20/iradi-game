import { z } from 'zod';
import {
  MARKETING_BRAND_MAX,
  MARKETING_PERF_ADS_MAX,
  MAX_CREDIT_LINE,
  MAX_ORDER_UNITS_PER_ROUND,
  MAX_SHORT_TERM_LOAN,
  PRICE_MAX,
  PRICE_MIN,
  PROMO_DISCOUNT_MAX,
  PROMO_DISCOUNT_MIN,
} from './constants.js';

export const DepartmentRoleSchema = z.enum([
  'finance',
  'supplyChain',
  'salesMarketing',
  'procurement',
]);

export const FinanceDraftSchema = z.object({
  procurementBudgetCapSar: z.number().finite().min(0).max(5_000_000),
  supplyChainBudgetCapSar: z.number().finite().min(0).max(2_000_000),
  salesMarketingBudgetCapSar: z.number().finite().min(0).max(1_000_000),
  enforceStrictCaps: z.boolean(),
  creditLineDrawdownSar: z.number().finite().min(0).max(MAX_CREDIT_LINE),
  creditLineRepaymentSar: z.number().finite().min(0).max(MAX_CREDIT_LINE),
  shortTermLoanDrawdownSar: z.number().finite().min(0).max(MAX_SHORT_TERM_LOAN),
  customerCreditPolicy: z.enum(['cash', 'net30', 'net60']),
  hedgingEnabled: z.boolean(),
});

export const SupplyChainDraftSchema = z.object({
  rotationPolicy: z.enum(['standard', 'fefo']),
  storageTier: z.enum(['economy', 'climate']),
  expressOceanUnits: z.number().finite().int().min(0).max(MAX_ORDER_UNITS_PER_ROUND),
  emergencyAirUnits: z.number().finite().int().min(0).max(MAX_ORDER_UNITS_PER_ROUND),
  customsTier: z.enum(['standard', 'vip']),
  enable3plOverflow: z.boolean(),
  packagingQcEnabled: z.boolean(),
});

export const SalesMarketingDraftSchema = z.object({
  nominalForecastUnits: z.number().finite().int().min(500).max(20_000),
  sellingPriceSar: z.number().finite().min(PRICE_MIN).max(PRICE_MAX),
  promoDiscountPct: z.number().finite().min(PROMO_DISCOUNT_MIN).max(PROMO_DISCOUNT_MAX),
  b2bSharePct: z.number().finite().min(0).max(1),
  performanceAdsSar: z.number().finite().min(0).max(MARKETING_PERF_ADS_MAX),
  brandBuildingSar: z.number().finite().min(0).max(MARKETING_BRAND_MAX),
  emergencyClearance: z.boolean(),
});

export const ProcurementDraftSchema = z.object({
  economyUnits: z.number().finite().int().min(0).max(MAX_ORDER_UNITS_PER_ROUND),
  standardUnits: z.number().finite().int().min(0).max(MAX_ORDER_UNITS_PER_ROUND),
  nearshoreUnits: z.number().finite().int().min(0).max(MAX_ORDER_UNITS_PER_ROUND),
  paymentTerms: z.enum(['prepaid', 'net60']),
  contractType: z.enum(['spot', 'framework']),
  preShipmentInspection: z.boolean(),
  incoterms: z.enum(['FOB', 'CIF']),
});

export const TeamDraftSchema = z.object({
  finance: FinanceDraftSchema,
  supplyChain: SupplyChainDraftSchema,
  salesMarketing: SalesMarketingDraftSchema,
  procurement: ProcurementDraftSchema,
});

export const DepartmentPatchPayloadSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('finance'),
    patch: FinanceDraftSchema.partial(),
  }),
  z.object({
    role: z.literal('supplyChain'),
    patch: SupplyChainDraftSchema.partial(),
  }),
  z.object({
    role: z.literal('salesMarketing'),
    patch: SalesMarketingDraftSchema.partial(),
  }),
  z.object({
    role: z.literal('procurement'),
    patch: ProcurementDraftSchema.partial(),
  }),
]);

export const AiEconomyModifiersSchema = z.object({
  marketDemandMultiplier: z.number().finite(),
  baseInterestRateDelta: z.number().finite(),
  spoilageRiskMultiplier: z.number().finite(),
  wasteRiskMultiplier: z.number().finite(),
  freightCostMultiplier: z.number().finite(),
  supplierDiscountBonus: z.number().finite(),
});

export const PrivateChallengeSchema = z.object({
  targetDepartment: DepartmentRoleSchema,
  titleAr: z.string().min(1).max(160),
  descriptionAr: z.string().min(1).max(500),
  recommendedActionAr: z.string().min(1).max(300),
});

export const AiDirectorResponseSchema = z.object({
  modifiers: AiEconomyModifiersSchema,
  storySummaryAr: z.string().min(1).max(800),
  breakingHeadlineAr: z.string().min(1).max(200),
  privateChallenge: PrivateChallengeSchema,
});

export const CreateRoomPayloadSchema = z.object({
  pin: z.string().trim().min(3).max(12),
  roomCode: z.string().trim().min(1).max(12).optional(),
});

export const JoinRoomPayloadSchema = z.object({
  roomCode: z.string().trim().min(1).max(12),
  teamId: z.string().trim().min(1).max(32),
  teamName: z.string().trim().min(1).max(40).optional(),
  role: DepartmentRoleSchema,
  playerToken: z.string().trim().min(8).max(64).optional(),
});

export const ToggleApprovalPayloadSchema = z.object({
  approved: z.boolean(),
});

export const GmAuthPayloadSchema = z.object({
  roomCode: z.string().trim().min(1).max(12),
  pin: z.string().trim().min(3).max(12),
});

export const GmUpdateAiUrlPayloadSchema = z.object({
  roomCode: z.string().trim().min(1).max(12),
  pin: z.string().trim().min(3).max(12),
  aiDirectorUrl: z.string().trim().max(300),
});

export const GmRoomActionPayloadSchema = z.object({
  roomCode: z.string().trim().min(1).max(12),
  pin: z.string().trim().min(3).max(12),
});

export const GmSpawnSoloTestPayloadSchema = z.object({
  roomCode: z.string().trim().min(1).max(12),
  pin: z.string().trim().min(3).max(12),
  teamName: z.string().trim().min(1).max(40).optional(),
});
