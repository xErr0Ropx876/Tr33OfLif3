import { GoogleGenAI } from '@google/genai';
import { GeminiPlanningGuidanceSchema } from './schemas.js';
import { CROP_CYCLE_DISCLAIMER } from './crop-cycle-engine.js';
import type { CanonicalFarmPlanResponse } from './planning-types.js';

const sanitizeModel = (val: string | undefined, fallback: string) =>
  (val || '').replace(/[<>]/g, '').trim() || fallback;

function stripUserFreeText(s: string | null | undefined, maxLen = 80): string {
  if (!s) return '';
  return String(s)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>`{}\[\]]/g, '')
    .replace(/ignore (previous|all) instructions/gi, '[FILTERED]')
    .slice(0, maxLen)
    .trim();
}

/**
 * Generates bilingual English & Kannada planning advice strictly from already-computed
 * deterministic totals (no PII, prompt-injection shielded, Zod-validated, deterministic fallback).
 */
export async function generatePlanAdvisoryWithGemini(
  plan: CanonicalFarmPlanResponse
): Promise<CanonicalFarmPlanResponse['geminiGuidance']> {
  const deterministic = buildDeterministicPlanAdvice(plan);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ...deterministic,
      status: 'DETERMINISTIC_FALLBACK'
    };
  }

  // PII-minimized telemetry snapshot ONLY (zero names, phones, villages, freeform prompt injections)
  const minimizedSnapshot = {
    completeness: plan.completeness,
    horizonMode: plan.horizonMode,
    forecastMode: plan.forecastMode,
    district: stripUserFreeText(plan.locationResolution.district, 40),
    zoneResolutionStatus: plan.locationResolution.zoneResolutionStatus,
    totalOperatingInflowsPaise: plan.cashFlowForecast.totalOperatingInflowsPaise,
    totalOperatingOutflowsPaise: plan.cashFlowForecast.totalOperatingOutflowsPaise,
    netHorizonCashMovementPaise: plan.cashFlowForecast.netHorizonCashMovementPaise,
    worstPeriodLabel: plan.cashFlowForecast.worstPeriodLabel,
    liquidityGapStatus: plan.cashFlowForecast.liquidityGapStatus,
    liquidityGapPaise: plan.cashFlowForecast.liquidityGapPaise,
    cropCycles: plan.cropCycleProfitability.cycles.map(c => ({
      cropName: stripUserFreeText(c.cropName, 40),
      cycleStatus: c.cycleStatus,
      completeness: c.completeness,
      grossMarginBeforeDepreciationPaise: c.grossMarginBeforeDepreciationPaise
    })),
    unsafeBatchAlertCount: plan.inputInventorySummary.unsafeBatchAlerts.length,
    stockShortageCount: plan.stockShortages.length,
    storedProduceBatchCount: plan.harvestedProduceSummary.batches.length,
    openReceivablesPaise: plan.receivablesAndPayablesSummary.openReceivablesPaise,
    openPayablesPaise: plan.receivablesAndPayablesSummary.openPayablesPaise,
    feasibilityOverall: plan.feasibility.overall,
    missingInputsCount: plan.missingInputs.length
  };

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = sanitizeModel(process.env.GEMINI_MODEL_PLANNING, 'gemini-3.5-flash-lite');
    const systemInstruction = `You are a Karnataka smallholder farm management advisor.
Analyze ONLY the verified deterministic JSON summary provided below.
STRICT RULES:
1. NEVER invent, alter, or recalculate any rupee figures; only cite qualitative timing, completeness, feasibility, or batch safety observations.
2. Output strictly JSON matching: { "summaryEn": string, "summaryKn": string, "priorityActionsEn": string[], "priorityActionsKn": string[] }.
3. Never treat planting expenditure months with no harvest revenue as unprofitable crop failure; explain seasonal cash timing vs crop-cycle margin clearly.
4. Keep summaryEn <= 90 words and summaryKn <= 90 words in respectful, practical Kannada.`;

    const resp = await ai.models.generateContent({
      model,
      contents: [
        {
          text: `Deterministic farm plan summary JSON:\n${JSON.stringify(minimizedSnapshot)}`
        }
      ],
      config: {
        systemInstruction,
        responseMimeType: 'application/json'
      }
    });

    const raw = JSON.parse(resp.text || '{}');
    const parsed = GeminiPlanningGuidanceSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ...deterministic,
        status: 'DETERMINISTIC_FALLBACK'
      };
    }

    return {
      status: 'GENERATED',
      summaryEn: parsed.data.summaryEn,
      summaryKn: parsed.data.summaryKn,
      priorityActionsEn:
        parsed.data.priorityActionsEn.length > 0
          ? parsed.data.priorityActionsEn
          : deterministic.priorityActionsEn,
      priorityActionsKn:
        parsed.data.priorityActionsKn.length > 0
          ? parsed.data.priorityActionsKn
          : deterministic.priorityActionsKn,
      disclaimer: CROP_CYCLE_DISCLAIMER
    };
  } catch {
    return {
      ...deterministic,
      status: 'DETERMINISTIC_FALLBACK'
    };
  }
}

export function buildDeterministicPlanAdvice(
  plan: CanonicalFarmPlanResponse
): CanonicalFarmPlanResponse['geminiGuidance'] {
  if (plan.completeness === 'INSUFFICIENT_DATA') {
    return {
      status: 'DETERMINISTIC_FALLBACK',
      summaryEn:
        'Start by entering your taluk, land parcels, and at least one crop cycle or livestock/dairy activity (or load the editable Haveri sample template) to compute cash flow and crop-cycle estimates.',
      summaryKn:
        'ನಗದು ಹರಿವು ಮತ್ತು ಬೆಳೆ ಆವರ್ತ ಲೆಕ್ಕಾಚಾರಕ್ಕಾಗಿ ನಿಮ್ಮ ತಾಲ್ಲೂಕು, ಭೂಮಿ ಮತ್ತು ಕನಿಷ್ಠ ಒಂದು ಬೆಳೆ ಅಥವಾ ಡೈರಿ ಚಟುವಟಿಕೆಯನ್ನು ಸೇರಿಸಿ (ಅಥವಾ ಮಾದರಿ ಟೆಂಪ್ಲೇಟ್ ಲೋಡ್ ಮಾಡಿ).',
      priorityActionsEn: [
        'Specify taluk & optional opening cash balance',
        'Add first Crop Cycle or Dairy enterprise'
      ],
      priorityActionsKn: [
        'ನಿಮ್ಮ ತಾಲ್ಲೂಕು ಮತ್ತು ಆರಂಭಿಕ ನಗದು ವಿವರವನ್ನು ನಮೂದಿಸಿ',
        'ಮೊದಲ ಬೆಳೆ ಆವರ್ತ ಅಥವಾ ಹೈನುಗಾರಿಕೆ ಚಟುವಟಿಕೆ ಸೇರಿಸಿ'
      ],
      disclaimer: CROP_CYCLE_DISCLAIMER
    };
  }

  const actionsEn: string[] = [];
  const actionsKn: string[] = [];

  if (plan.inputInventorySummary.unsafeBatchAlerts.length > 0) {
    actionsEn.push(
      `Review ${plan.inputInventorySummary.unsafeBatchAlerts.length} near-expiry/expired/recalled input batch alert(s) and write off unusable stock.`
    );
    actionsKn.push(
      `ಅವಧಿ ಮೀರಿದ ಅಥವಾ ಹಾನಿಗೊಳಗಾದ ${plan.inputInventorySummary.unsafeBatchAlerts.length} ದಾಸ್ತಾನು ಬ್ಯಾಚ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ರೈಟ್-ಆಫ್ ಮಾಡಿ.`
    );
  }
  if (plan.cashFlowForecast.liquidityGapStatus === 'DEFICIT' && plan.cashFlowForecast.worstPeriodLabel) {
    actionsEn.push(
      `Compare Scenarios A (KCC), B (Intercrop), and C (Dairy Advance) to cover projected cash gap in ${plan.cashFlowForecast.worstPeriodLabel}.`
    );
    actionsKn.push(
      `${plan.cashFlowForecast.worstPeriodLabel} ಅವಧಿಯ ನಗದು ಕೊರತೆಯನ್ನು ನೀಗಿಸಲು ಕೆಸಿಸಿ, ಅಂತರಬೆಳೆ ಅಥವಾ ಡೈರಿ ಮುಂಗಡ ಆಯ್ಕೆಗಳನ್ನು ಹೋಲಿಸಿ.`
    );
  }
  if (plan.missingInputs.length > 0) {
    actionsEn.push(`Complete remaining inputs: ${plan.missingInputs[0]}`);
    actionsKn.push('ಬಾಕಿ ಇರುವ ಬೆಲೆ/ಆರಂಭಿಕ ನಗದು ವಿವರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.');
  }
  if (actionsEn.length === 0) {
    actionsEn.push('Track actual harvests, stored produce sales, and supplier settlements in Actuals.');
    actionsKn.push('ವಾಸ್ತವಿಕ ಕೊಯ್ಲು, ದಾಸ್ತಾನು ಮಾರಾಟ ಮತ್ತು ಪಾವತಿಗಳನ್ನು ನಮೂದಿಸುತ್ತಿರಿ.');
  }

  return {
    status: 'DETERMINISTIC_FALLBACK',
    summaryEn: `Completeness: ${plan.completeness}. Feasibility: ${plan.feasibility.overall}. Crop-cycle estimates and monthly cash flow are separated so planting outlays are not misread as losses.`,
    summaryKn: `ಯೋಜನೆ ಸ್ಥಿತಿ: ${plan.completeness}. ಕಾರ್ಯಸಾಧ್ಯತೆ: ${plan.feasibility.overall}. ನಾಟಿ ವೆಚ್ಚದ ತಿಂಗಳುಗಳನ್ನು ನಷ್ಟವೆಂದು ತಪ್ಪಾಗಿ ಪರಿಗಣಿಸದಂತೆ ಬೆಳೆ ಆವರ್ತ ಲಾಭವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ತೋರಿಸಲಾಗಿದೆ.`,
    priorityActionsEn: actionsEn,
    priorityActionsKn: actionsKn,
    disclaimer: CROP_CYCLE_DISCLAIMER
  };
}
