export type DepartmentRole = 'finance' | 'supplyChain' | 'salesMarketing' | 'procurement';

export type SupplierId = 'economy' | 'standard' | 'nearshore';

export type GamePhase =
  | 'LOBBY'
  | 'PLANNING'
  | 'AI_PROCESSING'
  | 'ROUND_RESULTS'
  | 'FINAL_DEBRIEF';

export type CustomerCreditPolicy = 'cash' | 'net30' | 'net60';
export type RotationPolicy = 'standard' | 'fefo';
export type StorageTier = 'economy' | 'climate';
export type CustomsTier = 'standard' | 'vip';
export type PaymentTerms = 'prepaid' | 'net60';
export type ContractType = 'spot' | 'framework';
export type IncotermsType = 'FOB' | 'CIF';

export interface FinanceDraft {
  procurementBudgetCapSar: number;
  supplyChainBudgetCapSar: number;
  salesMarketingBudgetCapSar: number;
  enforceStrictCaps: boolean;
  creditLineDrawdownSar: number;
  creditLineRepaymentSar: number;
  shortTermLoanDrawdownSar: number;
  customerCreditPolicy: CustomerCreditPolicy;
  hedgingEnabled: boolean;
}

export interface SupplyChainDraft {
  rotationPolicy: RotationPolicy;
  storageTier: StorageTier;
  expressOceanUnits: number;
  emergencyAirUnits: number;
  customsTier: CustomsTier;
  enable3plOverflow: boolean;
  packagingQcEnabled: boolean;
}

export interface SalesMarketingDraft {
  nominalForecastUnits: number;
  sellingPriceSar: number;
  promoDiscountPct: number;
  b2bSharePct: number;
  performanceAdsSar: number;
  brandBuildingSar: number;
  emergencyClearance: boolean;
}

export interface ProcurementDraft {
  economyUnits: number;
  standardUnits: number;
  nearshoreUnits: number;
  paymentTerms: PaymentTerms;
  contractType: ContractType;
  preShipmentInspection: boolean;
  incoterms: IncotermsType;
}

export interface TeamDraft {
  finance: FinanceDraft;
  supplyChain: SupplyChainDraft;
  salesMarketing: SalesMarketingDraft;
  procurement: ProcurementDraft;
}

export type ApprovalState = Record<DepartmentRole, boolean>;

export type BlockingErrorCode =
  | 'INSUFFICIENT_LIQUIDITY'
  | 'SUPPLIER_CREDIT_LIMIT_EXCEEDED'
  | 'BUDGET_CAP_EXCEEDED'
  | 'MAX_ORDER_UNITS_EXCEEDED'
  | 'CREDIT_LINE_LIMIT_EXCEEDED'
  | 'SHORT_TERM_LOAN_LIMIT_EXCEEDED';

export interface BlockingError {
  code: BlockingErrorCode;
  department: DepartmentRole;
  amountSar: number;
  messageAr: string;
  fixHintAr: string;
}

export interface InTransitShipment {
  id: string;
  supplier: SupplierId;
  freightMode: 'economyOcean' | 'expressOcean';
  units: number;
  unitCostSar: number;
  arrivalRound: number;
  defectRate: number;
  transitDamageRate: number;
  orderedRound: number;
}

export interface PayableEntry {
  id: string;
  dueRound: number;
  amountSar: number;
  sourceRound: number;
  descriptionAr: string;
}

export interface ReceivableEntry {
  id: string;
  dueRound: number;
  grossAmountSar: number;
  expectedBadDebtRate: number;
  sourceRound: number;
}

export interface InventoryBatch {
  id: string;
  units: number;
  unitCostSar: number;
  ageRounds: number;
  sourceRound: number;
}

export interface ShortTermLoanEntry {
  id: string;
  remainingPrincipalSar: number;
  remainingInstallments: number;
  installmentPrincipalSar: number;
  originRound: number;
}

export interface FrameworkContractState {
  active: boolean;
  roundsRemaining: number;
  minUnitsPerRound: number;
  discountPct: number;
  shortfallPenaltyPerUnitSar: number;
}

export interface AiEconomyModifiers {
  marketDemandMultiplier: number;
  baseInterestRateDelta: number;
  spoilageRiskMultiplier: number;
  wasteRiskMultiplier: number;
  freightCostMultiplier: number;
  supplierDiscountBonus: number;
}

export interface PrivateChallenge {
  targetDepartment: DepartmentRole;
  titleAr: string;
  descriptionAr: string;
  recommendedActionAr: string;
}

export interface AiDirectorResponse {
  modifiers: AiEconomyModifiers;
  storySummaryAr: string;
  breakingHeadlineAr: string;
  privateChallenge: PrivateChallenge;
  source: 'ollama' | 'fallback';
}

export interface MarginBridgeStep {
  id: string;
  labelAr: string;
  deltaPct: number;
  type: 'base' | 'positive' | 'negative' | 'total';
}

export type EfficiencyRating = 'ممتاز' | 'جيد' | 'تحت الضغط' | 'تجاوز الميزانية';

export interface DepartmentTrialBalance {
  department: DepartmentRole;
  labelAr: string;
  budgetedCostSar: number;
  actualCostSar: number;
  varianceSar: number;
  variancePct: number;
  utilizationPct: number;
  efficiencyRating: EfficiencyRating;
  efficiencyScore: number;
}

export interface WasteBreakdown {
  wastedAdSpendSar: number;
  external3plSar: number;
  contractShortfallSar: number;
  b2bSlaPenaltySar: number;
  salvageLossSar: number;
  totalWasteSar: number;
}

export interface SpoilageBreakdown {
  incomingDefectUnits: number;
  storageAgingUnits: number;
  transitDamageUnits: number;
  totalSpoiledUnits: number;
  spoilageCostSar: number;
}

export interface SupplierDiscountsSummary {
  totalSar: number;
  effectivePct: number;
  volumeDiscountSar: number;
  earlyPaymentDiscountSar: number;
  contractDiscountSar: number;
  aiBonusDiscountSar: number;
}

export interface FinancingInterestSummary {
  annualRatePct: number;
  roundRatePct: number;
  interestPaidSar: number;
  debtToEquityRatio: number;
  nextRoundProjectedAnnualRatePct: number;
}

export interface ThirteenMetrics {
  /** 1. الطلب الاسمي بميزانية الشركة */
  nominalBudgetedDemand: number;
  /** 2. الطلب الفعلي بناءً على وضع المخزون ونسبة التدوير */
  actualDemand: number;
  /** 3. نسبة المبيعات الاسمية (%) */
  nominalSalesRatePct: number;
  /** 4. نسبة المبيعات الفعلية (%) */
  actualSalesRatePct: number;
  /** 5. التكاليف المقررة بالميزانية للقسم */
  budgetedCostByDepartment: Record<DepartmentRole, number>;
  /** 6. التكاليف الفعلية */
  actualCostByDepartment: Record<DepartmentRole, number>;
  /** 7. ميزان المراجعة والأداء للقسم للمدة المحددة */
  departmentTrialBalances: Record<DepartmentRole, DepartmentTrialBalance>;
  /** 8. هامش الربح الاسمي الافتراضي (%) */
  nominalProfitMarginPct: number;
  /** 9. هامش الربح الفعلي (%) */
  actualProfitMarginPct: number;
  /** 10. نسبة الهدر (%) + تفصيل */
  wastePct: number;
  wasteBreakdown: WasteBreakdown;
  /** 11. نسبة التلف (%) + تفصيل */
  spoilagePct: number;
  spoilageBreakdown: SpoilageBreakdown;
  /** 12. خصومات الموردين */
  supplierDiscounts: SupplierDiscountsSummary;
  /** 13. نسبة الفوائد للتمويل */
  financingInterestRate: FinancingInterestSummary;
}

export interface RoundFinancialSummary {
  startingCashSar: number;
  endingCashSar: number;
  cashInflowsSar: number;
  cashOutflowsSar: number;
  grossRevenueSar: number;
  netRevenueSar: number;
  cogsSar: number;
  grossProfitSar: number;
  operatingExpensesSar: number;
  netProfitSar: number;
  unitsAvailableForSale: number;
  unitsArrivedThisRound: number;
  unitsOrderedThisRound: number;
  unitsSold: number;
  b2bUnitsDemand: number;
  b2bUnitsSold: number;
  b2bShortfallUnits: number;
  b2cUnitsSold: number;
  clearanceUnitsSold: number;
  salvageUnits: number;
  endingInventoryUnits: number;
  endingInTransitUnits: number;
  inventoryTurnoverRate: number;
  demandFulfillmentRatePct: number;
  endingDebtBalanceSar: number;
  endingEquitySar: number;
  marginBridge: MarginBridgeStep[];
}

export interface RoundSettlementReport {
  round: number;
  draft: TeamDraft;
  modifiersUsed: AiEconomyModifiers;
  metrics: ThirteenMetrics;
  financials: RoundFinancialSummary;
  reputationAfter: number;
  scoreAfter: number;
}

export interface DraftPreviewResult {
  canApprove: boolean;
  blockingErrors: BlockingError[];
  startingLiquiditySar: number;
  upfrontDraftCommitmentsSar: number;
  liquidityHeadroomSar: number;
  projectedNet60PayablesSar: number;
  projectedDepartmentCosts: Record<DepartmentRole, number>;
  projectedReport: RoundSettlementReport;
}

export interface RippleToastInfo {
  id: string;
  department: DepartmentRole;
  summaryAr: string;
  affectedDepartments: DepartmentRole[];
  timestamp: number;
}

export interface TeamState {
  teamId: string;
  teamName: string;
  round: number;
  isCompleted: boolean;
  cashSar: number;
  creditLineBalanceSar: number;
  shortTermLoans: ShortTermLoanEntry[];
  debtBalanceSar: number;
  currentAnnualInterestRate: number;
  reputation: number;
  inventoryBatches: InventoryBatch[];
  inTransitQueue: InTransitShipment[];
  payablesQueue: PayableEntry[];
  receivablesQueue: ReceivableEntry[];
  frameworkContract: FrameworkContractState;
  draft: TeamDraft;
  approvals: ApprovalState;
  activeModifiers: AiEconomyModifiers;
  activeNarrativeAr: string;
  activeBreakingHeadlineAr: string;
  activePrivateChallenge: PrivateChallenge | null;
  history: RoundSettlementReport[];
  lastChangeToast: RippleToastInfo | null;
}

export interface LeaderboardEntry {
  rank: number;
  teamId: string;
  teamName: string;
  score: number;
  cashSar: number;
  cumulativeNetProfitSar: number;
  averageActualMarginPct: number;
  reputation: number;
  round: number;
  allApproved: boolean;
  hasBlockingError: boolean;
}

export interface DepartmentAward {
  department: DepartmentRole;
  labelAr: string;
  winnerTeamId: string;
  winnerTeamName: string;
  efficiencyScore: number;
  summaryAr: string;
}

export type RoomVisibility = 'public' | 'private';
export type RoomGameMode = 'single_table' | 'multi_company';
export type RoomDifficulty = 'easy' | 'balanced' | 'challenge';
export type EventIntensity = 'calm' | 'normal' | 'chaotic';

export interface RoomSettings {
  roomName: string;
  visibility: RoomVisibility;
  gameMode: RoomGameMode;
  companyCount: number;
  fillWithBots: boolean;
  roundDurationMinutes: 2 | 3 | 4 | 6 | 8;
  totalRounds: 3 | 5 | 6 | 8;
  difficulty: RoomDifficulty;
  eventIntensity: EventIntensity;
}

export interface RoomPlayerInfo {
  playerId: string;
  nickname: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
  teamId: string | null;
  role: DepartmentRole | null;
  joinedAt: number;
}

export interface LobbySeatSnapshot {
  role: DepartmentRole;
  playerId: string | null;
  nickname: string | null;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
}

export interface CompanyLobbySnapshot {
  teamId: string;
  teamName: string;
  seats: Record<DepartmentRole, LobbySeatSnapshot>;
  allApproved: boolean;
  hasBlockingError: boolean;
  score: number;
  cashSar: number;
  lastActualMarginPct: number | null;
}

export interface PublicRoomListing {
  roomCode: string;
  roomName: string;
  hostNickname: string;
  gameMode: RoomGameMode;
  companyCount: number;
  humanCount: number;
  maxPlayers: number;
  roundDurationMinutes: 2 | 3 | 4 | 6 | 8;
  totalRounds: 3 | 5 | 6 | 8;
  difficulty: RoomDifficulty;
  eventIntensity: EventIntensity;
  fillWithBots: boolean;
  isFeatured: boolean;
  createdAt: number;
}

export interface LobbyChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  text: string;
  createdAt: number;
}

export interface RoomNoticeEvent {
  id: string;
  kind: 'info' | 'host_migrated' | 'player_joined' | 'player_left' | 'kicked' | 'error';
  messageAr: string;
  timestamp: number;
}

export type TableEmoteKind = 'slam' | 'objection' | 'hurry';

export interface TableEmoteEvent {
  id: string;
  role: DepartmentRole;
  nickname: string;
  kind: TableEmoteKind;
  textAr: string;
  timestamp: number;
}

export interface RoomStatePayload {
  roomCode: string;
  settings: RoomSettings;
  phase: GamePhase;
  round: number;
  totalRounds: number;
  phaseEndsAt: number | null;
  serverNow: number;
  hostPlayerId: string;
  players: RoomPlayerInfo[];
  companies: CompanyLobbySnapshot[];
  myPlayerId: string;
  myTeamId: string | null;
  myRole: DepartmentRole | null;
  team: TeamState | null;
  preview: DraftPreviewResult | null;
  leaderboard: LeaderboardEntry[];
  departmentAwards: DepartmentAward[];
  breakingHeadlineAr: string;
  nextRoundReadyCount: number;
  nextRoundHumanCount: number;
  chatMessages: LobbyChatMessage[];
}
