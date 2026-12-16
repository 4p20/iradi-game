import {
  AI_MODIFIER_BOUNDS,
  B2B_SLA_PENALTY_PER_UNIT,
  CLIMATE_STORAGE_BASE_COST,
  CLIMATE_STORAGE_PER_UNIT_COST,
  CUSTOMER_CREDIT_TERMS,
  DEFAULT_AI_MODIFIERS,
  DEFAULT_BASE_ANNUAL_INTEREST_RATE,
  DEPARTMENT_LABELS_AR,
  DEPARTMENT_ORDER,
  ECONOMY_STORAGE_BASE_COST,
  ECONOMY_STORAGE_PER_UNIT_COST,
  EMERGENCY_CLEARANCE_DISCOUNT,
  EMERGENCY_CLEARANCE_FEE,
  EXTERNAL_3PL_COST_PER_UNIT,
  FEFO_BASE_COST,
  FEFO_PER_UNIT_COST,
  FIXED_OVERHEAD_PER_ROUND,
  FORCED_SALVAGE_PRICE_PER_UNIT,
  FRAMEWORK_CONTRACT_DISCOUNT,
  FRAMEWORK_CONTRACT_MIN_UNITS,
  FRAMEWORK_CONTRACT_ROUNDS,
  FRAMEWORK_SHORTFALL_PENALTY_PER_UNIT,
  FREIGHT_CONFIG,
  HEDGING_COST_PER_ROUND,
  MARKETING_BRAND_MAX,
  MARKETING_PERF_ADS_MAX,
  MAX_ANNUAL_INTEREST_RATE,
  MAX_CREDIT_LINE,
  MAX_ORDER_UNITS_PER_ROUND,
  MAX_SHORT_TERM_LOAN,
  MAX_SUPPLIER_NET60_CAP,
  MIN_ANNUAL_INTEREST_RATE,
  OWNED_WAREHOUSE_CAPACITY,
  PACKAGING_QC_DAMAGE_MULTIPLIER,
  PACKAGING_QC_FLAT_COST,
  PACKAGING_QC_PER_UNIT_COST,
  PREPAID_EARLY_DISCOUNT,
  PRE_SHIPMENT_DEFECT_MULTIPLIER,
  PRE_SHIPMENT_INSPECTION_FLAT,
  PRE_SHIPMENT_INSPECTION_PER_UNIT,
  PRICE_MAX,
  PRICE_MIN,
  PROMO_DISCOUNT_MAX,
  PROMO_DISCOUNT_MIN,
  REFERENCE_SELLING_PRICE,
  REPUTATION_MAX,
  REPUTATION_MIN,
  SHORT_TERM_LOAN_INSTALLMENTS,
  STANDARD_CUSTOMS_DEMURRAGE_PER_UNIT,
  STANDARD_CUSTOMS_FLAT,
  STANDARD_CUSTOMS_PER_UNIT,
  STANDARD_ROTATION_BASE_COST,
  STANDARD_ROTATION_PER_UNIT_COST,
  STARTING_CASH,
  STARTING_INVENTORY_UNITS,
  STARTING_INVENTORY_UNIT_COST,
  STARTING_REPUTATION,
  SUPPLIER_CONFIG,
  TOTAL_ROUNDS,
  VIP_CUSTOMS_DEMURRAGE_PER_UNIT,
  VIP_CUSTOMS_FLAT,
  VIP_CUSTOMS_PER_UNIT,
  VOLUME_DISCOUNT_TIERS,
} from './constants.js';
import { createPrng } from './prng.js';
import type {
  AiEconomyModifiers,
  ApprovalState,
  BlockingError,
  DepartmentAward,
  DepartmentRole,
  DepartmentTrialBalance,
  DraftPreviewResult,
  EfficiencyRating,
  InventoryBatch,
  InTransitShipment,
  LeaderboardEntry,
  MarginBridgeStep,
  PayableEntry,
  ReceivableEntry,
  RoundFinancialSummary,
  RoundSettlementReport,
  ShortTermLoanEntry,
  TeamDraft,
  TeamState,
  ThirteenMetrics,
} from './types.js';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundSar(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

function roundPct(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function safeDiv(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : fallback;
}

export function clampAiModifiers(raw: Partial<AiEconomyModifiers> | undefined | null): AiEconomyModifiers {
  const input = raw ?? {};
  return {
    marketDemandMultiplier: roundPct(
      clamp(
        input.marketDemandMultiplier ?? DEFAULT_AI_MODIFIERS.marketDemandMultiplier,
        AI_MODIFIER_BOUNDS.marketDemandMultiplier[0],
        AI_MODIFIER_BOUNDS.marketDemandMultiplier[1]
      ),
      3
    ),
    baseInterestRateDelta: roundPct(
      clamp(
        input.baseInterestRateDelta ?? DEFAULT_AI_MODIFIERS.baseInterestRateDelta,
        AI_MODIFIER_BOUNDS.baseInterestRateDelta[0],
        AI_MODIFIER_BOUNDS.baseInterestRateDelta[1]
      ),
      4
    ),
    spoilageRiskMultiplier: roundPct(
      clamp(
        input.spoilageRiskMultiplier ?? DEFAULT_AI_MODIFIERS.spoilageRiskMultiplier,
        AI_MODIFIER_BOUNDS.spoilageRiskMultiplier[0],
        AI_MODIFIER_BOUNDS.spoilageRiskMultiplier[1]
      ),
      3
    ),
    wasteRiskMultiplier: roundPct(
      clamp(
        input.wasteRiskMultiplier ?? DEFAULT_AI_MODIFIERS.wasteRiskMultiplier,
        AI_MODIFIER_BOUNDS.wasteRiskMultiplier[0],
        AI_MODIFIER_BOUNDS.wasteRiskMultiplier[1]
      ),
      3
    ),
    freightCostMultiplier: roundPct(
      clamp(
        input.freightCostMultiplier ?? DEFAULT_AI_MODIFIERS.freightCostMultiplier,
        AI_MODIFIER_BOUNDS.freightCostMultiplier[0],
        AI_MODIFIER_BOUNDS.freightCostMultiplier[1]
      ),
      3
    ),
    supplierDiscountBonus: roundPct(
      clamp(
        input.supplierDiscountBonus ?? DEFAULT_AI_MODIFIERS.supplierDiscountBonus,
        AI_MODIFIER_BOUNDS.supplierDiscountBonus[0],
        AI_MODIFIER_BOUNDS.supplierDiscountBonus[1]
      ),
      4
    ),
  };
}

export function createEmptyApprovals(): ApprovalState {
  return {
    finance: false,
    supplyChain: false,
    salesMarketing: false,
    procurement: false,
  };
}

export function createDefaultDraft(): TeamDraft {
  return {
    finance: {
      procurementBudgetCapSar: 900_000,
      supplyChainBudgetCapSar: 250_000,
      salesMarketingBudgetCapSar: 160_000,
      enforceStrictCaps: true,
      creditLineDrawdownSar: 0,
      creditLineRepaymentSar: 0,
      shortTermLoanDrawdownSar: 0,
      customerCreditPolicy: 'net30',
      hedgingEnabled: false,
    },
    supplyChain: {
      rotationPolicy: 'fefo',
      storageTier: 'climate',
      expressOceanUnits: 0,
      emergencyAirUnits: 0,
      customsTier: 'standard',
      enable3plOverflow: true,
      packagingQcEnabled: true,
    },
    salesMarketing: {
      nominalForecastUnits: 3_600,
      sellingPriceSar: 390,
      promoDiscountPct: 0.04,
      b2bSharePct: 0.45,
      performanceAdsSar: 55_000,
      brandBuildingSar: 30_000,
      emergencyClearance: false,
    },
    procurement: {
      economyUnits: 1_000,
      standardUnits: 2_000,
      nearshoreUnits: 1_000,
      paymentTerms: 'prepaid',
      contractType: 'spot',
      preShipmentInspection: true,
      incoterms: 'FOB',
    },
  };
}

export function createInitialTeamState(teamId: string, teamName: string): TeamState {
  return {
    teamId,
    teamName,
    round: 1,
    isCompleted: false,
    cashSar: STARTING_CASH,
    creditLineBalanceSar: 0,
    shortTermLoans: [],
    debtBalanceSar: 0,
    currentAnnualInterestRate: DEFAULT_BASE_ANNUAL_INTEREST_RATE,
    reputation: STARTING_REPUTATION,
    inventoryBatches: [
      {
        id: 'opening-batch-r1',
        units: STARTING_INVENTORY_UNITS,
        unitCostSar: STARTING_INVENTORY_UNIT_COST,
        ageRounds: 1,
        sourceRound: 0,
      },
    ],
    inTransitQueue: [],
    payablesQueue: [],
    receivablesQueue: [],
    frameworkContract: {
      active: false,
      roundsRemaining: 0,
      minUnitsPerRound: FRAMEWORK_CONTRACT_MIN_UNITS,
      discountPct: FRAMEWORK_CONTRACT_DISCOUNT,
      shortfallPenaltyPerUnitSar: FRAMEWORK_SHORTFALL_PENALTY_PER_UNIT,
    },
    draft: createDefaultDraft(),
    approvals: createEmptyApprovals(),
    activeModifiers: { ...DEFAULT_AI_MODIFIERS },
    activeNarrativeAr:
      'الأسواق السعودية تشهد طلباً مستقراً في بداية العام المالي، مع فرصة لبناء ميزة تنافسية في التوريد وتكلفة التمويل.',
    activeBreakingHeadlineAr: 'افتتاح الدورة التجارية الأولى: استقرار نسبي في الموانئ وسلاسل الإمداد',
    activePrivateChallenge: null,
    history: [],
    lastChangeToast: null,
  };
}

function getVolumeDiscountPct(units: number): number {
  for (const tier of VOLUME_DISCOUNT_TIERS) {
    if (units >= tier.minUnits) {
      return tier.discountPct;
    }
  }
  return 0;
}

function normalizeDraft(draft: TeamDraft): TeamDraft {
  const economyUnits = Math.max(0, Math.round(draft.procurement.economyUnits));
  const standardUnits = Math.max(0, Math.round(draft.procurement.standardUnits));
  const nearshoreUnits = Math.max(0, Math.round(draft.procurement.nearshoreUnits));
  const overseasUnits = economyUnits + standardUnits;

  const emergencyAirUnits = clamp(Math.round(draft.supplyChain.emergencyAirUnits), 0, overseasUnits);
  const expressOceanUnits = clamp(
    Math.round(draft.supplyChain.expressOceanUnits),
    0,
    Math.max(0, overseasUnits - emergencyAirUnits)
  );

  return {
    finance: {
      procurementBudgetCapSar: Math.max(0, roundSar(draft.finance.procurementBudgetCapSar)),
      supplyChainBudgetCapSar: Math.max(0, roundSar(draft.finance.supplyChainBudgetCapSar)),
      salesMarketingBudgetCapSar: Math.max(0, roundSar(draft.finance.salesMarketingBudgetCapSar)),
      enforceStrictCaps: Boolean(draft.finance.enforceStrictCaps),
      creditLineDrawdownSar: clamp(roundSar(draft.finance.creditLineDrawdownSar), 0, MAX_CREDIT_LINE),
      creditLineRepaymentSar: clamp(roundSar(draft.finance.creditLineRepaymentSar), 0, MAX_CREDIT_LINE),
      shortTermLoanDrawdownSar: clamp(roundSar(draft.finance.shortTermLoanDrawdownSar), 0, MAX_SHORT_TERM_LOAN),
      customerCreditPolicy: draft.finance.customerCreditPolicy,
      hedgingEnabled: Boolean(draft.finance.hedgingEnabled),
    },
    supplyChain: {
      rotationPolicy: draft.supplyChain.rotationPolicy,
      storageTier: draft.supplyChain.storageTier,
      expressOceanUnits,
      emergencyAirUnits,
      customsTier: draft.supplyChain.customsTier,
      enable3plOverflow: Boolean(draft.supplyChain.enable3plOverflow),
      packagingQcEnabled: Boolean(draft.supplyChain.packagingQcEnabled),
    },
    salesMarketing: {
      nominalForecastUnits: clamp(Math.round(draft.salesMarketing.nominalForecastUnits), 500, 20_000),
      sellingPriceSar: clamp(roundSar(draft.salesMarketing.sellingPriceSar), PRICE_MIN, PRICE_MAX),
      promoDiscountPct: clamp(draft.salesMarketing.promoDiscountPct, PROMO_DISCOUNT_MIN, PROMO_DISCOUNT_MAX),
      b2bSharePct: clamp(draft.salesMarketing.b2bSharePct, 0, 1),
      performanceAdsSar: clamp(roundSar(draft.salesMarketing.performanceAdsSar), 0, MARKETING_PERF_ADS_MAX),
      brandBuildingSar: clamp(roundSar(draft.salesMarketing.brandBuildingSar), 0, MARKETING_BRAND_MAX),
      emergencyClearance: Boolean(draft.salesMarketing.emergencyClearance),
    },
    procurement: {
      economyUnits,
      standardUnits,
      nearshoreUnits,
      paymentTerms: draft.procurement.paymentTerms,
      contractType: draft.procurement.contractType,
      preShipmentInspection: Boolean(draft.procurement.preShipmentInspection),
      incoterms: draft.procurement.incoterms,
    },
  };
}

interface FreightAllocation {
  airEconomy: number;
  airStandard: number;
  expressEconomy: number;
  expressStandard: number;
  oceanEconomy: number;
  oceanStandard: number;
}

function allocateFreightAcrossSuppliers(
  economyUnits: number,
  standardUnits: number,
  expressOceanUnits: number,
  emergencyAirUnits: number
): FreightAllocation {
  // Allocate Air first to Standard (higher unit value), then Economy; Express similarly
  const airStandard = Math.min(standardUnits, emergencyAirUnits);
  const airEconomy = Math.min(economyUnits, emergencyAirUnits - airStandard);

  const remStandardAfterAir = standardUnits - airStandard;
  const remEconomyAfterAir = economyUnits - airEconomy;

  const expressStandard = Math.min(remStandardAfterAir, expressOceanUnits);
  const expressEconomy = Math.min(remEconomyAfterAir, expressOceanUnits - expressStandard);

  const oceanStandard = remStandardAfterAir - expressStandard;
  const oceanEconomy = remEconomyAfterAir - expressEconomy;

  return {
    airEconomy,
    airStandard,
    expressEconomy,
    expressStandard,
    oceanEconomy,
    oceanStandard,
  };
}

function computeEfficiencyRating(budgeted: number, actual: number): { rating: EfficiencyRating; score: number } {
  if (budgeted <= 0 && actual <= 0) {
    return { rating: 'ممتاز', score: 95 };
  }
  const utilization = safeDiv(actual, Math.max(1, budgeted), 1);
  if (utilization > 1.0) {
    const overPct = (utilization - 1) * 100;
    return {
      rating: 'تجاوز الميزانية',
      score: roundPct(clamp(62 - overPct * 1.4, 15, 62), 1),
    };
  }
  if (utilization >= 0.78 && utilization <= 0.96) {
    return {
      rating: 'ممتاز',
      score: roundPct(92 + (0.96 - Math.abs(utilization - 0.88)) * 8, 1),
    };
  }
  if (utilization > 0.96) {
    return {
      rating: 'تحت الضغط',
      score: roundPct(78 - (utilization - 0.96) * 200, 1),
    };
  }
  // Very low utilization (<78%) means slight under-deployment but within budget
  return {
    rating: 'جيد',
    score: roundPct(clamp(82 + utilization * 10, 72, 91), 1),
  };
}

interface SimulationExecution {
  normalizedDraft: TeamDraft;
  startingLiquiditySar: number;
  upfrontDraftCommitmentsSar: number;
  projectedNet60PayablesSar: number;
  projectedDepartmentCosts: Record<DepartmentRole, number>;
  blockingErrors: BlockingError[];
  report: RoundSettlementReport;
  nextState: TeamState;
}

function runSimulation(
  state: TeamState,
  rawDraft: TeamDraft,
  options: { isPreview: boolean; roomSeed: string }
): SimulationExecution {
  const draft = normalizeDraft(rawDraft);
  const modifiers = clampAiModifiers(state.activeModifiers);
  const prng = createPrng(`${options.roomSeed}:${state.teamId}:r${state.round}`);

  const demandNoise = options.isPreview ? 1 : prng.range(0.97, 1.03);
  const badDebtNoise = options.isPreview ? 1 : prng.range(0.9, 1.15);

  const hedgingActive = draft.finance.hedgingEnabled;
  const effectiveFreightMult = hedgingActive
    ? 1 + (modifiers.freightCostMultiplier - 1) * 0.35
    : modifiers.freightCostMultiplier;
  const effectiveInterestDelta = hedgingActive
    ? modifiers.baseInterestRateDelta * 0.35
    : modifiers.baseInterestRateDelta;

  // 1. Carryover Payables, Receivables, and Loan Installments due at start of round
  const payablesDueNow = state.payablesQueue.filter((p) => p.dueRound <= state.round);
  const payablesRemaining = state.payablesQueue.filter((p) => p.dueRound > state.round);
  const payablesPaidNowSar = roundSar(payablesDueNow.reduce((acc, p) => acc + p.amountSar, 0));
  const existingFuturePayablesSar = roundSar(payablesRemaining.reduce((acc, p) => acc + p.amountSar, 0));

  const receivablesDueNow = state.receivablesQueue.filter((r) => r.dueRound <= state.round);
  const receivablesRemaining = state.receivablesQueue.filter((r) => r.dueRound > state.round);
  let receivablesCollectedSar = 0;
  let carryoverBadDebtWriteOffSar = 0;
  for (const rec of receivablesDueNow) {
    const realizedBadDebt = clamp(rec.expectedBadDebtRate * badDebtNoise, 0, 0.2);
    const writeOff = roundSar(rec.grossAmountSar * realizedBadDebt);
    const collected = Math.max(0, rec.grossAmountSar - writeOff);
    receivablesCollectedSar += collected;
    carryoverBadDebtWriteOffSar += writeOff;
  }

  // Short-term loan scheduled installment
  let loanInstallmentDueSar = 0;
  const updatedShortTermLoans: ShortTermLoanEntry[] = [];
  for (const loan of state.shortTermLoans) {
    const due = Math.min(loan.remainingPrincipalSar, loan.installmentPrincipalSar);
    loanInstallmentDueSar += due;
    const remPrincipal = loan.remainingPrincipalSar - due;
    const remInst = loan.remainingInstallments - 1;
    if (remPrincipal > 0 && remInst > 0) {
      updatedShortTermLoans.push({
        ...loan,
        remainingPrincipalSar: remPrincipal,
        remainingInstallments: remInst,
      });
    }
  }
  const existingShortTermPrincipal = state.shortTermLoans.reduce(
    (sum, l) => sum + l.remainingPrincipalSar,
    0
  );

  // Credit line adjustments
  const effectiveCreditRepaymentSar = Math.min(
    draft.finance.creditLineRepaymentSar,
    state.creditLineBalanceSar
  );
  const creditBalanceAfterChanges =
    state.creditLineBalanceSar - effectiveCreditRepaymentSar + draft.finance.creditLineDrawdownSar;

  const shortTermDrawdownSar = draft.finance.shortTermLoanDrawdownSar;
  if (shortTermDrawdownSar > 0) {
    updatedShortTermLoans.push({
      id: `stl-r${state.round}`,
      remainingPrincipalSar: shortTermDrawdownSar,
      remainingInstallments: SHORT_TERM_LOAN_INSTALLMENTS,
      installmentPrincipalSar: roundSar(shortTermDrawdownSar / SHORT_TERM_LOAN_INSTALLMENTS),
      originRound: state.round,
    });
  }

  const totalNewShortTermPrincipal = updatedShortTermLoans.reduce(
    (sum, l) => sum + l.remainingPrincipalSar,
    0
  );

  // Interest for this round (2 months = 1/6 annual)
  const effectiveAnnualRate = clamp(
    state.currentAnnualInterestRate + effectiveInterestDelta,
    MIN_ANNUAL_INTEREST_RATE,
    MAX_ANNUAL_INTEREST_RATE
  );
  const roundInterestRate = effectiveAnnualRate / 6;
  const averageBorrowingBase =
    state.debtBalanceSar +
    draft.finance.creditLineDrawdownSar * 0.5 +
    shortTermDrawdownSar * 0.5 -
    effectiveCreditRepaymentSar * 0.5;
  const interestPaidSar = roundSar(Math.max(0, averageBorrowingBase) * roundInterestRate);

  const hedgingCostSar = hedgingActive ? HEDGING_COST_PER_ROUND : 0;

  // Starting Liquidity (before Round N sales revenue)
  const startingLiquiditySar = roundSar(
    state.cashSar -
      payablesPaidNowSar -
      FIXED_OVERHEAD_PER_ROUND -
      interestPaidSar -
      loanInstallmentDueSar +
      receivablesCollectedSar +
      draft.finance.creditLineDrawdownSar -
      effectiveCreditRepaymentSar +
      shortTermDrawdownSar
  );

  // 2. Procurement Calculations
  const { economyUnits, standardUnits, nearshoreUnits } = draft.procurement;
  const totalOrderedUnits = economyUnits + standardUnits + nearshoreUnits;
  const overseasUnits = economyUnits + standardUnits;

  const economyGross = economyUnits * SUPPLIER_CONFIG.economy.unitCostSar;
  const standardGross = standardUnits * SUPPLIER_CONFIG.standard.unitCostSar;
  const nearshoreGross = nearshoreUnits * SUPPLIER_CONFIG.nearshore.unitCostSar;
  const grossGoodsSar = economyGross + standardGross + nearshoreGross;

  const volumeDiscountSar = roundSar(
    economyGross * getVolumeDiscountPct(economyUnits) +
      standardGross * getVolumeDiscountPct(standardUnits) +
      nearshoreGross * getVolumeDiscountPct(nearshoreUnits)
  );

  const earlyPaymentDiscountSar =
    draft.procurement.paymentTerms === 'prepaid'
      ? roundSar(grossGoodsSar * PREPAID_EARLY_DISCOUNT)
      : 0;

  const contractWasActive = state.frameworkContract.active && state.frameworkContract.roundsRemaining > 0;
  const contractEngaged = contractWasActive || draft.procurement.contractType === 'framework';
  const contractDiscountSar = contractEngaged
    ? roundSar(grossGoodsSar * FRAMEWORK_CONTRACT_DISCOUNT)
    : 0;

  const aiBonusDiscountSar = roundSar(grossGoodsSar * modifiers.supplierDiscountBonus);

  // Cap combined discount at 32% of gross goods to preserve realistic positive unit costs
  const rawTotalDiscountSar =
    volumeDiscountSar + earlyPaymentDiscountSar + contractDiscountSar + aiBonusDiscountSar;
  const maxAllowedDiscountSar = roundSar(grossGoodsSar * 0.32);
  const totalDiscountSar = Math.min(rawTotalDiscountSar, maxAllowedDiscountSar);
  const discountRatio = safeDiv(totalDiscountSar, rawTotalDiscountSar, 1);

  const effectiveVolumeDiscountSar = roundSar(volumeDiscountSar * discountRatio);
  const effectiveEarlyDiscountSar = roundSar(earlyPaymentDiscountSar * discountRatio);
  const effectiveContractDiscountSar = roundSar(contractDiscountSar * discountRatio);
  const effectiveAiDiscountSar = Math.max(
    0,
    totalDiscountSar -
      effectiveVolumeDiscountSar -
      effectiveEarlyDiscountSar -
      effectiveContractDiscountSar
  );

  const netGoodsSar = Math.max(0, grossGoodsSar - totalDiscountSar);
  const effectiveGoodsDiscountFactor = safeDiv(netGoodsSar, Math.max(1, grossGoodsSar), 1);

  const contractShortfallUnits =
    contractEngaged && totalOrderedUnits < FRAMEWORK_CONTRACT_MIN_UNITS
      ? FRAMEWORK_CONTRACT_MIN_UNITS - totalOrderedUnits
      : 0;
  const contractShortfallSar = roundSar(
    contractShortfallUnits * FRAMEWORK_SHORTFALL_PENALTY_PER_UNIT
  );

  const inspectionCostSar =
    draft.procurement.preShipmentInspection && totalOrderedUnits > 0
      ? roundSar(
          PRE_SHIPMENT_INSPECTION_FLAT + totalOrderedUnits * PRE_SHIPMENT_INSPECTION_PER_UNIT
        )
      : 0;

  const cifOceanFreightSar =
    draft.procurement.incoterms === 'CIF'
      ? roundSar(overseasUnits * FREIGHT_CONFIG.cifBundledOceanPerUnitSar * effectiveFreightMult)
      : 0;

  const procurementInvoiceSar = netGoodsSar + cifOceanFreightSar;
  const newNet60PayableSar =
    draft.procurement.paymentTerms === 'net60' ? procurementInvoiceSar : 0;
  const procurementUpfrontCashSar =
    (draft.procurement.paymentTerms === 'prepaid' ? procurementInvoiceSar : 0) +
    inspectionCostSar +
    contractShortfallSar;

  const procurementTotalActualCostSar =
    procurementInvoiceSar + inspectionCostSar + contractShortfallSar;

  const projectedNet60PayablesSar = existingFuturePayablesSar + newNet60PayableSar;

  // 3. Freight Split & Arrivals
  const freightSplit = allocateFreightAcrossSuppliers(
    economyUnits,
    standardUnits,
    draft.supplyChain.expressOceanUnits,
    draft.supplyChain.emergencyAirUnits
  );
  const economyOceanUnits = freightSplit.oceanEconomy + freightSplit.oceanStandard;
  const expressOceanUnits = freightSplit.expressEconomy + freightSplit.expressStandard;
  const emergencyAirUnits = freightSplit.airEconomy + freightSplit.airStandard;

  const rawOceanCostSar = economyOceanUnits * FREIGHT_CONFIG.economyOcean.costPerUnitSar;
  const rawExpressCostSar = expressOceanUnits * FREIGHT_CONFIG.expressOcean.costPerUnitSar;
  const rawAirCostSar = emergencyAirUnits * FREIGHT_CONFIG.emergencyAir.costPerUnitSar;

  const supplyChainFreightSar =
    draft.procurement.incoterms === 'CIF'
      ? roundSar(
          (expressOceanUnits *
            (FREIGHT_CONFIG.expressOcean.costPerUnitSar - FREIGHT_CONFIG.cifBundledOceanPerUnitSar) +
            emergencyAirUnits *
              (FREIGHT_CONFIG.emergencyAir.costPerUnitSar - FREIGHT_CONFIG.cifBundledOceanPerUnitSar)) *
            effectiveFreightMult
        )
      : roundSar((rawOceanCostSar + rawExpressCostSar + rawAirCostSar) * effectiveFreightMult);

  // Incoming arrivals this round:
  // (a) Prior inTransitQueue arriving this round
  const arrivingFromTransit = state.inTransitQueue.filter((s) => s.arrivalRound <= state.round);
  const stillInTransit = state.inTransitQueue.filter((s) => s.arrivalRound > state.round);

  // (b) Same-round arrivals: nearshore + emergency air
  const defectMultiplier =
    (draft.procurement.preShipmentInspection ? PRE_SHIPMENT_DEFECT_MULTIPLIER : 1) *
    modifiers.spoilageRiskMultiplier;
  const transitDamageMultiplier =
    (draft.supplyChain.packagingQcEnabled ? PACKAGING_QC_DAMAGE_MULTIPLIER : 1) *
    modifiers.spoilageRiskMultiplier;

  const newOceanShipments: InTransitShipment[] = [];
  if (freightSplit.oceanEconomy > 0) {
    newOceanShipments.push({
      id: `ship-r${state.round}-eco-oce`,
      supplier: 'economy',
      freightMode: 'economyOcean',
      units: freightSplit.oceanEconomy,
      unitCostSar: roundSar(SUPPLIER_CONFIG.economy.unitCostSar * effectiveGoodsDiscountFactor),
      arrivalRound: state.round + 1,
      defectRate: SUPPLIER_CONFIG.economy.baseDefectRate * defectMultiplier,
      transitDamageRate: FREIGHT_CONFIG.economyOcean.transitDamageRate,
      orderedRound: state.round,
    });
  }
  if (freightSplit.oceanStandard > 0) {
    newOceanShipments.push({
      id: `ship-r${state.round}-std-oce`,
      supplier: 'standard',
      freightMode: 'economyOcean',
      units: freightSplit.oceanStandard,
      unitCostSar: roundSar(SUPPLIER_CONFIG.standard.unitCostSar * effectiveGoodsDiscountFactor),
      arrivalRound: state.round + 1,
      defectRate: SUPPLIER_CONFIG.standard.baseDefectRate * defectMultiplier,
      transitDamageRate: FREIGHT_CONFIG.economyOcean.transitDamageRate,
      orderedRound: state.round,
    });
  }
  if (freightSplit.expressEconomy > 0) {
    newOceanShipments.push({
      id: `ship-r${state.round}-eco-exp`,
      supplier: 'economy',
      freightMode: 'expressOcean',
      units: freightSplit.expressEconomy,
      unitCostSar: roundSar(SUPPLIER_CONFIG.economy.unitCostSar * effectiveGoodsDiscountFactor),
      arrivalRound: state.round + 1,
      defectRate: SUPPLIER_CONFIG.economy.baseDefectRate * defectMultiplier,
      transitDamageRate: FREIGHT_CONFIG.expressOcean.transitDamageRate,
      orderedRound: state.round,
    });
  }
  if (freightSplit.expressStandard > 0) {
    newOceanShipments.push({
      id: `ship-r${state.round}-std-exp`,
      supplier: 'standard',
      freightMode: 'expressOcean',
      units: freightSplit.expressStandard,
      unitCostSar: roundSar(SUPPLIER_CONFIG.standard.unitCostSar * effectiveGoodsDiscountFactor),
      arrivalRound: state.round + 1,
      defectRate: SUPPLIER_CONFIG.standard.baseDefectRate * defectMultiplier,
      transitDamageRate: FREIGHT_CONFIG.expressOcean.transitDamageRate,
      orderedRound: state.round,
    });
  }

  let incomingDefectUnits = 0;
  let transitDamageUnits = 0;
  let spoilageCostSar = 0;
  const arrivedBatches: InventoryBatch[] = [];
  let totalArrivingUnits = 0;
  let arrivingOverseasUnits = 0;

  const processArrival = (
    id: string,
    units: number,
    unitCostSar: number,
    defectRate: number,
    transitDamageRate: number,
    isOverseas: boolean
  ): void => {
    if (units <= 0) return;
    totalArrivingUnits += units;
    if (isOverseas) {
      arrivingOverseasUnits += units;
    }
    const defects = Math.min(units, Math.round(units * clamp(defectRate, 0, 0.35)));
    const remainingAfterDefects = units - defects;
    const damaged = Math.min(
      remainingAfterDefects,
      Math.round(remainingAfterDefects * clamp(transitDamageRate, 0, 0.25))
    );
    const usable = Math.max(0, remainingAfterDefects - damaged);

    incomingDefectUnits += defects;
    transitDamageUnits += damaged;
    spoilageCostSar += (defects + damaged) * unitCostSar;

    if (usable > 0) {
      arrivedBatches.push({
        id,
        units: usable,
        unitCostSar,
        ageRounds: 0,
        sourceRound: state.round,
      });
    }
  };

  for (const ship of arrivingFromTransit) {
    processArrival(
      `arr-${ship.id}`,
      ship.units,
      ship.unitCostSar,
      ship.defectRate,
      ship.transitDamageRate * transitDamageMultiplier,
      true
    );
  }

  if (freightSplit.airEconomy > 0) {
    processArrival(
      `air-r${state.round}-eco`,
      freightSplit.airEconomy,
      roundSar(SUPPLIER_CONFIG.economy.unitCostSar * effectiveGoodsDiscountFactor),
      SUPPLIER_CONFIG.economy.baseDefectRate * defectMultiplier,
      FREIGHT_CONFIG.emergencyAir.transitDamageRate * transitDamageMultiplier,
      true
    );
  }
  if (freightSplit.airStandard > 0) {
    processArrival(
      `air-r${state.round}-std`,
      freightSplit.airStandard,
      roundSar(SUPPLIER_CONFIG.standard.unitCostSar * effectiveGoodsDiscountFactor),
      SUPPLIER_CONFIG.standard.baseDefectRate * defectMultiplier,
      FREIGHT_CONFIG.emergencyAir.transitDamageRate * transitDamageMultiplier,
      true
    );
  }
  if (nearshoreUnits > 0) {
    processArrival(
      `near-r${state.round}`,
      nearshoreUnits,
      roundSar(SUPPLIER_CONFIG.nearshore.unitCostSar * effectiveGoodsDiscountFactor),
      SUPPLIER_CONFIG.nearshore.baseDefectRate * defectMultiplier,
      0.005 * transitDamageMultiplier,
      false
    );
  }

  // 4. Storage Aging Spoilage on Opening Inventory Batches
  const baseAgingRate = draft.supplyChain.storageTier === 'climate' ? 0.012 : 0.055;
  const rotationMultiplier = draft.supplyChain.rotationPolicy === 'fefo' ? 0.45 : 1.0;

  let storageAgingUnits = 0;
  const usableOpeningBatches: InventoryBatch[] = [];
  for (const batch of state.inventoryBatches) {
    if (batch.units <= 0) continue;
    const ageFactor = clamp(batch.ageRounds, 1, 4);
    const rate = clamp(
      baseAgingRate * ageFactor * rotationMultiplier * modifiers.spoilageRiskMultiplier,
      0,
      0.45
    );
    const spoiled = Math.min(batch.units, Math.round(batch.units * rate));
    const usable = batch.units - spoiled;
    storageAgingUnits += spoiled;
    spoilageCostSar += spoiled * batch.unitCostSar;
    if (usable > 0) {
      usableOpeningBatches.push({ ...batch, units: usable });
    }
  }

  let workingInventory: InventoryBatch[] = [...usableOpeningBatches, ...arrivedBatches];
  // Sort order for consumption: FEFO consumes oldest (highest ageRounds) first; standard consumes newest first (LIFO-leaning suboptimal rotation)
  if (draft.supplyChain.rotationPolicy === 'fefo') {
    workingInventory.sort((a, b) => b.ageRounds - a.ageRounds || a.sourceRound - b.sourceRound);
  } else {
    workingInventory.sort((a, b) => a.ageRounds - b.ageRounds || b.sourceRound - a.sourceRound);
  }

  const totalUsableUnitsBeforeOverflow = workingInventory.reduce((sum, b) => sum + b.units, 0);
  const totalPoolBeforeSpoilage =
    state.inventoryBatches.reduce((sum, b) => sum + b.units, 0) + totalArrivingUnits;

  const totalSpoiledUnits = incomingDefectUnits + transitDamageUnits + storageAgingUnits;
  spoilageCostSar = roundSar(spoilageCostSar);
  const spoilagePct = roundPct(
    safeDiv(totalSpoiledUnits, Math.max(1, totalPoolBeforeSpoilage), 0) * 100
  );

  // Warehouse overflow: 3PL vs Forced Salvage Liquidation
  const overflowUnits = Math.max(0, totalUsableUnitsBeforeOverflow - OWNED_WAREHOUSE_CAPACITY);
  let external3plSar = 0;
  let salvageUnits = 0;
  let salvageProceedsSar = 0;
  let salvageLossSar = 0;

  if (overflowUnits > 0) {
    if (draft.supplyChain.enable3plOverflow) {
      external3plSar = roundSar(
        overflowUnits * EXTERNAL_3PL_COST_PER_UNIT * modifiers.wasteRiskMultiplier
      );
    } else {
      salvageUnits = overflowUnits;
      salvageProceedsSar = roundSar(salvageUnits * FORCED_SALVAGE_PRICE_PER_UNIT);
      // Consume salvage from inventory (oldest/excess)
      let remainingToSalvage = salvageUnits;
      let salvagedBookCost = 0;
      const afterSalvage: InventoryBatch[] = [];
      for (const batch of workingInventory) {
        if (remainingToSalvage <= 0) {
          afterSalvage.push(batch);
          continue;
        }
        const take = Math.min(batch.units, remainingToSalvage);
        remainingToSalvage -= take;
        salvagedBookCost += take * batch.unitCostSar;
        const left = batch.units - take;
        if (left > 0) {
          afterSalvage.push({ ...batch, units: left });
        }
      }
      workingInventory = afterSalvage;
      salvageLossSar = roundSar(Math.max(0, salvagedBookCost - salvageProceedsSar));
    }
  }

  const unitsAvailableForSale = workingInventory.reduce((sum, b) => sum + b.units, 0);

  // Supply Chain Departmental Cost
  const rotationCostSar =
    draft.supplyChain.rotationPolicy === 'fefo'
      ? roundSar(FEFO_BASE_COST + unitsAvailableForSale * FEFO_PER_UNIT_COST)
      : roundSar(STANDARD_ROTATION_BASE_COST + unitsAvailableForSale * STANDARD_ROTATION_PER_UNIT_COST);

  const storageCostSar =
    draft.supplyChain.storageTier === 'climate'
      ? roundSar(CLIMATE_STORAGE_BASE_COST + unitsAvailableForSale * CLIMATE_STORAGE_PER_UNIT_COST)
      : roundSar(ECONOMY_STORAGE_BASE_COST + unitsAvailableForSale * ECONOMY_STORAGE_PER_UNIT_COST);

  const customsCostSar =
    arrivingOverseasUnits > 0
      ? draft.supplyChain.customsTier === 'vip'
        ? roundSar(
            VIP_CUSTOMS_FLAT +
              arrivingOverseasUnits * (VIP_CUSTOMS_PER_UNIT + VIP_CUSTOMS_DEMURRAGE_PER_UNIT)
          )
        : roundSar(
            STANDARD_CUSTOMS_FLAT +
              arrivingOverseasUnits *
                (STANDARD_CUSTOMS_PER_UNIT + STANDARD_CUSTOMS_DEMURRAGE_PER_UNIT)
          )
      : 0;

  const packagingQcCostSar =
    draft.supplyChain.packagingQcEnabled && totalArrivingUnits > 0
      ? roundSar(PACKAGING_QC_FLAT_COST + totalArrivingUnits * PACKAGING_QC_PER_UNIT_COST)
      : 0;

  const supplyChainActualCostSar =
    rotationCostSar +
    storageCostSar +
    supplyChainFreightSar +
    customsCostSar +
    packagingQcCostSar +
    external3plSar;

  // 5. Sales, Demand, Pricing & Marketing
  const {
    nominalForecastUnits,
    sellingPriceSar,
    promoDiscountPct,
    b2bSharePct,
    performanceAdsSar,
    brandBuildingSar,
    emergencyClearance,
  } = draft.salesMarketing;

  const baseMarketDemand = 4_200 + (state.round - 1) * 140;
  const priceFactor = Math.pow(REFERENCE_SELLING_PRICE / sellingPriceSar, 1.45);
  const promoFactor = 1 + promoDiscountPct * 1.6;
  const perfMarketingFactor = 1 + 0.24 * (1 - Math.exp(-performanceAdsSar / 55_000));
  const brandMarketingFactor = 1 + 0.12 * (1 - Math.exp(-brandBuildingSar / 50_000));
  const creditPolicy = CUSTOMER_CREDIT_TERMS[draft.finance.customerCreditPolicy];
  const reputationFactor = 0.72 + 0.4 * (state.reputation / 100);
  const rotationTurnoverFactor = draft.supplyChain.rotationPolicy === 'fefo' ? 1.05 : 0.96;
  const availabilityFactor =
    unitsAvailableForSale < 1_000 ? 0.82 + 0.18 * (unitsAvailableForSale / 1_000) : 1.0;

  const actualDemand = Math.max(
    0,
    Math.round(
      baseMarketDemand *
        priceFactor *
        promoFactor *
        perfMarketingFactor *
        brandMarketingFactor *
        creditPolicy.demandMultiplier *
        reputationFactor *
        rotationTurnoverFactor *
        availabilityFactor *
        modifiers.marketDemandMultiplier *
        demandNoise
    )
  );

  const b2bUnitsDemand = Math.round(actualDemand * b2bSharePct);
  const b2cUnitsDemand = Math.max(0, actualDemand - b2bUnitsDemand);

  const b2bUnitsSold = Math.min(unitsAvailableForSale, b2bUnitsDemand);
  const b2bShortfallUnits = Math.max(0, b2bUnitsDemand - b2bUnitsSold);
  const b2bSlaPenaltySar = roundSar(
    b2bShortfallUnits * B2B_SLA_PENALTY_PER_UNIT * modifiers.wasteRiskMultiplier
  );

  const remainingAfterB2b = Math.max(0, unitsAvailableForSale - b2bUnitsSold);
  const b2cUnitsSold = Math.min(remainingAfterB2b, b2cUnitsDemand);

  const regularUnitsSold = b2bUnitsSold + b2cUnitsSold;
  const remainingAfterRegular = Math.max(0, unitsAvailableForSale - regularUnitsSold);

  const clearanceUnitsSold =
    emergencyClearance && remainingAfterRegular > 0
      ? Math.max(1, Math.round(remainingAfterRegular * 0.45))
      : 0;
  const totalUnitsSold = regularUnitsSold + clearanceUnitsSold;

  // Consume sold units from workingInventory & compute exact COGS
  let remainingToSell = totalUnitsSold;
  let soldCogsSar = 0;
  const endingBatches: InventoryBatch[] = [];
  for (const batch of workingInventory) {
    if (remainingToSell <= 0) {
      endingBatches.push({ ...batch, ageRounds: batch.ageRounds + 1 });
      continue;
    }
    const take = Math.min(batch.units, remainingToSell);
    remainingToSell -= take;
    soldCogsSar += take * batch.unitCostSar;
    const left = batch.units - take;
    if (left > 0) {
      endingBatches.push({ ...batch, units: left, ageRounds: batch.ageRounds + 1 });
    }
  }
  soldCogsSar = roundSar(soldCogsSar);

  const clearanceFeeSar = emergencyClearance ? EMERGENCY_CLEARANCE_FEE : 0;
  const grossRegularRevenueSar = roundSar(regularUnitsSold * sellingPriceSar);
  const promoDiscountAmountSar = roundSar(grossRegularRevenueSar * promoDiscountPct);
  const netRegularRevenueSar = grossRegularRevenueSar - promoDiscountAmountSar;

  const clearanceUnitPrice = sellingPriceSar * (1 - EMERGENCY_CLEARANCE_DISCOUNT);
  const clearanceRevenueSar = roundSar(clearanceUnitsSold * clearanceUnitPrice);
  const clearanceDiscountImpactSar = roundSar(
    clearanceUnitsSold * sellingPriceSar * EMERGENCY_CLEARANCE_DISCOUNT
  );

  const grossRevenueSar = grossRegularRevenueSar + roundSar(clearanceUnitsSold * sellingPriceSar);
  const netRevenueSar = netRegularRevenueSar + clearanceRevenueSar;

  // Customer credit split: immediate cash vs Round N+1 receivable
  const deferredRevenueSar = roundSar(netRevenueSar * creditPolicy.deferredShare);
  const immediateSalesCashSar = netRevenueSar - deferredRevenueSar;
  const newReceivables: ReceivableEntry[] =
    deferredRevenueSar > 0
      ? [
          {
            id: `rec-r${state.round}`,
            dueRound: state.round + 1,
            grossAmountSar: deferredRevenueSar,
            expectedBadDebtRate: creditPolicy.badDebtRate,
            sourceRound: state.round,
          },
        ]
      : [];

  // Stockout wasted performance ads
  const unfulfilledDemand = Math.max(0, actualDemand - regularUnitsSold);
  const stockoutShare = actualDemand > 0 ? clamp(unfulfilledDemand / actualDemand, 0, 1) : 0;
  const wastedAdSpendSar = roundSar(
    performanceAdsSar * stockoutShare * modifiers.wasteRiskMultiplier
  );

  const salesMarketingActualCostSar =
    performanceAdsSar + brandBuildingSar + clearanceFeeSar + b2bSlaPenaltySar;

  // Finance actual department cost
  const financeBudgetedCostSar =
    FIXED_OVERHEAD_PER_ROUND +
    roundSar(state.debtBalanceSar * (DEFAULT_BASE_ANNUAL_INTEREST_RATE / 6)) +
    hedgingCostSar;
  const financeActualCostSar =
    FIXED_OVERHEAD_PER_ROUND + interestPaidSar + hedgingCostSar + carryoverBadDebtWriteOffSar;

  // Total Waste
  const totalWasteSar =
    wastedAdSpendSar +
    external3plSar +
    contractShortfallSar +
    b2bSlaPenaltySar +
    salvageLossSar;

  const referenceCostBasis = Math.max(
    1,
    netRevenueSar + soldCogsSar + supplyChainActualCostSar + salesMarketingActualCostSar
  );
  const wastePct = roundPct(safeDiv(totalWasteSar, referenceCostBasis, 0) * 100);

  // 6. Cash Flow Reconciliation & Ending Cash
  const upfrontDraftCommitmentsSar =
    procurementUpfrontCashSar +
    supplyChainActualCostSar +
    (performanceAdsSar + brandBuildingSar + clearanceFeeSar + b2bSlaPenaltySar) +
    hedgingCostSar;

  const cashInflowsSar =
    receivablesCollectedSar +
    immediateSalesCashSar +
    salvageProceedsSar +
    draft.finance.creditLineDrawdownSar +
    shortTermDrawdownSar;

  const cashOutflowsSar =
    payablesPaidNowSar +
    FIXED_OVERHEAD_PER_ROUND +
    interestPaidSar +
    loanInstallmentDueSar +
    effectiveCreditRepaymentSar +
    upfrontDraftCommitmentsSar;

  const endingCashSar = state.cashSar + cashInflowsSar - cashOutflowsSar;

  // 7. Financial P&L and Margins
  // Note: operatingExpensesSar includes all non-COGS period costs (avoiding double-counting procurement goods inventory)
  const operatingExpensesSar =
    FIXED_OVERHEAD_PER_ROUND +
    supplyChainActualCostSar +
    salesMarketingActualCostSar +
    inspectionCostSar +
    contractShortfallSar +
    hedgingCostSar +
    interestPaidSar +
    carryoverBadDebtWriteOffSar +
    spoilageCostSar +
    salvageLossSar;

  const grossProfitSar = netRevenueSar - soldCogsSar;
  const netProfitSar = grossProfitSar - operatingExpensesSar;

  // 8. Nominal vs Actual Metrics (All 13 Metrics)
  const avgOpeningUnitCost =
    workingInventory.length > 0
      ? safeDiv(
          workingInventory.reduce((s, b) => s + b.units * b.unitCostSar, 0),
          Math.max(1, unitsAvailableForSale),
          STARTING_INVENTORY_UNIT_COST
        )
      : STARTING_INVENTORY_UNIT_COST;

  const nominalPlannedRevenueSar = nominalForecastUnits * sellingPriceSar;
  const nominalPlannedCogsSar = nominalForecastUnits * avgOpeningUnitCost;
  const nominalPlannedOpexSar =
    draft.finance.supplyChainBudgetCapSar +
    draft.finance.salesMarketingBudgetCapSar +
    financeBudgetedCostSar;
  const nominalPlannedProfitSar =
    nominalPlannedRevenueSar - nominalPlannedCogsSar - nominalPlannedOpexSar;
  const nominalProfitMarginPct = roundPct(
    clamp(safeDiv(nominalPlannedProfitSar, Math.max(1, nominalPlannedRevenueSar), 0) * 100, -100, 90)
  );

  const actualProfitMarginPct = roundPct(
    clamp(safeDiv(netProfitSar, Math.max(1, netRevenueSar), -1) * 100, -150, 90)
  );

  // Sales Rate % (shared denominator so Nominal vs Actual comparison is apples-to-apples)
  const salesRateBase = Math.max(unitsAvailableForSale, nominalForecastUnits, 1);
  const nominalSalesRatePct = roundPct((nominalForecastUnits / salesRateBase) * 100);
  const actualSalesRatePct = roundPct(clamp((totalUnitsSold / salesRateBase) * 100, 0, 100));

  // Margin Bridge Waterfall (reconciles cleanly from nominalProfitMarginPct to actualProfitMarginPct)
  const marginBridgeBase = Math.max(1, netRevenueSar);
  const discountBridgePct = roundPct((totalDiscountSar / marginBridgeBase) * 100);
  const promoBridgePct = -roundPct(
    ((promoDiscountAmountSar + clearanceDiscountImpactSar) / marginBridgeBase) * 100
  );
  const spoilageBridgePct = -roundPct((spoilageCostSar / marginBridgeBase) * 100);
  const wasteBridgePct = -roundPct((totalWasteSar / marginBridgeBase) * 100);
  const interestBridgePct = -roundPct((interestPaidSar / marginBridgeBase) * 100);

  const explainedSum =
    nominalProfitMarginPct +
    discountBridgePct +
    promoBridgePct +
    spoilageBridgePct +
    wasteBridgePct +
    interestBridgePct;
  const opsVarianceBridgePct = roundPct(actualProfitMarginPct - explainedSum);

  const marginBridge: MarginBridgeStep[] = [
    {
      id: 'nominal',
      labelAr: 'الهامش الاسمي المخطط',
      deltaPct: nominalProfitMarginPct,
      type: 'base',
    },
    {
      id: 'supplierDiscounts',
      labelAr: 'خصومات الموردين',
      deltaPct: discountBridgePct,
      type: 'positive',
    },
    {
      id: 'promoDiscounts',
      labelAr: 'الخصومات الترويجية والتصفية',
      deltaPct: promoBridgePct,
      type: promoBridgePct >= 0 ? 'positive' : 'negative',
    },
    {
      id: 'spoilage',
      labelAr: 'خسائر التلف',
      deltaPct: spoilageBridgePct,
      type: 'negative',
    },
    {
      id: 'waste',
      labelAr: 'خسائر الهدر',
      deltaPct: wasteBridgePct,
      type: 'negative',
    },
    {
      id: 'interest',
      labelAr: 'فوائد التمويل',
      deltaPct: interestBridgePct,
      type: 'negative',
    },
    {
      id: 'opsVariance',
      labelAr: 'انحراف التكاليف والحجم',
      deltaPct: opsVarianceBridgePct,
      type: opsVarianceBridgePct >= 0 ? 'positive' : 'negative',
    },
    {
      id: 'actual',
      labelAr: 'هامش الربح الفعلي',
      deltaPct: actualProfitMarginPct,
      type: 'total',
    },
  ];

  // Department Budgeted vs Actual & Trial Balances
  const budgetedCostByDepartment: Record<DepartmentRole, number> = {
    finance: financeBudgetedCostSar,
    supplyChain: draft.finance.supplyChainBudgetCapSar,
    salesMarketing: draft.finance.salesMarketingBudgetCapSar,
    procurement: draft.finance.procurementBudgetCapSar,
  };

  const actualCostByDepartment: Record<DepartmentRole, number> = {
    finance: financeActualCostSar,
    supplyChain: supplyChainActualCostSar,
    salesMarketing: salesMarketingActualCostSar,
    procurement: procurementTotalActualCostSar,
  };

  const departmentTrialBalances = {} as Record<DepartmentRole, DepartmentTrialBalance>;
  for (const dept of DEPARTMENT_ORDER) {
    const budgeted = budgetedCostByDepartment[dept];
    const actual = actualCostByDepartment[dept];
    const varianceSar = actual - budgeted;
    const variancePct = roundPct(safeDiv(varianceSar, Math.max(1, budgeted), 0) * 100);
    const utilizationPct = roundPct(safeDiv(actual, Math.max(1, budgeted), 0) * 100);
    const eff = computeEfficiencyRating(budgeted, actual);
    departmentTrialBalances[dept] = {
      department: dept,
      labelAr: DEPARTMENT_LABELS_AR[dept],
      budgetedCostSar: budgeted,
      actualCostSar: actual,
      varianceSar,
      variancePct,
      utilizationPct,
      efficiencyRating: eff.rating,
      efficiencyScore: eff.score,
    };
  }

  // Ending Balance Sheet, Debt-to-Equity & Next-Round Interest Rate
  const endingInventoryUnits = endingBatches.reduce((sum, b) => sum + b.units, 0);
  const endingInventoryValueSar = roundSar(
    endingBatches.reduce((sum, b) => sum + b.units * b.unitCostSar, 0)
  );
  const nextInTransitQueue = [...stillInTransit, ...newOceanShipments];
  const endingInTransitUnits = nextInTransitQueue.reduce((sum, s) => sum + s.units, 0);
  const endingInTransitValueSar = roundSar(
    nextInTransitQueue.reduce((sum, s) => sum + s.units * s.unitCostSar, 0)
  );
  const nextPayablesQueue = [
    ...payablesRemaining,
    ...(newNet60PayableSar > 0
      ? [
          {
            id: `pay-r${state.round}`,
            dueRound: state.round + 1,
            amountSar: newNet60PayableSar,
            sourceRound: state.round,
            descriptionAr: `مستحقات موردين آجل 60 يوم - الجولة ${state.round}`,
          } satisfies PayableEntry,
        ]
      : []),
  ];
  const nextReceivablesQueue = [...receivablesRemaining, ...newReceivables];

  const endingPayablesValueSar = nextPayablesQueue.reduce((sum, p) => sum + p.amountSar, 0);
  const endingReceivablesValueSar = nextReceivablesQueue.reduce(
    (sum, r) => sum + r.grossAmountSar,
    0
  );

  const endingDebtBalanceSar = Math.max(0, creditBalanceAfterChanges + totalNewShortTermPrincipal);
  const endingEquitySar = Math.max(
    250_000,
    roundSar(
      endingCashSar +
        endingInventoryValueSar +
        endingInTransitValueSar +
        endingReceivablesValueSar -
        endingDebtBalanceSar -
        endingPayablesValueSar
    )
  );

  const debtToEquityRatio = roundPct(safeDiv(endingDebtBalanceSar, endingEquitySar, 0), 3);
  const nextRoundAnnualInterestRate = clamp(
    DEFAULT_BASE_ANNUAL_INTEREST_RATE + debtToEquityRatio * 0.065 + effectiveInterestDelta,
    MIN_ANNUAL_INTEREST_RATE,
    MAX_ANNUAL_INTEREST_RATE
  );

  const avgInventoryUnits = Math.max(
    1,
    (unitsAvailableForSale + endingInventoryUnits) / 2
  );
  const inventoryTurnoverRate = roundPct(safeDiv(totalUnitsSold, avgInventoryUnits, 0), 2);
  const demandFulfillmentRatePct = roundPct(
    clamp(safeDiv(regularUnitsSold, Math.max(1, actualDemand), 1) * 100, 0, 100)
  );

  // Reputation Update
  const fulfillmentDelta =
    demandFulfillmentRatePct >= 95 ? 2.5 : demandFulfillmentRatePct < 75 ? -4.5 : -1.0;
  const brandDelta = Math.min(3.0, brandBuildingSar / 35_000);
  const slaDelta = b2bShortfallUnits > 0 ? -Math.min(5, b2bShortfallUnits / 300) : 1.0;
  const spoilageRepDelta = spoilagePct > 6 ? -2.0 : 0.5;
  const reputationAfter = roundPct(
    clamp(
      state.reputation + fulfillmentDelta + brandDelta + slaDelta + spoilageRepDelta,
      REPUTATION_MIN,
      REPUTATION_MAX
    ),
    1
  );

  // Hard Guardrails Validation
  const blockingErrors: BlockingError[] = [];

  if (totalOrderedUnits > MAX_ORDER_UNITS_PER_ROUND) {
    blockingErrors.push({
      code: 'MAX_ORDER_UNITS_EXCEEDED',
      department: 'procurement',
      amountSar: totalOrderedUnits - MAX_ORDER_UNITS_PER_ROUND,
      messageAr: `إجمالي الكمية المطلوبة (${totalOrderedUnits.toLocaleString('en-US')} وحدة) يتجاوز الحد الأقصى للجولة (${MAX_ORDER_UNITS_PER_ROUND.toLocaleString('en-US')} وحدة).`,
      fixHintAr: 'خفّض كميات الشراء عبر الموردين لتكون ضمن سقف 15,000 وحدة.',
    });
  }

  if (creditBalanceAfterChanges > MAX_CREDIT_LINE) {
    blockingErrors.push({
      code: 'CREDIT_LINE_LIMIT_EXCEEDED',
      department: 'finance',
      amountSar: creditBalanceAfterChanges - MAX_CREDIT_LINE,
      messageAr: `رصيد التسهيل الائتماني الدوار يتجاوز السقف المسموح (${MAX_CREDIT_LINE.toLocaleString('en-US')} ر.س).`,
      fixHintAr: 'قلّل السحب الائتماني الجديد أو سدد جزءاً من الرصيد القائم.',
    });
  }

  if (totalNewShortTermPrincipal > MAX_SHORT_TERM_LOAN) {
    blockingErrors.push({
      code: 'SHORT_TERM_LOAN_LIMIT_EXCEEDED',
      department: 'finance',
      amountSar: totalNewShortTermPrincipal - MAX_SHORT_TERM_LOAN,
      messageAr: `إجمالي القروض قصيرة الأجل يتجاوز السقف المسموح (${MAX_SHORT_TERM_LOAN.toLocaleString('en-US')} ر.س).`,
      fixHintAr: 'خفّض مبلغ القرض قصير الأجل المطلوب.',
    });
  }

  if (projectedNet60PayablesSar > MAX_SUPPLIER_NET60_CAP) {
    const excess = projectedNet60PayablesSar - MAX_SUPPLIER_NET60_CAP;
    blockingErrors.push({
      code: 'SUPPLIER_CREDIT_LIMIT_EXCEEDED',
      department: 'procurement',
      amountSar: excess,
      messageAr: `تجاوز سقف الائتمان الآجل للموردين (Net-60) بمقدار ${excess.toLocaleString('en-US')} ر.س فوق الحد الأقصى (1,500,000 ر.س).`,
      fixHintAr: 'حوّل شروط الدفع إلى الدفع المسبق أو قلّل كميات الشراء الآجل.',
    });
  }

  if (upfrontDraftCommitmentsSar > startingLiquiditySar) {
    const deficit = upfrontDraftCommitmentsSar - startingLiquiditySar;
    blockingErrors.push({
      code: 'INSUFFICIENT_LIQUIDITY',
      department: 'finance',
      amountSar: deficit,
      messageAr: `عجز في السيولة الفورية بمقدار ${deficit.toLocaleString('en-US')} ر.س: الالتزامات النقدية الفورية (${upfrontDraftCommitmentsSar.toLocaleString('en-US')} ر.س) تتجاوز السيولة المتاحة (${startingLiquiditySar.toLocaleString('en-US')} ر.س).`,
      fixHintAr:
        'اسحب من خط الائتمان، أو حوّل المشتريات إلى آجل Net-60، أو خفّض كميات الطلب والتسويق.',
    });
  }

  if (draft.finance.enforceStrictCaps) {
    const cappedDepartments: DepartmentRole[] = ['procurement', 'supplyChain', 'salesMarketing'];
    for (const dept of cappedDepartments) {
      const cap = budgetedCostByDepartment[dept];
      const projected = actualCostByDepartment[dept];
      if (projected > cap) {
        const excess = projected - cap;
        blockingErrors.push({
          code: 'BUDGET_CAP_EXCEEDED',
          department: dept,
          amountSar: excess,
          messageAr: `تجاوز سقف ميزانية ${DEPARTMENT_LABELS_AR[dept]} بمقدار ${excess.toLocaleString('en-US')} ر.س (الفعلي ${projected.toLocaleString('en-US')} ر.س مقابل المعتمد ${cap.toLocaleString('en-US')} ر.س).`,
          fixHintAr: `خفّض مصروفات ${DEPARTMENT_LABELS_AR[dept]} أو اطلب من المالية رفع السقف المعتمد.`,
        });
      }
    }
  }

  const metrics: ThirteenMetrics = {
    nominalBudgetedDemand: nominalForecastUnits,
    actualDemand,
    nominalSalesRatePct,
    actualSalesRatePct,
    budgetedCostByDepartment,
    actualCostByDepartment,
    departmentTrialBalances,
    nominalProfitMarginPct,
    actualProfitMarginPct,
    wastePct,
    wasteBreakdown: {
      wastedAdSpendSar,
      external3plSar,
      contractShortfallSar,
      b2bSlaPenaltySar,
      salvageLossSar,
      totalWasteSar,
    },
    spoilagePct,
    spoilageBreakdown: {
      incomingDefectUnits,
      storageAgingUnits,
      transitDamageUnits,
      totalSpoiledUnits,
      spoilageCostSar,
    },
    supplierDiscounts: {
      totalSar: totalDiscountSar,
      effectivePct: roundPct(safeDiv(totalDiscountSar, Math.max(1, grossGoodsSar), 0) * 100),
      volumeDiscountSar: effectiveVolumeDiscountSar,
      earlyPaymentDiscountSar: effectiveEarlyDiscountSar,
      contractDiscountSar: effectiveContractDiscountSar,
      aiBonusDiscountSar: effectiveAiDiscountSar,
    },
    financingInterestRate: {
      annualRatePct: roundPct(effectiveAnnualRate * 100),
      roundRatePct: roundPct(roundInterestRate * 100, 3),
      interestPaidSar,
      debtToEquityRatio,
      nextRoundProjectedAnnualRatePct: roundPct(nextRoundAnnualInterestRate * 100),
    },
  };

  const financials: RoundFinancialSummary = {
    startingCashSar: state.cashSar,
    endingCashSar,
    cashInflowsSar,
    cashOutflowsSar,
    grossRevenueSar,
    netRevenueSar,
    cogsSar: soldCogsSar,
    grossProfitSar,
    operatingExpensesSar,
    netProfitSar,
    unitsAvailableForSale,
    unitsArrivedThisRound: totalArrivingUnits,
    unitsOrderedThisRound: totalOrderedUnits,
    unitsSold: totalUnitsSold,
    b2bUnitsDemand,
    b2bUnitsSold,
    b2bShortfallUnits,
    b2cUnitsSold,
    clearanceUnitsSold,
    salvageUnits,
    endingInventoryUnits,
    endingInTransitUnits,
    inventoryTurnoverRate,
    demandFulfillmentRatePct,
    endingDebtBalanceSar,
    endingEquitySar,
    marginBridge,
  };

  const preliminaryReport: RoundSettlementReport = {
    round: state.round,
    draft,
    modifiersUsed: modifiers,
    metrics,
    financials,
    reputationAfter,
    scoreAfter: 0,
  };

  const nextHistory = [...state.history, preliminaryReport];

  const nextFrameworkContract = (() => {
    if (contractWasActive) {
      const rem = state.frameworkContract.roundsRemaining - 1;
      return {
        ...state.frameworkContract,
        active: rem > 0,
        roundsRemaining: Math.max(0, rem),
      };
    }
    if (draft.procurement.contractType === 'framework') {
      return {
        active: true,
        roundsRemaining: FRAMEWORK_CONTRACT_ROUNDS - 1,
        minUnitsPerRound: FRAMEWORK_CONTRACT_MIN_UNITS,
        discountPct: FRAMEWORK_CONTRACT_DISCOUNT,
        shortfallPenaltyPerUnitSar: FRAMEWORK_SHORTFALL_PENALTY_PER_UNIT,
      };
    }
    return { ...state.frameworkContract };
  })();

  const provisionalNextState: TeamState = {
    ...state,
    round: Math.min(TOTAL_ROUNDS, state.round + 1),
    isCompleted: state.round >= TOTAL_ROUNDS,
    cashSar: endingCashSar,
    creditLineBalanceSar: creditBalanceAfterChanges,
    shortTermLoans: updatedShortTermLoans,
    debtBalanceSar: endingDebtBalanceSar,
    currentAnnualInterestRate: nextRoundAnnualInterestRate,
    reputation: reputationAfter,
    inventoryBatches: endingBatches,
    inTransitQueue: nextInTransitQueue,
    payablesQueue: nextPayablesQueue,
    receivablesQueue: nextReceivablesQueue,
    frameworkContract: nextFrameworkContract,
    draft,
    approvals: createEmptyApprovals(),
    history: nextHistory,
  };

  const scoreAfter = computeTeamScore(provisionalNextState);
  preliminaryReport.scoreAfter = scoreAfter;

  return {
    normalizedDraft: draft,
    startingLiquiditySar,
    upfrontDraftCommitmentsSar,
    projectedNet60PayablesSar,
    projectedDepartmentCosts: actualCostByDepartment,
    blockingErrors,
    report: preliminaryReport,
    nextState: provisionalNextState,
  };
}

export function evaluateDraftPreview(state: TeamState, draft: TeamDraft): DraftPreviewResult {
  const exec = runSimulation(state, draft, { isPreview: true, roomSeed: 'preview' });
  return {
    canApprove: exec.blockingErrors.length === 0,
    blockingErrors: exec.blockingErrors,
    startingLiquiditySar: exec.startingLiquiditySar,
    upfrontDraftCommitmentsSar: exec.upfrontDraftCommitmentsSar,
    liquidityHeadroomSar: exec.startingLiquiditySar - exec.upfrontDraftCommitmentsSar,
    projectedNet60PayablesSar: exec.projectedNet60PayablesSar,
    projectedDepartmentCosts: exec.projectedDepartmentCosts,
    projectedReport: exec.report,
  };
}

export function settleRound(
  state: TeamState,
  draft: TeamDraft,
  roomSeed = 'iradi-room'
): {
  nextState: TeamState;
  report: RoundSettlementReport;
  preview: DraftPreviewResult;
} {
  const preview = evaluateDraftPreview(state, draft);
  const exec = runSimulation(state, draft, { isPreview: false, roomSeed });
  return {
    nextState: exec.nextState,
    report: exec.report,
    preview,
  };
}

export function computeTeamScore(state: TeamState): number {
  if (state.history.length === 0) {
    return 0;
  }
  const cumulativeProfit = state.history.reduce((sum, r) => sum + r.financials.netProfitSar, 0);
  const avgFulfillment = safeDiv(
    state.history.reduce((sum, r) => sum + r.financials.demandFulfillmentRatePct, 0),
    state.history.length,
    0
  );
  const avgSpoilage = safeDiv(
    state.history.reduce((sum, r) => sum + r.metrics.spoilagePct, 0),
    state.history.length,
    0
  );
  const avgWaste = safeDiv(
    state.history.reduce((sum, r) => sum + r.metrics.wastePct, 0),
    state.history.length,
    0
  );
  const avgMargin = safeDiv(
    state.history.reduce((sum, r) => sum + r.metrics.actualProfitMarginPct, 0),
    state.history.length,
    0
  );

  const profitScore = cumulativeProfit / 12_000;
  const cashHealthBonus = (state.cashSar - state.debtBalanceSar) / 40_000;
  const reputationScore = state.reputation * 1.4;
  const executionScore = avgFulfillment * 0.8 + avgMargin * 1.6 - (avgSpoilage + avgWaste) * 2.5;

  return roundPct(Math.max(0, 100 + profitScore + cashHealthBonus + reputationScore + executionScore), 1);
}

export function computeLeaderboard(teams: TeamState[]): LeaderboardEntry[] {
  const entries = teams.map((team) => {
    const preview = evaluateDraftPreview(team, team.draft);
    const cumulativeNetProfitSar = roundSar(
      team.history.reduce((sum, r) => sum + r.financials.netProfitSar, 0)
    );
    const averageActualMarginPct = roundPct(
      safeDiv(
        team.history.reduce((sum, r) => sum + r.metrics.actualProfitMarginPct, 0),
        Math.max(1, team.history.length),
        0
      )
    );
    const allApproved = DEPARTMENT_ORDER.every((d) => team.approvals[d]);
    return {
      rank: 0,
      teamId: team.teamId,
      teamName: team.teamName,
      score: computeTeamScore(team),
      cashSar: team.cashSar,
      cumulativeNetProfitSar,
      averageActualMarginPct,
      reputation: team.reputation,
      round: team.round,
      allApproved,
      hasBlockingError: !preview.canApprove,
    };
  });

  entries.sort((a, b) => b.score - a.score || b.cumulativeNetProfitSar - a.cumulativeNetProfitSar);
  return entries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}

export function computeDepartmentAwards(teams: TeamState[]): DepartmentAward[] {
  return DEPARTMENT_ORDER.map((dept) => {
    let bestTeam = teams[0];
    let bestScore = -1;

    for (const team of teams) {
      if (team.history.length === 0) continue;
      const avgEff = safeDiv(
        team.history.reduce((sum, r) => sum + r.metrics.departmentTrialBalances[dept].efficiencyScore, 0),
        team.history.length,
        0
      );
      if (avgEff > bestScore) {
        bestScore = avgEff;
        bestTeam = team;
      }
    }

    return {
      department: dept,
      labelAr: DEPARTMENT_LABELS_AR[dept],
      winnerTeamId: bestTeam?.teamId ?? '',
      winnerTeamName: bestTeam?.teamName ?? '—',
      efficiencyScore: bestScore >= 0 ? roundPct(bestScore, 1) : 0,
      summaryAr:
        bestScore >= 0
          ? `أعلى كفاءة تشغيلية والتزام بميزانية ${DEPARTMENT_LABELS_AR[dept]} (${roundPct(bestScore, 1)}%)`
          : 'بانتظار استكمال الجولة الأولى لتقييم الأداء',
    };
  });
}
