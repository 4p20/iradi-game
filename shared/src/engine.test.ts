import { describe, expect, it } from 'vitest';
import {
  AI_MODIFIER_BOUNDS,
  AiDirectorResponseSchema,
  DEPARTMENT_ORDER,
  FIXED_OVERHEAD_PER_ROUND,
  MAX_SUPPLIER_NET60_CAP,
  OWNED_WAREHOUSE_CAPACITY,
  TOTAL_ROUNDS,
  clampAiModifiers,
  computeDepartmentAwards,
  computeLeaderboard,
  createDefaultDraft,
  createInitialTeamState,
  evaluateDraftPreview,
  generateFallbackDirectorResponse,
  settleRound,
} from './index.js';
import type { TeamDraft } from './types.js';

function cloneDraft(draft: TeamDraft): TeamDraft {
  return structuredClone(draft);
}

describe('IRADI Shared Economic Engine', () => {
  it('1. Default initial state and draft pass all guardrails cleanly', () => {
    const state = createInitialTeamState('team-alpha', 'فريق الصدارة');
    const preview = evaluateDraftPreview(state, state.draft);

    expect(preview.canApprove).toBe(true);
    expect(preview.blockingErrors).toHaveLength(0);
    expect(preview.startingLiquiditySar).toBe(2_000_000 - FIXED_OVERHEAD_PER_ROUND);
    expect(preview.liquidityHeadroomSar).toBeGreaterThan(0);
  });

  it('2. Liquidity overspend blocks approval (INSUFFICIENT_LIQUIDITY) and credit line unlocks it', () => {
    const state = createInitialTeamState('team-liq', 'فريق السيولة');
    state.cashSar = 400_000;
    const draft = cloneDraft(state.draft);
    draft.finance.enforceStrictCaps = false;
    draft.procurement.paymentTerms = 'prepaid';
    draft.procurement.economyUnits = 3_000;
    draft.procurement.standardUnits = 3_000;
    draft.procurement.nearshoreUnits = 2_000;

    const blockedPreview = evaluateDraftPreview(state, draft);
    expect(blockedPreview.canApprove).toBe(false);
    const liqErr = blockedPreview.blockingErrors.find((e) => e.code === 'INSUFFICIENT_LIQUIDITY');
    expect(liqErr).toBeDefined();
    expect(liqErr!.amountSar).toBe(
      blockedPreview.upfrontDraftCommitmentsSar - blockedPreview.startingLiquiditySar
    );
    expect(liqErr!.amountSar).toBeGreaterThan(0);

    // Drawing Revolving Credit Line + Short-Term Loan resolves the deficit
    draft.finance.creditLineDrawdownSar = 1_100_000;
    draft.finance.shortTermLoanDrawdownSar = 400_000;
    const unlockedPreview = evaluateDraftPreview(state, draft);
    expect(
      unlockedPreview.blockingErrors.find((e) => e.code === 'INSUFFICIENT_LIQUIDITY')
    ).toBeUndefined();
    expect(unlockedPreview.canApprove).toBe(true);
  });

  it('3. Net-60 supplier credit cap (1,500,000 SAR) blocks over-limit exploits across single and carryover rounds', () => {
    const state = createInitialTeamState('team-net60', 'فريق الآجل');
    const draft = cloneDraft(state.draft);
    draft.finance.enforceStrictCaps = false;
    draft.procurement.paymentTerms = 'net60';
    draft.procurement.economyUnits = 0;
    draft.procurement.standardUnits = 5_000; // 5000 * 185 = 925,000
    draft.procurement.nearshoreUnits = 5_000; // 5000 * 205 = 1,025,000 -> net > 1.5M

    const blocked = evaluateDraftPreview(state, draft);
    expect(blocked.canApprove).toBe(false);
    const capErr = blocked.blockingErrors.find((e) => e.code === 'SUPPLIER_CREDIT_LIMIT_EXCEEDED');
    expect(capErr).toBeDefined();
    expect(blocked.projectedNet60PayablesSar).toBeGreaterThan(MAX_SUPPLIER_NET60_CAP);
    expect(capErr!.amountSar).toBe(blocked.projectedNet60PayablesSar - MAX_SUPPLIER_NET60_CAP);

    // Also verifies future carryover payable accumulation in payablesQueue
    state.payablesQueue.push({
      id: 'existing-future-payable',
      dueRound: 3, // still unpaid during Round 1 & 2
      amountSar: 900_000,
      sourceRound: 0,
      descriptionAr: 'مستحق سابق مؤجل',
    });
    draft.procurement.standardUnits = 4_000; // ~740k -> 900k + ~700k > 1.5M
    draft.procurement.nearshoreUnits = 0;
    const carryoverBlocked = evaluateDraftPreview(state, draft);
    expect(carryoverBlocked.canApprove).toBe(false);
    expect(
      carryoverBlocked.blockingErrors.some((e) => e.code === 'SUPPLIER_CREDIT_LIMIT_EXCEEDED')
    ).toBe(true);
  });

  it('4. Finance strict budget cap blocks over-budget departments by exact name, and toggle off unlocks', () => {
    const state = createInitialTeamState('team-caps', 'فريق السقوف');
    const draft = cloneDraft(state.draft);
    draft.finance.enforceStrictCaps = true;
    draft.finance.procurementBudgetCapSar = 300_000;
    draft.finance.supplyChainBudgetCapSar = 90_000;
    draft.finance.salesMarketingBudgetCapSar = 50_000;
    draft.salesMarketing.performanceAdsSar = 120_000;

    const preview = evaluateDraftPreview(state, draft);
    expect(preview.canApprove).toBe(false);
    const budgetErrors = preview.blockingErrors.filter((e) => e.code === 'BUDGET_CAP_EXCEEDED');
    expect(budgetErrors.map((e) => e.department).sort()).toEqual([
      'procurement',
      'salesMarketing',
      'supplyChain',
    ]);

    // Turning off enforceStrictCaps clears BUDGET_CAP_EXCEEDED blocks
    draft.finance.enforceStrictCaps = false;
    const relaxedPreview = evaluateDraftPreview(state, draft);
    expect(
      relaxedPreview.blockingErrors.some((e) => e.code === 'BUDGET_CAP_EXCEEDED')
    ).toBe(false);
    expect(relaxedPreview.canApprove).toBe(true);
  });

  it('5. Cross-round carryover: Net-60 payables & Net-60 customer receivables settle into Round N+1 cash', () => {
    const state = createInitialTeamState('team-carry', 'فريق الترحيل');
    const draft1 = cloneDraft(state.draft);
    draft1.finance.enforceStrictCaps = false;
    draft1.finance.customerCreditPolicy = 'net60'; // 75% deferred to Round 2
    draft1.procurement.paymentTerms = 'net60'; // deferred to Round 2
    draft1.procurement.economyUnits = 0;
    draft1.procurement.standardUnits = 0;
    draft1.procurement.nearshoreUnits = 3_000; // arrives immediately, payable due Round 2

    const r1 = settleRound(state, draft1, 'seed-carry');
    expect(r1.nextState.round).toBe(2);
    expect(r1.nextState.payablesQueue).toHaveLength(1);
    expect(r1.nextState.payablesQueue[0]!.dueRound).toBe(2);
    expect(r1.nextState.receivablesQueue).toHaveLength(1);
    expect(r1.nextState.receivablesQueue[0]!.dueRound).toBe(2);

    const expectedPayable = r1.nextState.payablesQueue[0]!.amountSar;
    const expectedGrossReceivable = r1.nextState.receivablesQueue[0]!.grossAmountSar;
    expect(expectedPayable).toBeGreaterThan(500_000);
    expect(expectedGrossReceivable).toBeGreaterThan(500_000);

    // Round 2: switch to cash & zero new orders to isolate carryover cash flow
    const draft2 = cloneDraft(createDefaultDraft());
    draft2.finance.enforceStrictCaps = false;
    draft2.finance.customerCreditPolicy = 'cash';
    draft2.procurement.economyUnits = 0;
    draft2.procurement.standardUnits = 0;
    draft2.procurement.nearshoreUnits = 0;

    const previewR2 = evaluateDraftPreview(r1.nextState, draft2);
    // Starting liquidity in R2 must reflect -expectedPayable and +netReceivableCollected
    const badDebtExpected = Math.round(
      expectedGrossReceivable * r1.nextState.receivablesQueue[0]!.expectedBadDebtRate
    );
    const expectedNetRec = expectedGrossReceivable - badDebtExpected;
    expect(previewR2.startingLiquiditySar).toBe(
      r1.nextState.cashSar - expectedPayable - FIXED_OVERHEAD_PER_ROUND + expectedNetRec
    );

    const r2 = settleRound(r1.nextState, draft2, 'seed-carry');
    expect(r2.nextState.payablesQueue).toHaveLength(0);
    expect(r2.nextState.receivablesQueue).toHaveLength(0);
    expect(r2.report.financials.cashInflowsSar).toBeGreaterThanOrEqual(
      expectedGrossReceivable * 0.9
    );
    expect(r2.report.financials.cashOutflowsSar).toBeGreaterThan(expectedPayable);
  });

  it('6. Overseas ocean orders carry via inTransitQueue (Round N+1), while nearshore & emergency air arrive same round', () => {
    const state = createInitialTeamState('team-transit', 'فريق الشحن');
    const draft1 = cloneDraft(state.draft);
    draft1.finance.enforceStrictCaps = false;
    draft1.procurement.economyUnits = 2_000;
    draft1.procurement.standardUnits = 2_000;
    draft1.procurement.nearshoreUnits = 500;
    draft1.procurement.preShipmentInspection = false;
    draft1.supplyChain.emergencyAirUnits = 1_000; // 1,000 overseas arrive immediately by Air
    draft1.supplyChain.expressOceanUnits = 1_500; // 1,500 Express Ocean -> R2
    // Remaining 1,500 Economy Ocean -> R2

    const r1 = settleRound(state, draft1, 'seed-transit');
    // Same-round arrivals: 500 nearshore + 1,000 emergency air = 1,500
    expect(r1.report.financials.unitsArrivedThisRound).toBe(1_500);
    // In-transit carried to Round 2: 4,000 overseas - 1,000 air = 3,000 units
    expect(r1.report.financials.endingInTransitUnits).toBe(3_000);
    expect(
      r1.nextState.inTransitQueue.reduce((sum, s) => sum + s.units, 0)
    ).toBe(3_000);
    expect(r1.nextState.inTransitQueue.every((s) => s.arrivalRound === 2)).toBe(true);

    // Round 2 with 0 new orders receives all 3,000 in-transit units
    const draft2 = cloneDraft(state.draft);
    draft2.finance.enforceStrictCaps = false;
    draft2.procurement.economyUnits = 0;
    draft2.procurement.standardUnits = 0;
    draft2.procurement.nearshoreUnits = 0;
    draft2.supplyChain.expressOceanUnits = 0;
    draft2.supplyChain.emergencyAirUnits = 0;

    const r2 = settleRound(r1.nextState, draft2, 'seed-transit');
    expect(r2.report.financials.unitsArrivedThisRound).toBe(3_000);
    expect(r2.report.financials.endingInTransitUnits).toBe(0);
    expect(r2.nextState.inTransitQueue).toHaveLength(0);
  });

  it('7. Computes all 13 metrics, Department Trial Balances, Margin Bridge reconciliation, CIF/FOB shift, Debt/Interest dynamics, and 6-round completion', () => {
    // 7a. CIF vs FOB shifts base ocean freight between Supply Chain and Procurement
    const baseState = createInitialTeamState('team-metrics', 'فريق المؤشرات');
    const fobDraft = cloneDraft(baseState.draft);
    fobDraft.finance.enforceStrictCaps = false;
    fobDraft.procurement.incoterms = 'FOB';
    const cifDraft = cloneDraft(fobDraft);
    cifDraft.procurement.incoterms = 'CIF';

    const fobPrev = evaluateDraftPreview(baseState, fobDraft);
    const cifPrev = evaluateDraftPreview(baseState, cifDraft);
    const oceanShift = 3_000 * 14; // 3,000 overseas units * 14 SAR
    expect(cifPrev.projectedDepartmentCosts.procurement - fobPrev.projectedDepartmentCosts.procurement).toBe(oceanShift);
    expect(fobPrev.projectedDepartmentCosts.supplyChain - cifPrev.projectedDepartmentCosts.supplyChain).toBe(oceanShift);

    // 7b. Debt-to-Equity raises next-round interest rate
    const highDebtDraft = cloneDraft(baseState.draft);
    highDebtDraft.finance.enforceStrictCaps = false;
    highDebtDraft.finance.creditLineDrawdownSar = 1_000_000;
    highDebtDraft.finance.shortTermLoanDrawdownSar = 500_000;
    const lowDebtPreview = evaluateDraftPreview(baseState, fobDraft);
    const highDebtPreview = evaluateDraftPreview(baseState, highDebtDraft);
    expect(highDebtPreview.projectedReport.metrics.financingInterestRate.debtToEquityRatio).toBeGreaterThan(
      lowDebtPreview.projectedReport.metrics.financingInterestRate.debtToEquityRatio
    );
    expect(
      highDebtPreview.projectedReport.metrics.financingInterestRate.nextRoundProjectedAnnualRatePct
    ).toBeGreaterThan(
      lowDebtPreview.projectedReport.metrics.financingInterestRate.nextRoundProjectedAnnualRatePct
    );

    // 7c. Overflow above 8,000 triggers 3PL cost or forced salvage in Waste
    const overflowState = createInitialTeamState('team-overflow', 'فريق السعة');
    overflowState.inventoryBatches = [
      { id: 'big', units: 7_500, unitCostSar: 170, ageRounds: 1, sourceRound: 0 },
    ];
    const overflowDraft = cloneDraft(overflowState.draft);
    overflowDraft.finance.enforceStrictCaps = false;
    overflowDraft.procurement.nearshoreUnits = 2_000; // 7500 + ~1974 > 8000
    overflowDraft.supplyChain.enable3plOverflow = true;
    const prev3pl = evaluateDraftPreview(overflowState, overflowDraft);
    expect(prev3pl.projectedReport.metrics.wasteBreakdown.external3plSar).toBeGreaterThan(0);

    overflowDraft.supplyChain.enable3plOverflow = false;
    const prevSalvage = evaluateDraftPreview(overflowState, overflowDraft);
    expect(prevSalvage.projectedReport.financials.salvageUnits).toBeGreaterThan(0);
    expect(prevSalvage.projectedReport.metrics.wasteBreakdown.salvageLossSar).toBeGreaterThan(0);
    expect(prevSalvage.projectedReport.financials.unitsAvailableForSale).toBeLessThanOrEqual(
      OWNED_WAREHOUSE_CAPACITY
    );

    // 7d. Full 6-round simulation with fallback director & leaderboard/awards
    let simState = createInitialTeamState('team-full', 'شركة النخبة للتوريد');
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      expect(simState.round).toBe(r);
      expect(simState.isCompleted).toBe(false);

      const director = generateFallbackDirectorResponse(
        simState,
        simState.history.at(-1) ?? null,
        'test-seed'
      );
      const parsed = AiDirectorResponseSchema.safeParse(director);
      expect(parsed.success).toBe(true);
      expect(director.modifiers.marketDemandMultiplier).toBeGreaterThanOrEqual(
        AI_MODIFIER_BOUNDS.marketDemandMultiplier[0]
      );
      expect(director.modifiers.marketDemandMultiplier).toBeLessThanOrEqual(
        AI_MODIFIER_BOUNDS.marketDemandMultiplier[1]
      );

      simState.activeModifiers = clampAiModifiers(director.modifiers);
      const roundDraft = cloneDraft(simState.draft);
      roundDraft.finance.enforceStrictCaps = false;

      const settled = settleRound(simState, roundDraft, 'room-6r');
      const report = settled.report;

      // Verify all 13 metrics are finite and non-NaN
      const m = report.metrics;
      expect(Number.isFinite(m.nominalBudgetedDemand)).toBe(true);
      expect(Number.isFinite(m.actualDemand)).toBe(true);
      expect(Number.isFinite(m.nominalSalesRatePct)).toBe(true);
      expect(Number.isFinite(m.actualSalesRatePct)).toBe(true);
      expect(Number.isFinite(m.nominalProfitMarginPct)).toBe(true);
      expect(Number.isFinite(m.actualProfitMarginPct)).toBe(true);
      expect(Number.isFinite(m.wastePct)).toBe(true);
      expect(Number.isFinite(m.spoilagePct)).toBe(true);
      expect(Number.isFinite(m.supplierDiscounts.totalSar)).toBe(true);
      expect(Number.isFinite(m.financingInterestRate.annualRatePct)).toBe(true);

      for (const dept of DEPARTMENT_ORDER) {
        expect(Number.isFinite(m.budgetedCostByDepartment[dept])).toBe(true);
        expect(Number.isFinite(m.actualCostByDepartment[dept])).toBe(true);
        expect(m.departmentTrialBalances[dept].varianceSar).toBe(
          m.actualCostByDepartment[dept] - m.budgetedCostByDepartment[dept]
        );
      }

      // Margin Bridge Waterfall reconciles to actualProfitMarginPct
      const bridgeNonTotalSum = report.financials.marginBridge
        .filter((s) => s.type !== 'total')
        .reduce((acc, s) => acc + s.deltaPct, 0);
      expect(bridgeNonTotalSum).toBeCloseTo(m.actualProfitMarginPct, 1);

      // Cash equation reconciles exactly
      expect(report.financials.endingCashSar).toBe(
        report.financials.startingCashSar +
          report.financials.cashInflowsSar -
          report.financials.cashOutflowsSar
      );

      simState = settled.nextState;
    }

    expect(simState.isCompleted).toBe(true);
    expect(simState.history).toHaveLength(TOTAL_ROUNDS);

    const board = computeLeaderboard([simState]);
    expect(board).toHaveLength(1);
    expect(board[0]!.rank).toBe(1);
    expect(board[0]!.score).toBeGreaterThan(0);

    const awards = computeDepartmentAwards([simState]);
    expect(awards).toHaveLength(4);
    expect(awards.every((a) => a.winnerTeamId === 'team-full')).toBe(true);
  });
});
