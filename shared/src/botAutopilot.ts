import {
  FRAMEWORK_CONTRACT_MIN_UNITS,
  MAX_CREDIT_LINE,
  MAX_ORDER_UNITS_PER_ROUND,
  MAX_SHORT_TERM_LOAN,
  MAX_SUPPLIER_NET60_CAP,
  OWNED_WAREHOUSE_CAPACITY,
  PRICE_MAX,
  PRICE_MIN,
} from './constants.js';
import { evaluateDraftPreview } from './engine.js';
import type { DepartmentRole, TeamDraft, TeamState } from './types.js';

function snap100(value: number, min = 0, max = MAX_ORDER_UNITS_PER_ROUND): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped / 100) * 100;
}

function snapStep(value: number, step: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.min(max, Math.max(min, Math.round(clamped / step) * step));
}

/**
 * Computes sensible, budget-compliant decisions ONLY for departments in `botRoles`.
 * Never modifies human-controlled department slices, and guarantees valid, non-blocking
 * draft adjustments whenever bot-owned roles have capacity to fix blocking errors.
 */
export function computeSmartBotDraft(
  state: TeamState,
  botRoles: ReadonlySet<DepartmentRole>
): TeamDraft {
  const draft: TeamDraft = structuredClone(state.draft);
  if (botRoles.size === 0) return draft;

  const openingUnits = state.inventoryBatches.reduce((sum, b) => sum + b.units, 0);
  const arrivingUnits = state.inTransitQueue
    .filter((s) => s.arrivalRound <= state.round)
    .reduce((sum, s) => sum + s.units, 0);
  const nextRoundInTransit = state.inTransitQueue
    .filter((s) => s.arrivalRound > state.round)
    .reduce((sum, s) => sum + s.units, 0);

  const availableBeforeNewOrder = openingUnits + arrivingUnits;
  const demandMult = state.activeModifiers.marketDemandMultiplier;
  const freightMult = state.activeModifiers.freightCostMultiplier;
  const cashTight = state.cashSar < 850_000;

  // 1. Sales & Marketing Bot
  if (botRoles.has('salesMarketing')) {
    const baseTarget = Math.round(3_600 * demandMult);
    const targetSales = Math.min(
      Math.max(1_800, baseTarget),
      Math.max(1_800, availableBeforeNewOrder + 1_200)
    );
    const excessStock = availableBeforeNewOrder - targetSales;

    draft.salesMarketing.nominalForecastUnits = snap100(targetSales, 1_200, 10_000);
    draft.salesMarketing.sellingPriceSar = snapStep(
      excessStock > 1_200 ? 375 : demandMult > 1.08 ? 410 : 395,
      5,
      PRICE_MIN,
      PRICE_MAX
    );
    draft.salesMarketing.promoDiscountPct = excessStock > 1_500 ? 0.08 : 0.03;
    draft.salesMarketing.b2bSharePct = availableBeforeNewOrder >= 2_400 ? 0.45 : 0.3;
    draft.salesMarketing.performanceAdsSar = cashTight ? 25_000 : 45_000;
    draft.salesMarketing.brandBuildingSar = cashTight ? 15_000 : 25_000;
    draft.salesMarketing.emergencyClearance = excessStock > 2_800;

    // Respect human Finance cap if strict caps are enforced and finance is human
    if (!botRoles.has('finance') && draft.finance.enforceStrictCaps) {
      const cap = draft.finance.salesMarketingBudgetCapSar;
      if (draft.salesMarketing.performanceAdsSar + draft.salesMarketing.brandBuildingSar > cap) {
        draft.salesMarketing.performanceAdsSar = snapStep(Math.floor(cap * 0.55), 5_000, 0, 150_000);
        draft.salesMarketing.brandBuildingSar = snapStep(Math.floor(cap * 0.35), 5_000, 0, 100_000);
      }
    }
  }

  // 2. Procurement Bot
  if (botRoles.has('procurement')) {
    const projectedDemand = draft.salesMarketing.nominalForecastUnits;
    const minNeededForFramework = state.frameworkContract.active
      ? FRAMEWORK_CONTRACT_MIN_UNITS
      : 0;

    const targetStockForNextRound = Math.max(2_200, Math.round(projectedDemand * 1.05));
    const currentProjectedCarryover = Math.max(0, availableBeforeNewOrder - projectedDemand);
    let orderTotal = Math.max(
      minNeededForFramework,
      targetStockForNextRound - currentProjectedCarryover - nextRoundInTransit
    );
    orderTotal = snap100(orderTotal, 0, 8_000);

    // If immediate stock is low, allocate part to nearshore for same-round delivery
    const immediateShortfall = Math.max(0, projectedDemand - availableBeforeNewOrder);
    let nearshore = snap100(Math.min(orderTotal, immediateShortfall + 600), 0, 4_000);
    let remaining = Math.max(0, orderTotal - nearshore);
    let standard = snap100(Math.round(remaining * 0.65), 0, 6_000);
    let economy = snap100(Math.max(0, remaining - standard), 0, 5_000);

    // Respect human Finance procurement cap if finance is human and strict caps are ON
    if (!botRoles.has('finance') && draft.finance.enforceStrictCaps) {
      const cap = draft.finance.procurementBudgetCapSar;
      const approxMaxUnits = Math.max(0, Math.floor((cap - 30_000) / 195));
      if (nearshore + standard + economy > approxMaxUnits) {
        const cappedTotal = snap100(approxMaxUnits, 0, 8_000);
        nearshore = Math.min(nearshore, cappedTotal);
        remaining = Math.max(0, cappedTotal - nearshore);
        standard = Math.min(standard, remaining);
        economy = Math.max(0, remaining - standard);
      }
    }

    draft.procurement.nearshoreUnits = nearshore;
    draft.procurement.standardUnits = standard;
    draft.procurement.economyUnits = economy;

    // Choose payment terms safely under Net-60 cap
    const existingPayables = state.payablesQueue.reduce((s, p) => s + p.amountSar, 0);
    const estInvoice = nearshore * 205 + standard * 185 + economy * 140;
    draft.procurement.paymentTerms =
      cashTight && existingPayables + estInvoice < MAX_SUPPLIER_NET60_CAP * 0.85
        ? 'net60'
        : 'prepaid';
    draft.procurement.contractType = state.frameworkContract.active ? 'framework' : 'spot';
    draft.procurement.preShipmentInspection = economy + standard >= 1_500;
    draft.procurement.incoterms = 'FOB';
  }

  // 3. Supply Chain Bot
  if (botRoles.has('supplyChain')) {
    const overseasUnits = draft.procurement.economyUnits + draft.procurement.standardUnits;
    const immediateGap = Math.max(
      0,
      draft.salesMarketing.nominalForecastUnits -
        (availableBeforeNewOrder + draft.procurement.nearshoreUnits)
    );
    const airUnits = snap100(Math.min(overseasUnits, immediateGap, 1_200), 0, overseasUnits);
    const expressUnits = snap100(
      Math.min(Math.max(0, overseasUnits - airUnits), Math.round(overseasUnits * 0.35)),
      0,
      Math.max(0, overseasUnits - airUnits)
    );

    draft.supplyChain.rotationPolicy = 'fefo';
    draft.supplyChain.storageTier = cashTight ? 'economy' : 'climate';
    draft.supplyChain.emergencyAirUnits = airUnits;
    draft.supplyChain.expressOceanUnits = expressUnits;
    draft.supplyChain.customsTier = overseasUnits >= 3_000 ? 'vip' : 'standard';
    draft.supplyChain.enable3plOverflow =
      availableBeforeNewOrder + draft.procurement.nearshoreUnits + airUnits >
      OWNED_WAREHOUSE_CAPACITY - 400;
    draft.supplyChain.packagingQcEnabled = overseasUnits >= 1_000;
  }

  // 4. Finance Bot (set comfortable caps, credit policy, and liquidity cushion)
  if (botRoles.has('finance')) {
    draft.finance.enforceStrictCaps = true;
    draft.finance.customerCreditPolicy = cashTight ? 'cash' : 'net30';
    draft.finance.hedgingEnabled = freightMult >= 1.15 && !cashTight;
    draft.finance.creditLineRepaymentSar = 0;
    draft.finance.creditLineDrawdownSar = 0;
    draft.finance.shortTermLoanDrawdownSar = 0;

    // Lift caps to cover projected department costs with a 15% cushion
    const initialEval = evaluateDraftPreview(state, draft);
    draft.finance.procurementBudgetCapSar = snapStep(
      Math.max(450_000, Math.ceil(initialEval.projectedDepartmentCosts.procurement * 1.15)),
      25_000,
      100_000,
      2_800_000
    );
    draft.finance.supplyChainBudgetCapSar = snapStep(
      Math.max(180_000, Math.ceil(initialEval.projectedDepartmentCosts.supplyChain * 1.15)),
      10_000,
      50_000,
      900_000
    );
    draft.finance.salesMarketingBudgetCapSar = snapStep(
      Math.max(120_000, Math.ceil(initialEval.projectedDepartmentCosts.salesMarketing * 1.15)),
      5_000,
      20_000,
      400_000
    );

    // If liquidity is negative, repay nothing and draw credit line / short-term loan
    const afterCapsEval = evaluateDraftPreview(state, draft);
    if (afterCapsEval.liquidityHeadroomSar < 40_000) {
      const needed = 60_000 - afterCapsEval.liquidityHeadroomSar;
      const availCredit = Math.max(0, MAX_CREDIT_LINE - state.creditLineBalanceSar);
      const drawCredit = Math.min(availCredit, Math.ceil(needed / 50_000) * 50_000);
      draft.finance.creditLineDrawdownSar = drawCredit;

      const stillNeeded = needed - drawCredit;
      if (stillNeeded > 0) {
        draft.finance.shortTermLoanDrawdownSar = Math.min(
          MAX_SHORT_TERM_LOAN,
          Math.ceil(stillNeeded / 50_000) * 50_000
        );
      }
    } else if (state.creditLineBalanceSar > 0 && afterCapsEval.liquidityHeadroomSar > 350_000) {
      const repayable = Math.min(
        state.creditLineBalanceSar,
        Math.floor((afterCapsEval.liquidityHeadroomSar - 250_000) / 25_000) * 25_000
      );
      draft.finance.creditLineRepaymentSar = Math.max(0, repayable);
    }
  }

  // 5. Final Repair Pass: resolve any remaining blocking errors using bot-owned slices
  for (let pass = 0; pass < 4; pass++) {
    const check = evaluateDraftPreview(state, draft);
    if (check.canApprove) break;

    let repaired = false;
    for (const err of check.blockingErrors) {
      if (err.code === 'BUDGET_CAP_EXCEEDED' && botRoles.has('finance')) {
        if (err.department === 'procurement') {
          draft.finance.procurementBudgetCapSar = snapStep(
            check.projectedDepartmentCosts.procurement + 50_000,
            25_000,
            100_000,
            2_800_000
          );
          repaired = true;
        } else if (err.department === 'supplyChain') {
          draft.finance.supplyChainBudgetCapSar = snapStep(
            check.projectedDepartmentCosts.supplyChain + 30_000,
            10_000,
            50_000,
            900_000
          );
          repaired = true;
        } else if (err.department === 'salesMarketing') {
          draft.finance.salesMarketingBudgetCapSar = snapStep(
            check.projectedDepartmentCosts.salesMarketing + 20_000,
            5_000,
            20_000,
            400_000
          );
          repaired = true;
        }
      }

      if (err.code === 'SUPPLIER_CREDIT_LIMIT_EXCEEDED' && botRoles.has('procurement')) {
        draft.procurement.paymentTerms = 'prepaid';
        draft.procurement.economyUnits = Math.max(0, draft.procurement.economyUnits - 1_000);
        draft.procurement.standardUnits = Math.max(0, draft.procurement.standardUnits - 1_000);
        repaired = true;
      }

      if (err.code === 'MAX_ORDER_UNITS_EXCEEDED' && botRoles.has('procurement')) {
        draft.procurement.economyUnits = Math.min(draft.procurement.economyUnits, 4_000);
        draft.procurement.standardUnits = Math.min(draft.procurement.standardUnits, 5_000);
        draft.procurement.nearshoreUnits = Math.min(draft.procurement.nearshoreUnits, 3_000);
        repaired = true;
      }

      if (err.code === 'INSUFFICIENT_LIQUIDITY') {
        if (botRoles.has('finance')) {
          const availCredit = Math.max(0, MAX_CREDIT_LINE - state.creditLineBalanceSar);
          const extraCredit = Math.min(
            availCredit - draft.finance.creditLineDrawdownSar,
            Math.ceil((err.amountSar + 50_000) / 50_000) * 50_000
          );
          if (extraCredit > 0) {
            draft.finance.creditLineDrawdownSar += extraCredit;
            repaired = true;
          } else if (draft.finance.shortTermLoanDrawdownSar < MAX_SHORT_TERM_LOAN) {
            draft.finance.shortTermLoanDrawdownSar = Math.min(
              MAX_SHORT_TERM_LOAN,
              draft.finance.shortTermLoanDrawdownSar + 200_000
            );
            repaired = true;
          }
        }
        if (!repaired && botRoles.has('procurement')) {
          if (draft.procurement.paymentTerms === 'prepaid' && check.projectedNet60PayablesSar < MAX_SUPPLIER_NET60_CAP * 0.65) {
            draft.procurement.paymentTerms = 'net60';
            repaired = true;
          } else if (draft.procurement.nearshoreUnits + draft.procurement.standardUnits + draft.procurement.economyUnits > 0) {
            draft.procurement.nearshoreUnits = Math.max(0, draft.procurement.nearshoreUnits - 500);
            draft.procurement.standardUnits = Math.max(0, draft.procurement.standardUnits - 500);
            draft.procurement.economyUnits = Math.max(0, draft.procurement.economyUnits - 500);
            repaired = true;
          }
        }
        if (!repaired && botRoles.has('supplyChain')) {
          draft.supplyChain.emergencyAirUnits = 0;
          draft.supplyChain.expressOceanUnits = 0;
          repaired = true;
        }
        if (!repaired && botRoles.has('salesMarketing')) {
          draft.salesMarketing.performanceAdsSar = 0;
          draft.salesMarketing.brandBuildingSar = 0;
          repaired = true;
        }
      }
    }

    if (!repaired) break;
  }

  return draft;
}

/**
 * Resets one-shot financing and emergency clearance levers at the start of a new round
 * so prior-round loan drawdowns or repayments do not silently re-trigger in Round N+1.
 */
export function resetOneShotDraftLeversForNewRound(state: TeamState): TeamDraft {
  const nextDraft: TeamDraft = structuredClone(state.draft);
  nextDraft.finance.creditLineDrawdownSar = 0;
  nextDraft.finance.creditLineRepaymentSar = 0;
  nextDraft.finance.shortTermLoanDrawdownSar = 0;
  nextDraft.salesMarketing.emergencyClearance = false;
  return nextDraft;
}

/**
 * Sanitizes a draft on round timer expiry (`00:00`) when not all departments locked
 * or when an unapproved draft has blocking errors (insufficient liquidity, cap breach,
 * order limit breach, or short-term loan overflow) so settlement stays valid.
 */
export function sanitizeDraftForTimeoutSettlement(
  state: TeamState,
  rawDraft: TeamDraft
): TeamDraft {
  const draft: TeamDraft = structuredClone(rawDraft);

  // 1. Clamp short-term loan drawdown to remaining capacity after start-of-round installments
  const remainingCarriedPrincipal = state.shortTermLoans.reduce((sum, loan) => {
    const dueInstallment = Math.min(loan.remainingPrincipalSar, loan.installmentPrincipalSar);
    return sum + Math.max(0, loan.remainingPrincipalSar - dueInstallment);
  }, 0);
  const maxNewLoan = Math.max(0, MAX_SHORT_TERM_LOAN - remainingCarriedPrincipal);
  draft.finance.shortTermLoanDrawdownSar = Math.min(
    maxNewLoan,
    Math.max(0, draft.finance.shortTermLoanDrawdownSar)
  );

  // Clamp credit line drawdown & repayment to actual balances
  const availCreditRoom = Math.max(0, MAX_CREDIT_LINE - state.creditLineBalanceSar);
  draft.finance.creditLineDrawdownSar = Math.min(
    availCreditRoom,
    Math.max(0, draft.finance.creditLineDrawdownSar)
  );
  draft.finance.creditLineRepaymentSar = Math.min(
    state.creditLineBalanceSar,
    Math.max(0, draft.finance.creditLineRepaymentSar)
  );

  // 2. Clamp procurement units cleanly under MAX_ORDER_UNITS_PER_ROUND
  const totalUnits =
    draft.procurement.economyUnits +
    draft.procurement.standardUnits +
    draft.procurement.nearshoreUnits;
  if (totalUnits > MAX_ORDER_UNITS_PER_ROUND) {
    const ratio = MAX_ORDER_UNITS_PER_ROUND / totalUnits;
    draft.procurement.economyUnits = Math.floor((draft.procurement.economyUnits * ratio) / 100) * 100;
    draft.procurement.standardUnits = Math.floor((draft.procurement.standardUnits * ratio) / 100) * 100;
    draft.procurement.nearshoreUnits = Math.floor((draft.procurement.nearshoreUnits * ratio) / 100) * 100;
  }

  for (let pass = 0; pass < 8; pass++) {
    const check = evaluateDraftPreview(state, draft);
    if (check.canApprove) return draft;

    let changed = false;
    for (const err of check.blockingErrors) {
      if (err.code === 'SUPPLIER_CREDIT_LIMIT_EXCEEDED') {
        if (draft.procurement.paymentTerms === 'net60') {
          draft.procurement.paymentTerms = 'prepaid';
          changed = true;
        } else {
          draft.procurement.economyUnits = Math.max(0, draft.procurement.economyUnits - 1_000);
          draft.procurement.standardUnits = Math.max(0, draft.procurement.standardUnits - 1_000);
          draft.procurement.nearshoreUnits = Math.max(0, draft.procurement.nearshoreUnits - 500);
          changed = true;
        }
      } else if (err.code === 'BUDGET_CAP_EXCEEDED') {
        if (err.department === 'salesMarketing') {
          const cap = draft.finance.salesMarketingBudgetCapSar;
          draft.salesMarketing.performanceAdsSar = Math.min(draft.salesMarketing.performanceAdsSar, cap);
          draft.salesMarketing.brandBuildingSar = Math.max(
            0,
            Math.min(draft.salesMarketing.brandBuildingSar, cap - draft.salesMarketing.performanceAdsSar)
          );
          changed = true;
        } else if (err.department === 'supplyChain') {
          draft.supplyChain.emergencyAirUnits = 0;
          draft.supplyChain.expressOceanUnits = 0;
          draft.supplyChain.customsTier = 'standard';
          draft.supplyChain.packagingQcEnabled = false;
          if (draft.supplyChain.storageTier === 'climate') {
            draft.supplyChain.storageTier = 'economy';
          }
          changed = true;
        } else if (err.department === 'procurement') {
          draft.procurement.nearshoreUnits = Math.max(0, draft.procurement.nearshoreUnits - 500);
          draft.procurement.standardUnits = Math.max(0, draft.procurement.standardUnits - 500);
          draft.procurement.economyUnits = Math.max(0, draft.procurement.economyUnits - 500);
          changed = true;
        }
        // Fallback if caps themselves are lower than unavoidable fixed costs
        if (!changed && draft.finance.enforceStrictCaps) {
          draft.finance.enforceStrictCaps = false;
          changed = true;
        }
      } else if (err.code === 'INSUFFICIENT_LIQUIDITY') {
        if (draft.finance.creditLineRepaymentSar > 0) {
          draft.finance.creditLineRepaymentSar = 0;
          changed = true;
        } else if (
          draft.salesMarketing.performanceAdsSar > 0 ||
          draft.salesMarketing.brandBuildingSar > 0
        ) {
          draft.salesMarketing.performanceAdsSar = 0;
          draft.salesMarketing.brandBuildingSar = 0;
          changed = true;
        } else if (
          draft.supplyChain.emergencyAirUnits > 0 ||
          draft.supplyChain.expressOceanUnits > 0
        ) {
          draft.supplyChain.emergencyAirUnits = 0;
          draft.supplyChain.expressOceanUnits = 0;
          changed = true;
        } else if (
          draft.procurement.nearshoreUnits +
            draft.procurement.standardUnits +
            draft.procurement.economyUnits >
          0
        ) {
          draft.procurement.nearshoreUnits = Math.max(0, draft.procurement.nearshoreUnits - 1_000);
          draft.procurement.standardUnits = Math.max(0, draft.procurement.standardUnits - 1_000);
          draft.procurement.economyUnits = Math.max(0, draft.procurement.economyUnits - 1_000);
          changed = true;
        } else if (draft.finance.creditLineDrawdownSar < availCreditRoom) {
          draft.finance.creditLineDrawdownSar = Math.min(
            availCreditRoom,
            draft.finance.creditLineDrawdownSar + 200_000
          );
          changed = true;
        }
      } else if (err.code === 'MAX_ORDER_UNITS_EXCEEDED') {
        draft.procurement.economyUnits = Math.floor(draft.procurement.economyUnits * 0.5);
        draft.procurement.standardUnits = Math.floor(draft.procurement.standardUnits * 0.5);
        draft.procurement.nearshoreUnits = Math.floor(draft.procurement.nearshoreUnits * 0.5);
        changed = true;
      }
    }

    if (!changed) break;
  }

  // Ensure strict caps don't hang settlement if still blocking after cutting discretionary spend
  const finalCheck = evaluateDraftPreview(state, draft);
  if (!finalCheck.canApprove && draft.finance.enforceStrictCaps) {
    draft.finance.enforceStrictCaps = false;
  }

  return draft;
}
