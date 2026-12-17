import {
  AiDirectorResponseSchema,
  type AiDirectorResponse,
  type EventIntensity,
  type RoundSettlementReport,
  type TeamState,
  clampAiModifiers,
  generateRandomRoundScenario,
} from '@iradi/shared';

const AI_CHAT_TIMEOUT_MS = 12_000;

class ConcurrencyQueue {
  private readonly maxConcurrent: number;
  private activeCount = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(maxConcurrent = 2) {
    this.maxConcurrent = maxConcurrent;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.activeCount >= this.maxConcurrent) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }
    this.activeCount += 1;
    try {
      return await task();
    } finally {
      this.activeCount -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }
}

const aiQueue = new ConcurrencyQueue(2);

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

const SYSTEM_PROMPT = `You are the Arabic Dynamic Economy Director for "إيرادي | IRADI", a Saudi enterprise supply chain & financial simulation.
Analyze the team's round performance and output ONLY valid JSON matching this exact schema:
{
  "modifiers": {
    "marketDemandMultiplier": number (0.75 to 1.30),
    "baseInterestRateDelta": number (-0.02 to 0.04),
    "spoilageRiskMultiplier": number (0.85 to 1.35),
    "wasteRiskMultiplier": number (0.85 to 1.35),
    "freightCostMultiplier": number (0.85 to 1.40),
    "supplierDiscountBonus": number (0.00 to 0.08)
  },
  "storySummaryAr": "Arabic summary (2 sentences) reacting directly to the team's margins, spoilage, waste, or debt.",
  "breakingHeadlineAr": "Short Saudi business news ticker headline in Arabic.",
  "privateChallenge": {
    "targetDepartment": "finance" | "supplyChain" | "salesMarketing" | "procurement",
    "titleAr": "Short Arabic challenge title",
    "descriptionAr": "Actionable Arabic scenario for that department",
    "recommendedActionAr": "Concrete Arabic recommendation"
  }
}`;

export async function evaluateTeamEconomy(
  rawBaseUrl: string,
  teamState: TeamState,
  lastReport: RoundSettlementReport | null,
  roomCode: string,
  scenarioSeed = roomCode,
  eventIntensity: EventIntensity = 'normal'
): Promise<AiDirectorResponse> {
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  if (!baseUrl) {
    return generateRandomRoundScenario(teamState, lastReport, scenarioSeed, eventIntensity);
  }

  const compactSnapshot = {
    teamName: teamState.teamName,
    completedRound: lastReport?.round ?? 0,
    nextRound: teamState.round,
    cashSar: teamState.cashSar,
    debtBalanceSar: teamState.debtBalanceSar,
    reputation: teamState.reputation,
    metrics: lastReport
      ? {
          nominalBudgetedDemand: lastReport.metrics.nominalBudgetedDemand,
          actualDemand: lastReport.metrics.actualDemand,
          nominalSalesRatePct: lastReport.metrics.nominalSalesRatePct,
          actualSalesRatePct: lastReport.metrics.actualSalesRatePct,
          nominalProfitMarginPct: lastReport.metrics.nominalProfitMarginPct,
          actualProfitMarginPct: lastReport.metrics.actualProfitMarginPct,
          wastePct: lastReport.metrics.wastePct,
          spoilagePct: lastReport.metrics.spoilagePct,
          supplierDiscountPct: lastReport.metrics.supplierDiscounts.effectivePct,
          debtToEquityRatio: lastReport.metrics.financingInterestRate.debtToEquityRatio,
          annualInterestRatePct: lastReport.metrics.financingInterestRate.annualRatePct,
        }
      : null,
  };

  return aiQueue.run(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_CHAT_TIMEOUT_MS);

    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'iradi-director',
          format: 'json',
          stream: false,
          options: {
            temperature: 0.45,
          },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: JSON.stringify(compactSnapshot) },
          ],
        }),
      });

      if (!res.ok) {
        console.warn(`[IRADI AI] HTTP ${res.status} for team ${teamState.teamId}; using fallback.`);
        return generateRandomRoundScenario(teamState, lastReport, scenarioSeed, eventIntensity);
      }

      const data = (await res.json()) as { message?: { content?: string }; response?: string };
      const rawContent = data?.message?.content ?? data?.response ?? '';
      const jsonObj = JSON.parse(rawContent) as unknown;
      const parsed = AiDirectorResponseSchema.safeParse(jsonObj);

      if (!parsed.success) {
        console.warn(`[IRADI AI] Invalid schema for team ${teamState.teamId}; using fallback.`);
        return generateRandomRoundScenario(teamState, lastReport, scenarioSeed, eventIntensity);
      }

      return {
        modifiers: clampAiModifiers(parsed.data.modifiers),
        storySummaryAr: parsed.data.storySummaryAr,
        breakingHeadlineAr: parsed.data.breakingHeadlineAr,
        privateChallenge: parsed.data.privateChallenge,
        source: 'ollama',
      };
    } catch (err) {
      console.warn(
        `[IRADI AI] Fallback triggered for team ${teamState.teamId}: ${(err as Error).message}`
      );
      return generateRandomRoundScenario(teamState, lastReport, scenarioSeed, eventIntensity);
    } finally {
      clearTimeout(timer);
    }
  });
}
