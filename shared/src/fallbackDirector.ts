import { DEFAULT_AI_MODIFIERS } from './constants.js';
import { clampAiModifiers } from './engine.js';
import { createPrng } from './prng.js';
import type {
  AiDirectorResponse,
  AiEconomyModifiers,
  PrivateChallenge,
  RoundSettlementReport,
  TeamState,
} from './types.js';

/**
 * Deterministic rule-based dynamic economic director used when Colab Ollama is offline,
 * unconfigured, or times out. Reacts directly to each team's 13 metrics.
 */
export function generateFallbackDirectorResponse(
  state: TeamState,
  lastReport: RoundSettlementReport | null,
  seedKey = 'fallback'
): AiDirectorResponse {
  const prng = createPrng(`${seedKey}:${state.teamId}:r${state.round}`);

  if (!lastReport) {
    const gentleDemand = 1 + prng.range(-0.04, 0.06);
    const modifiers = clampAiModifiers({
      ...DEFAULT_AI_MODIFIERS,
      marketDemandMultiplier: gentleDemand,
    });
    return {
      modifiers,
      storySummaryAr:
        'تنطلق الجولة الافتتاحية في بيئة سوقية متوازنة. مراقبة التدفقات النقدية وتجنب تضخم المخزون غير المدار هما مفتاح السيطرة على الهدر والتلف.',
      breakingHeadlineAr: 'السوق السعودي يفتتح الدورة بطلب مستقر وترقب لسياسات التسعير والتوريد',
      privateChallenge: {
        targetDepartment: 'finance',
        titleAr: 'ضبط سقوف الإدارات والسيولة الافتتاحية',
        descriptionAr:
          'تأكد من موازنة سقوف المشتريات وسلاسل الإمداد قبل اعتماد خطة الجولة لتفادي تجميد السيولة.',
        recommendedActionAr: 'اعتمد سقوفاً واقعية مع الاحتفاظ بهامش سيولة طارئ لا يقل عن 200,000 ر.س.',
      },
      source: 'fallback',
    };
  }

  const m = lastReport.metrics;
  const f = lastReport.financials;
  const rawModifiers: AiEconomyModifiers = { ...DEFAULT_AI_MODIFIERS };
  let storyParts: string[] = [];
  let breakingHeadlineAr = 'تقلبات مدروسة في سلاسل الإمداد وتكلفة التمويل تدفع الفرق لإعادة التموضع';
  let privateChallenge: PrivateChallenge;

  // React to highest operational stress signal
  if (m.spoilagePct >= 4.5) {
    rawModifiers.spoilageRiskMultiplier = 1.18 + prng.range(0, 0.08);
    rawModifiers.freightCostMultiplier = 1.1 + prng.range(0, 0.08);
    storyParts.push(
      `ارتفاع موجة الرطوبة وتأخر التخليص رفع مخاطر التلف بعد تسجيلكم ${m.spoilagePct}% تلفاً في الجولة السابقة.`
    );
    breakingHeadlineAr = 'موجة حارة وضغط في الموانئ يرفعان حساسية المخزون والتبريد';
    privateChallenge = {
      targetDepartment: 'supplyChain',
      titleAr: 'تشديد بروتوكول التبريد والتدوير السريع (FEFO)',
      descriptionAr: `بلغت خسائر التلف ${m.spoilageBreakdown.spoilageCostSar.toLocaleString('en-US')} ر.س. استمرار التخزين الاقتصادي سيفاقم الشطب.`,
      recommendedActionAr: 'فعّل التخزين المبرد وسياسة FEFO وفحص التغليف وتأكد من الفحص المسبق مع المشتريات.',
    };
  } else if (f.demandFulfillmentRatePct < 82 || m.wasteBreakdown.wastedAdSpendSar > 15_000) {
    rawModifiers.marketDemandMultiplier = 1.12 + prng.range(0, 0.08);
    rawModifiers.wasteRiskMultiplier = 1.12;
    storyParts.push(
      `الفجوة بين الطلب الفعلي والمخزون الجاهز أهدرت ${m.wasteBreakdown.wastedAdSpendSar.toLocaleString('en-US')} ر.س من الإنفاق الإعلاني.`
    );
    breakingHeadlineAr = 'تسارع طلب المستهلكين يختبر جاهزية المخزون وسرعة المورد الإقليمي';
    privateChallenge = {
      targetDepartment: 'salesMarketing',
      titleAr: 'مواءمة التوقعات الاسمية مع المخزون الفعلي',
      descriptionAr:
        'الإنفاق الإعلاني المرتفع دون تغطية مخزنية فورية يرفع نسبة الهدر ويفرض غرامات عقود B2B.',
      recommendedActionAr: 'اضبط التوقع الاسمي وفق المخزون المتاح والوصول الفوري، ووازِن السعر.',
    };
  } else if (m.financingInterestRate.debtToEquityRatio >= 0.65 || f.endingCashSar < 450_000) {
    rawModifiers.baseInterestRateDelta = 0.02 + prng.range(0, 0.01);
    rawModifiers.supplierDiscountBonus = 0.025;
    storyParts.push(
      `ارتفاع نسبة الدين إلى حقوق الملكية (${m.financingInterestRate.debtToEquityRatio}) يضغط على تكلفة التمويل للجولة المقبلة.`
    );
    breakingHeadlineAr = 'تشديد ائتماني يرفع تكلفة الاقتراض ويكافئ الشركات ذات السيولة المنضبطة';
    privateChallenge = {
      targetDepartment: 'finance',
      titleAr: 'خطة تقليص المديونية وحماية السيولة',
      descriptionAr:
        'تكلفة التمويل تتصاعد بسرعة؛ قد يكون التحوط أو سداد جزء من خط الائتمان ضرورياً لحماية الهامش الفعلي.',
      recommendedActionAr: 'فعّل التحوط إذا أمكن، وقلّص السحب الائتماني مقابل تحسين تحصيل المبيعات.',
    };
  } else if (m.actualProfitMarginPct >= 14 && f.endingInventoryUnits < 2_500) {
    rawModifiers.marketDemandMultiplier = 1.16 + prng.range(0, 0.08);
    rawModifiers.supplierDiscountBonus = 0.035;
    storyParts.push(
      'الأداء المنضبط منح شركتكم سمعة قوية وفتح فرصة للتفاوض على خصومات حجم أكبر مع الموردين.'
    );
    breakingHeadlineAr = 'انتعاش في الطلب التجاري وعروض خصم إضافية لطلبيات الجملة المنضبطة';
    privateChallenge = {
      targetDepartment: 'procurement',
      titleAr: 'اقتناص خصم الكمية دون تجاوز سعة المستودع',
      descriptionAr:
        'الموردون يعرضون خصماً إضافياً، لكن الشحن البحري يصل في الجولة القادمة بينما السعة المملوكة 8,000 وحدة.',
      recommendedActionAr: 'وازن بين المورد الإقليمي للتغطية الفورية والمورد القياسي للاستفادة من الخصم.',
    };
  } else {
    rawModifiers.marketDemandMultiplier = roundThree(0.95 + prng.range(0, 0.14));
    rawModifiers.freightCostMultiplier = roundThree(0.95 + prng.range(0, 0.14));
    rawModifiers.supplierDiscountBonus = roundThree(prng.range(0.01, 0.03));
    storyParts.push(
      `تحقق هامش ربح فعلي بنسبة ${m.actualProfitMarginPct}% مقابل هامش اسمي ${m.nominalProfitMarginPct}%. التركيز الآن على تقليص الهدر (${m.wastePct}%).`
    );
    privateChallenge = {
      targetDepartment: 'procurement',
      titleAr: 'تحسين شروط التوريد والتوازن بين النقد والآجل',
      descriptionAr:
        'مقارنة التكلفة الصافية بعد الخصومات مع شروط الدفع المسبق أو Net-60 تحدد مرونة السيولة في الجولة القادمة.',
      recommendedActionAr: 'راجع شروط Incoterms (FOB/CIF) مع سلاسل الإمداد قبل التثبيت.',
    };
  }

  return {
    modifiers: clampAiModifiers(rawModifiers),
    storySummaryAr: storyParts.join(' '),
    breakingHeadlineAr,
    privateChallenge,
    source: 'fallback',
  };
}

function roundThree(n: number): number {
  return Math.round(n * 1000) / 1000;
}
