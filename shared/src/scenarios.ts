import { DEFAULT_AI_MODIFIERS } from './constants.js';
import { clampAiModifiers } from './engine.js';
import { createPrng } from './prng.js';
import type {
  AiDirectorResponse,
  AiEconomyModifiers,
  DepartmentRole,
  EventIntensity,
  PrivateChallenge,
  RoundSettlementReport,
  TeamState,
} from './types.js';

interface OpeningScenarioTemplate {
  id: string;
  headlineAr: string;
  storyAr: string;
  modifiers: Partial<AiEconomyModifiers>;
  challenge: PrivateChallenge;
}

const OPENING_SCENARIOS: OpeningScenarioTemplate[] = [
  {
    id: 'ramadan-pre-stock',
    headlineAr: 'افتتاحية السوق: قفزة موسمية مبكرة تدفع تجار التجزئة لتأمين المخزون',
    storyAr:
      'بدأت سلاسل التجزئة حجز كميات كبيرة مبكراً. من يملك مخزوناً متاحاً وتسعيراً ذكياً سيجني هوامش ممتازة، بشرط ألا يستهلك النقل الجوي سيولته.',
    modifiers: { marketDemandMultiplier: 1.12, freightCostMultiplier: 1.06, supplierDiscountBonus: 0.015 },
    challenge: {
      targetDepartment: 'procurement',
      titleAr: 'تأمين الدفعة الافتتاحية دون تجميد السيولة',
      descriptionAr: 'الطلب الافتتاحي نشط؛ وازن بين المورد الإقليمي السريع والشحن البحري الاقتصادي.',
      recommendedActionAr: 'ادمج طلبية إقليمية متوسطة مع دفعة بحرية منتظمة وحافظ على سيولة تفوق 350,000 ر.س.',
    },
  },
  {
    id: 'red-sea-surcharge',
    headlineAr: 'افتتاحية السوق: ازدحام موانئ البحر الأحمر يرفع كلفة الشحن البحري',
    storyAr:
      'تواجه خطوط الملاحة البحرية بطئاً مؤقتاً وارتفاعاً في رسوم الحاويات، بينما يحافظ المورد الإقليمي على سرعة التوصيل مقابل تكلفة وحدة أعلى.',
    modifiers: { freightCostMultiplier: 1.18, marketDemandMultiplier: 1.02, spoilageRiskMultiplier: 1.05 },
    challenge: {
      targetDepartment: 'supplyChain',
      titleAr: 'ضبط تكلفة الشحن والتخزين من الجولة الأولى',
      descriptionAr: 'الرسوم اللوجستية مرتفعة؛ تجنب الشحن الجوي غير الضروري وراقب سعة المستودع المملوك.',
      recommendedActionAr: 'اعتمد التوصيل البحري المنتظم وأبقِ حجم المخزون المتوقع دون 8,000 وحدة لتفادي رسوم الفائض.',
    },
  },
  {
    id: 'credit-tightening-start',
    headlineAr: 'افتتاحية السوق: المصارف تشدد شروط التمويل قصير الأجل مع بداية الربع',
    storyAr:
      'ارتفعت تكلفة التمويل المرجعية، ما يجعل الاعتماد المفرط على السحب الائتماني مكلفاً مقارنة بالتفاوض على خصومات أو شروط آجل ذكية.',
    modifiers: { baseInterestRateDelta: 0.02, marketDemandMultiplier: 0.98, supplierDiscountBonus: 0.02 },
    challenge: {
      targetDepartment: 'finance',
      titleAr: 'حماية الهامش من فوائد السحب الائتماني',
      descriptionAr: 'الفائدة الأساسية مرتفعة هذا الربع؛ كل سحب ائتماني غير ضروري يضغط على صافي الربح.',
      recommendedActionAr: 'اضبط سقوف الإدارات بصرامة وفضّل التمويل الذاتي أو التحوط عند استيراد شحنات كبيرة.',
    },
  },
  {
    id: 'consumer-value-hunt',
    headlineAr: 'افتتاحية السوق: المستهلك يبحث عن السعر العادل وسط منافسة متصاعدة',
    storyAr:
      'حساسية الأسعار في السوق أعلى من المعتاد؛ التسعير المبالغ فيه يضعف المبيعات الفعلية بينما الخصومات المدروسة تجذب عقود B2B.',
    modifiers: { marketDemandMultiplier: 0.94, wasteRiskMultiplier: 1.08, supplierDiscountBonus: 0.03 },
    challenge: {
      targetDepartment: 'salesMarketing',
      titleAr: 'معادلة التسعير الذكي مقابل الخصم الترويجي',
      descriptionAr: 'السوق حساس للسعر؛ تجنب الإعلانات المكثفة بسعر بيع مرتفع أو مخزون ناقص.',
      recommendedActionAr: 'حدد سعراً تنافسياً قرب 380–395 ر.س واربط التوقع الاسمي بالمخزون الفعلي.',
    },
  },
  {
    id: 'heatwave-logistics',
    headlineAr: 'افتتاحية السوق: موجة حر مبكرة تختبر جودة التخزين المبرد وسلاسة التوريد',
    storyAr:
      'درجات الحرارة المرتفعة ترفع حساسية البضائع في المستودعات الاقتصادية والمكشوفة وتزيد قيمة الفحص المسبق قبل الشحن.',
    modifiers: { spoilageRiskMultiplier: 1.18, freightCostMultiplier: 1.04, marketDemandMultiplier: 1.04 },
    challenge: {
      targetDepartment: 'supplyChain',
      titleAr: 'الوقاية المبكرة من التلف الحراري',
      descriptionAr: 'التخزين الاقتصادي قد يكلفك شطب مخزون أسرع من المتوقع خلال موجة الحر.',
      recommendedActionAr: 'فعّل التخزين المبرد وسياسة FEFO ونظّم وتيرة توريد معتدلة.',
    },
  },
  {
    id: 'b2b-enterprise-boom',
    headlineAr: 'افتتاحية السوق: موجة عقود توريد شركات B2B تفتح شهية المبيعات والائتمان',
    storyAr:
      'توسعت طلبات الجملة من الشركات الكبرى مقابل شروط تحصيل آجلة، ما يكافئ من يخطط لتحصيل السيولة قبل التوسع في الطلبات.',
    modifiers: { marketDemandMultiplier: 1.16, supplierDiscountBonus: 0.025, wasteRiskMultiplier: 0.95 },
    challenge: {
      targetDepartment: 'salesMarketing',
      titleAr: 'اقتناص عقود B2B دون الوقوع في عجز غرامات التسليم',
      descriptionAr: 'الوفاء بأقل من التزامات الجملة يفرض غرامات تعاقدية ويربك التدفق النقدي.',
      recommendedActionAr: 'ارفع حصة B2B فقط بمقدار ما يغطيه مخزونك الفعلي والوصول الإقليمي.',
    },
  },
  {
    id: 'supplier-rebate-window',
    headlineAr: 'افتتاحية السوق: نافذة خصومات توريد مؤقتة لمشتري الكميات المنضبطة',
    storyAr:
      'أطلق الموردون عروض خصم إضافية للطلبيات الكبيرة والاتفاقيات الإطارية، لكن التكديس المفرط قد يحول الخصم إلى رسوم تخزين وتلف.',
    modifiers: { supplierDiscountBonus: 0.05, freightCostMultiplier: 0.96, marketDemandMultiplier: 1.03 },
    challenge: {
      targetDepartment: 'procurement',
      titleAr: 'استثمار خصم المورد دون إغراق المستودع',
      descriptionAr: 'الخصومات مغرية، لكن المخزون الزائد يأكل السيولة ويرفع التلف في الجولات القادمة.',
      recommendedActionAr: 'احسب نقطة التعادل بين خصم الحجم وتكلفة التخزين الإضافي قبل توسيع الطلبية.',
    },
  },
  {
    id: 'steady-balanced-quarter',
    headlineAr: 'افتتاحية السوق: ربع تجاري متوازن يختبر انضباط التنسيق بين الإدارات الأربع',
    storyAr:
      'الأوضاع الاقتصادية مستقرة نسبياً مع هامش طلب إيجابي طفيف؛ الفارق الحقيقي سيصنعه التناغم بين المالية والمشتريات وسلاسل الإمداد والمبيعات.',
    modifiers: { marketDemandMultiplier: 1.05, freightCostMultiplier: 1.0, supplierDiscountBonus: 0.015 },
    challenge: {
      targetDepartment: 'finance',
      titleAr: 'ترسيخ التوازن الرباعي من الجولة الأولى',
      descriptionAr: 'البداية المتوازنة تمنحك فرصة لبناء مركز نقدي ومخزني مريح قبل اشتداد تقلبات السوق.',
      recommendedActionAr: 'اتفق مع فريقك على سعر مستقر وتدفق مخزني يغطي الطلب مع احتياطي نقدي آمن.',
    },
  },
];

interface MacroEventTemplate {
  id: string;
  headlineAr: string;
  storyAr: string;
  modifiers: Partial<AiEconomyModifiers>;
  focusRole: DepartmentRole;
  titleAr: string;
  actionAr: string;
}

const MACRO_EVENTS: MacroEventTemplate[] = [
  {
    id: 'festival-demand-surge',
    headlineAr: 'عاجل: طفرة طلب استهلاكية تدفع مبيعات التجزئة للصعود بنسبة ملحوظة',
    storyAr: 'شهدت الأسواق موجة إنفاق متسارعة؛ الفرق ذات الجاهزية المخزنية ستضاعف هوامشها.',
    modifiers: { marketDemandMultiplier: 1.22, wasteRiskMultiplier: 1.05, freightCostMultiplier: 1.06 },
    focusRole: 'salesMarketing',
    titleAr: 'استثمار الطفرة دون احتراق إعلاني',
    actionAr: 'ارفع السعر تدريجياً ووجّه التوقع وفق المخزون القابل للتسليم.',
  },
  {
    id: 'shipping-lane-bottleneck',
    headlineAr: 'عاجل: تأخر في ممرات الشحن البحري يرفع تكاليف النقل والرسوم الجمركية',
    storyAr: 'تكدس الحاويات رفع أجور الشحن؛ التخطيط الاستباقي بين المشتريات والإمداد أصبح حاسماً.',
    modifiers: { freightCostMultiplier: 1.28, spoilageRiskMultiplier: 1.12, marketDemandMultiplier: 0.99 },
    focusRole: 'supplyChain',
    titleAr: 'احتواء قفزة أجور الشحن',
    actionAr: 'تجنب الشحن الجوي المكلف إلا لعجز حاد ومؤكد الربحية.',
  },
  {
    id: 'central-bank-rate-hike',
    headlineAr: 'عاجل: تشديد نقدي يرفع فوائد التسهيلات الائتمانية والقروض التشغيلية',
    storyAr: 'تكلفة التمويل تضغط على الشركات عالية المديونية وتمنح أصحاب السيولة أفضلية.',
    modifiers: { baseInterestRateDelta: 0.032, marketDemandMultiplier: 0.93, supplierDiscountBonus: 0.02 },
    focusRole: 'finance',
    titleAr: 'تقليص المديونية وحماية التدفق النقدي',
    actionAr: 'تجنب السحوبات الائتمانية الكبيرة وسدّد جزءاً من الخط إن توفرت السيولة.',
  },
  {
    id: 'commodity-glut-discount',
    headlineAr: 'عاجل: فائض معروض عالمي يمنح الموردين شهية لتقديم خصومات حجم استثنائية',
    storyAr: 'هبطت أسعار الجملة لدى المصانع الكبرى مؤقتاً ما يفتح باباً لخفض تكلفة الوحدة.',
    modifiers: { supplierDiscountBonus: 0.065, freightCostMultiplier: 0.92, marketDemandMultiplier: 1.04 },
    focusRole: 'procurement',
    titleAr: 'اقتناص خصم الجملة دون تكديس سام',
    actionAr: 'اطلب دفعة اقتصادية ذكية فقط بما يستوعبه المستودع والطلب القادم.',
  },
  {
    id: 'summer-spoilage-alert',
    headlineAr: 'عاجل: تحذير مناخي يرفع خسائر التلف في المستودعات غير المبردة',
    storyAr: 'ارتفاع الرطوبة والحرارة يسرّع تدهور المخزون المتقادم الذي يغفل عن سياسة FEFO.',
    modifiers: { spoilageRiskMultiplier: 1.28, wasteRiskMultiplier: 1.14, marketDemandMultiplier: 1.01 },
    focusRole: 'supplyChain',
    titleAr: 'التحول الفوري للتبريد والـ FEFO',
    actionAr: 'فعّل التخزين المبرد وتصريف الدفعات الأقدم قبل تآكل قيمتها.',
  },
  {
    id: 'price-war-cool-down',
    headlineAr: 'عاجل: حرب أسعار بين المنافسين تضغط على الطلب الاسمي وتكافئ التميز',
    storyAr: 'تشبّع السوق بعروض مخفضة، ما يجعل الإنفاق الإعلاني العشوائي سريع الهدر.',
    modifiers: { marketDemandMultiplier: 0.84, wasteRiskMultiplier: 1.22, supplierDiscountBonus: 0.025 },
    focusRole: 'salesMarketing',
    titleAr: 'ضبط الإنفاق الإعلاني في سوق متباطئ',
    actionAr: 'قلّص الإعلانات غير المجدية وركّز على تسعير متوازن يحافظ على الهامش.',
  },
  {
    id: 'freight-relief-boom',
    headlineAr: 'عاجل: انفراجة في سلاسل التوريد تخفض رسوم الشحن وتنعش العقود التجارية',
    storyAr: 'تراجعت أجور الحاويات وعاد الطلب المؤسسي B2B بقوة إلى السوق.',
    modifiers: { freightCostMultiplier: 0.88, marketDemandMultiplier: 1.18, baseInterestRateDelta: -0.01 },
    focusRole: 'procurement',
    titleAr: 'تسريع وتيرة التوريد منخفض الكلفة',
    actionAr: 'وسّع حصة الشحن الاقتصادي والمنتظم لبناء هامش ربح قوي.',
  },
  {
    id: 'fx-volatility-spike',
    headlineAr: 'عاجل: تقلبات عملات في عقود الاستيراد تختبر فعالية التحوط المالي',
    storyAr: 'حركة العملات ترفع مخاطر تكلفة الشحنات غير المحوطة مقارنة بالعقود المؤمنة.',
    modifiers: { baseInterestRateDelta: 0.015, freightCostMultiplier: 1.14, supplierDiscountBonus: 0.015 },
    focusRole: 'finance',
    titleAr: 'تفعيل التحوط ضد تقلبات الاستيراد',
    actionAr: 'ادرس تفعيل التحوط النقدي عند وجود طلبيات استيراد كبيرة.',
  },
  {
    id: 'corporate-procurement-wave',
    headlineAr: 'عاجل: موجة مناقصات قطاع الأعمال ترفع الطلب على عقود B2B المستقرة',
    storyAr: 'الشركات الكبرى تبحث عن موردين موثوقين بمستويات خدمة عالية ومخزون مضمون.',
    modifiers: { marketDemandMultiplier: 1.15, wasteRiskMultiplier: 0.9, spoilageRiskMultiplier: 0.95 },
    focusRole: 'salesMarketing',
    titleAr: 'تعزيز حصة عقود الأعمال المضمونة',
    actionAr: 'ارفع حصة B2B بما يتناسب مع المخزون الجاهز لتجنب غرامات التأخير.',
  },
  {
    id: 'customs-inspection-wave',
    headlineAr: 'عاجل: حملة تدقيق جمركي مشددة ترفع قيمة الفحص المسبق وتؤخر غير المطابق',
    storyAr: 'الشحنات غير المفحوصة مسبقاً تواجه احتمالية تعطّل أو شطب جزئي عند الوصول.',
    modifiers: { spoilageRiskMultiplier: 1.16, freightCostMultiplier: 1.12, wasteRiskMultiplier: 1.1 },
    focusRole: 'procurement',
    titleAr: 'تأمين الجودة عبر الفحص المسبق',
    actionAr: 'فعّل خيار الفحص المسبق للطلبيات وتجنب التوريد العشوائي.',
  },
  {
    id: 'liquidity-easing-quarter',
    headlineAr: 'عاجل: تيسير ائتماني وتسهيلات تمويلية تخفف تكلفة رأس المال العامل',
    storyAr: 'انخفاض الفائدة المرجعية يمنح متنفساً للشركات الراغبة في تمويل التوسع المدروس.',
    modifiers: { baseInterestRateDelta: -0.018, marketDemandMultiplier: 1.09, supplierDiscountBonus: 0.02 },
    focusRole: 'finance',
    titleAr: 'إعادة هيكلة التمويل بكلفة أقل',
    actionAr: 'استفد من تراجع الفائدة لتغطية التوريد المربح دون إفراط.',
  },
  {
    id: 'ad-fatigue-market',
    headlineAr: 'عاجل: إرهاق إعلاني يقلص عائد الحملات الرقمية ويكافئ قوة العلامة والثقة',
    storyAr: 'تكلفة الاستحواذ الإعلاني ارتفعت؛ الاعتماد على القيمة والسعر أدق من الحرق التسويقي.',
    modifiers: { wasteRiskMultiplier: 1.25, marketDemandMultiplier: 0.96, freightCostMultiplier: 0.98 },
    focusRole: 'salesMarketing',
    titleAr: 'الانتقال من الحرق الإعلاني لقوة السعر',
    actionAr: 'خفّف إعلانات الأداء المفرطة وحافظ على توازن العرض والمخزون.',
  },
  {
    id: 'port-fast-track',
    headlineAr: 'عاجل: افتتاح مسار تخليص سريع يرفع كفاءة المخزون ويقلص فاقد المناولة',
    storyAr: 'تسارع وتيرة التخليص يقلل الهدر التشغيلي ويزيد جاذبية الشحن البحري المنتظم.',
    modifiers: { freightCostMultiplier: 0.9, spoilageRiskMultiplier: 0.88, marketDemandMultiplier: 1.08 },
    focusRole: 'supplyChain',
    titleAr: 'استغلال مسار التخليص السريع',
    actionAr: 'خفّف التكاليف اللوجستية الطارئة ووازن السعة التخزينية.',
  },
  {
    id: 'mixed-turbulence',
    headlineAr: 'عاجل: تقلبات مزدوجة في الطلب والشحن تضع مرونة الإدارة التنفيذية على المحك',
    storyAr: 'السوق يتأرجح بين طلب متقلب وكلفة لوجستية حساسة؛ التناغم بين الإدارات يصنع الفارق.',
    modifiers: { marketDemandMultiplier: 0.91, freightCostMultiplier: 1.18, spoilageRiskMultiplier: 1.14, supplierDiscountBonus: 0.04 },
    focusRole: 'finance',
    titleAr: 'إدارة الأزمة المزدوجة بالانضباط النقدي',
    actionAr: 'احفظ السيولة فوق منطقة الخطر ولا تجازف بشحنات أو دعاية تتجاوز الطلب.',
  },
];

function scaleDeviation(value: number, neutral: number, intensity: EventIntensity): number {
  const factor = intensity === 'calm' ? 0.55 : intensity === 'chaotic' ? 1.4 : 1.0;
  return neutral + (value - neutral) * factor;
}

function buildDiagnosticChallenge(
  state: TeamState,
  lastReport: RoundSettlementReport,
  fallback: MacroEventTemplate
): PrivateChallenge {
  const m = lastReport.metrics;
  const f = lastReport.financials;

  if (m.spoilagePct >= 4.5) {
    return {
      targetDepartment: 'supplyChain',
      titleAr: 'إنذار تلف المخزون المتصاعد',
      descriptionAr: `سجلت شركتكم ${m.spoilagePct}% تلفاً (${m.spoilageBreakdown.spoilageCostSar.toLocaleString('en-US')} ر.س).`,
      recommendedActionAr: 'فعّل التخزين المبرد وسياسة FEFO وقلل الكميات الراكدة.',
    };
  }
  if (f.demandFulfillmentRatePct < 82 || m.wasteBreakdown.wastedAdSpendSar > 15_000) {
    return {
      targetDepartment: 'salesMarketing',
      titleAr: 'فجوة بين التسويق والمخزون الفعلي',
      descriptionAr: `أُهدر ${m.wasteBreakdown.wastedAdSpendSar.toLocaleString('en-US')} ر.س من الإعلانات لعدم توفر البضاعة.`,
      recommendedActionAr: 'اربط التوقع الاسمي بالمخزون المتاح وتجنب تضخيم الإعلانات.',
    };
  }
  if (m.financingInterestRate.debtToEquityRatio >= 0.65 || f.endingCashSar < 450_000) {
    return {
      targetDepartment: 'finance',
      titleAr: 'ضغط السيولة وارتفاع الرافعة المالية',
      descriptionAr: `السيولة الختامية ${f.endingCashSar.toLocaleString('en-US')} ر.س ونسبة الدين ${m.financingInterestRate.debtToEquityRatio}.`,
      recommendedActionAr: 'اضبط سقوف الإنفاق وسدد جزءاً من الائتمان فور تحسن التدفق.',
    };
  }
  return {
    targetDepartment: fallback.focusRole,
    titleAr: fallback.titleAr,
    descriptionAr: fallback.storyAr,
    recommendedActionAr: fallback.actionAr,
  };
}

/**
 * Picks a randomized Round-1 opening market scenario seeded cleanly per match
 * so every game starts fresh while all companies in the same room share the same Round-1 market.
 */
export function pickOpeningScenario(
  scenarioSeed: string,
  intensity: EventIntensity = 'normal'
): AiDirectorResponse {
  const prng = createPrng(`${scenarioSeed}:opening`);
  const index = Math.floor(prng.next() * OPENING_SCENARIOS.length);
  const chosen = OPENING_SCENARIOS[index] ?? OPENING_SCENARIOS[0]!;

  const jitterDemand = prng.range(-0.025, 0.025);
  const jitterFreight = prng.range(-0.02, 0.02);

  const modifiers = clampAiModifiers({
    marketDemandMultiplier: scaleDeviation(
      (chosen.modifiers.marketDemandMultiplier ?? DEFAULT_AI_MODIFIERS.marketDemandMultiplier) + jitterDemand,
      1,
      intensity
    ),
    baseInterestRateDelta: scaleDeviation(
      chosen.modifiers.baseInterestRateDelta ?? DEFAULT_AI_MODIFIERS.baseInterestRateDelta,
      0,
      intensity
    ),
    spoilageRiskMultiplier: scaleDeviation(
      chosen.modifiers.spoilageRiskMultiplier ?? DEFAULT_AI_MODIFIERS.spoilageRiskMultiplier,
      1,
      intensity
    ),
    wasteRiskMultiplier: scaleDeviation(
      chosen.modifiers.wasteRiskMultiplier ?? DEFAULT_AI_MODIFIERS.wasteRiskMultiplier,
      1,
      intensity
    ),
    freightCostMultiplier: scaleDeviation(
      (chosen.modifiers.freightCostMultiplier ?? DEFAULT_AI_MODIFIERS.freightCostMultiplier) + jitterFreight,
      1,
      intensity
    ),
    supplierDiscountBonus: scaleDeviation(
      chosen.modifiers.supplierDiscountBonus ?? DEFAULT_AI_MODIFIERS.supplierDiscountBonus,
      0,
      intensity
    ),
  });

  return {
    modifiers,
    storySummaryAr: chosen.storyAr,
    breakingHeadlineAr: chosen.headlineAr,
    privateChallenge: chosen.challenge,
    source: 'fallback',
  };
}

/**
 * Generates a dynamic randomized macro market scenario per round (shared across companies
 * in the same room for fairness) blended with company-specific diagnostics.
 */
export function generateRandomRoundScenario(
  state: TeamState,
  lastReport: RoundSettlementReport | null,
  scenarioSeed: string,
  intensity: EventIntensity = 'normal'
): AiDirectorResponse {
  if (!lastReport) {
    return pickOpeningScenario(scenarioSeed, intensity);
  }

  const macroPrng = createPrng(`${scenarioSeed}:macro:r${state.round + 1}`);
  const eventIndex = Math.floor(macroPrng.next() * MACRO_EVENTS.length);
  const event = MACRO_EVENTS[eventIndex] ?? MACRO_EVENTS[0]!;

  // Small stochastic ripple per team (subtle +/-3% variance) scaled by intensity
  const teamPrng = createPrng(`${scenarioSeed}:team:${state.teamId}:r${state.round + 1}`);
  const demandNoise = teamPrng.range(-0.025, 0.025);
  const spoilageStress = lastReport.metrics.spoilagePct >= 5.5 ? 0.08 : 0;
  const wasteStress = lastReport.financials.demandFulfillmentRatePct < 78 ? 0.06 : 0;
  const debtStress = lastReport.metrics.financingInterestRate.debtToEquityRatio >= 0.7 ? 0.008 : 0;

  const modifiers = clampAiModifiers({
    marketDemandMultiplier: scaleDeviation(
      (event.modifiers.marketDemandMultiplier ?? 1) + demandNoise,
      1,
      intensity
    ),
    baseInterestRateDelta: scaleDeviation(
      (event.modifiers.baseInterestRateDelta ?? 0) + debtStress,
      0,
      intensity
    ),
    spoilageRiskMultiplier: scaleDeviation(
      (event.modifiers.spoilageRiskMultiplier ?? 1) + spoilageStress,
      1,
      intensity
    ),
    wasteRiskMultiplier: scaleDeviation(
      (event.modifiers.wasteRiskMultiplier ?? 1) + wasteStress,
      1,
      intensity
    ),
    freightCostMultiplier: scaleDeviation(
      event.modifiers.freightCostMultiplier ?? 1,
      1,
      intensity
    ),
    supplierDiscountBonus: scaleDeviation(
      event.modifiers.supplierDiscountBonus ?? 0,
      0,
      intensity
    ),
  });

  const challenge = buildDiagnosticChallenge(state, lastReport, event);

  return {
    modifiers,
    storySummaryAr: event.storyAr,
    breakingHeadlineAr: event.headlineAr,
    privateChallenge: challenge,
    source: 'fallback',
  };
}
