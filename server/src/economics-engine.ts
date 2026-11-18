import { SEED_CROP_BUDGETS, type TreatmentRecord } from './reference-data.js';

export type ApmcFrequencyClass = 'DAILY_APMC' | 'WEEKLY_PORTAL' | 'SEASONAL_MSP';

/**
 * Configurable market price freshness thresholds by source cadence.
 * Overridable cleanly via environment variables instead of arbitrary hardcoded constants.
 */
export const APMC_FRESHNESS_CONFIG: Record<ApmcFrequencyClass, { maxAgeHours: number; description: string }> = {
  DAILY_APMC: {
    maxAgeHours: Number(process.env.APMC_DAILY_MAX_AGE_HOURS || 72),
    description: 'Daily KSAMB / e-NAM APMC auction feed (allows 72h weekend/holiday buffer)'
  },
  WEEKLY_PORTAL: {
    maxAgeHours: Number(process.env.APMC_WEEKLY_MAX_AGE_HOURS || 168),
    description: 'Weekly regional commodity benchmark'
  },
  SEASONAL_MSP: {
    maxAgeHours: Number(process.env.APMC_MSP_MAX_AGE_HOURS || 4320),
    description: 'CACP seasonal Statutory Minimum Support Price notification'
  }
};

export interface MandiQuoteInput {
  modalPricePerQuintal?: number | null;
  marketName?: string;
  priceSource?: string;
  priceTimestamp?: string;
  priceUnit?: string;
  frequency?: ApmcFrequencyClass;
}

export interface MandiPriceValidation {
  priceStatus: 'FRESH' | 'STALE' | 'MISSING';
  modalPricePerQuintal: number | null;
  marketName: string;
  priceSource: string;
  priceTimestamp: string | null;
  priceUnit: string;
  frequency: ApmcFrequencyClass;
  ageHours: number | null;
  maxAllowedAgeHours: number;
  stalenessReason: string | null;
}

export interface EconomicMetricValue {
  status: 'AVAILABLE' | 'UNAVAILABLE';
  amountInr: number | null;
  reason?: string;
}

export interface DeterministicEconomicsResult {
  acres: number;
  crop: string;
  expectedYieldQuintals: number | null;
  yieldAtRiskPct: number | null;
  priceValidation: MandiPriceValidation;
  // Separated metrics enforcing Economic Integrity (Requirement D)
  treatmentExpenditure: EconomicMetricValue;
  estimatedCropValueAtRisk: EconomicMetricValue & { isIllustrativeEstimate: boolean };
  potentialValueProtected: EconomicMetricValue & { trialCitation: string | null };
  estimatedNetSavings: EconomicMetricValue;
  // Backward-compatible summary fields (never inventing fake savings when unavailable)
  modalPricePerQuintal: number | null;
  yieldAtRiskAmount: number | null;
  treatmentCostTotal: number | null;
  netProtectedAmount: number | null;
  assumptions: string[];
  nonGuaranteeNotice: string;
  calculationFormula: string;
}

export function resolveMandiSpotQuote(quote: MandiQuoteInput): MandiPriceValidation {
  const frequency: ApmcFrequencyClass = quote.frequency || 'DAILY_APMC';
  const maxAllowedAgeHours = APMC_FRESHNESS_CONFIG[frequency].maxAgeHours;
  const priceUnit = quote.priceUnit || 'INR/quintal';
  const marketName = quote.marketName || 'Unspecified Market';
  const priceSource = quote.priceSource || 'Unverified Source';

  if (
    quote.modalPricePerQuintal === undefined ||
    quote.modalPricePerQuintal === null ||
    !Number.isFinite(quote.modalPricePerQuintal) ||
    quote.modalPricePerQuintal <= 0
  ) {
    return {
      priceStatus: 'MISSING',
      modalPricePerQuintal: null,
      marketName,
      priceSource,
      priceTimestamp: quote.priceTimestamp || null,
      priceUnit,
      frequency,
      ageHours: null,
      maxAllowedAgeHours,
      stalenessReason: 'No valid APMC modal price available for this crop.'
    };
  }

  if (!quote.priceTimestamp) {
    return {
      priceStatus: 'STALE',
      modalPricePerQuintal: quote.modalPricePerQuintal,
      marketName,
      priceSource,
      priceTimestamp: null,
      priceUnit,
      frequency,
      ageHours: null,
      maxAllowedAgeHours,
      stalenessReason: 'Price timestamp missing; market quotation freshness cannot be verified.'
    };
  }

  const tsMs = Date.parse(quote.priceTimestamp);
  if (!Number.isFinite(tsMs)) {
    return {
      priceStatus: 'STALE',
      modalPricePerQuintal: quote.modalPricePerQuintal,
      marketName,
      priceSource,
      priceTimestamp: quote.priceTimestamp,
      priceUnit,
      frequency,
      ageHours: null,
      maxAllowedAgeHours,
      stalenessReason: `Unparseable price timestamp '${quote.priceTimestamp}'.`
    };
  }

  const ageHours = Math.max(0, Math.round((Date.now() - tsMs) / 3600000));
  if (ageHours > maxAllowedAgeHours) {
    return {
      priceStatus: 'STALE',
      modalPricePerQuintal: quote.modalPricePerQuintal,
      marketName,
      priceSource,
      priceTimestamp: quote.priceTimestamp,
      priceUnit,
      frequency,
      ageHours,
      maxAllowedAgeHours,
      stalenessReason: `Market price is ${ageHours}h old, exceeding ${maxAllowedAgeHours}h freshness limit for ${frequency}.`
    };
  }

  return {
    priceStatus: 'FRESH',
    modalPricePerQuintal: quote.modalPricePerQuintal,
    marketName,
    priceSource,
    priceTimestamp: quote.priceTimestamp,
    priceUnit,
    frequency,
    ageHours,
    maxAllowedAgeHours,
    stalenessReason: null
  };
}

function normalizeCropBudgetKey(crop: string): string | null {
  const norm = crop.toLowerCase();
  if (norm.includes('paddy') || norm.includes('rice')) return 'paddy';
  if (norm.includes('cane')) return 'sugarcane';
  if (norm.includes('tomato')) return 'tomato';
  if (norm.includes('maize') || norm.includes('corn')) return 'maize';
  if (norm.includes('chilli')) return 'chilli';
  if (norm.includes('groundnut') || norm.includes('peanut')) return 'groundnut';
  if (norm.includes('mango')) return 'mango';
  return null;
}

export function calculateDeterministicEconomics(params: {
  crop: string;
  acres: number;
  severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';
  verifiedTreatments: TreatmentRecord[];
  mandiQuote: MandiQuoteInput;
  isHealthyOrNonPlant?: boolean;
}): DeterministicEconomicsResult {
  const acres = Number.isFinite(params.acres) && params.acres > 0 ? params.acres : 0;
  const priceValidation = resolveMandiSpotQuote(params.mandiQuote);
  const budgetKey = normalizeCropBudgetKey(params.crop);
  const budget = budgetKey ? SEED_CROP_BUDGETS[budgetKey] : null;

  const assumptions: string[] = [];
  if (budget) {
    assumptions.push(
      `Crop budget assumption (${budget.crop}): expected baseline yield ${budget.expectedYieldQuintalsPerAcre} qtl/acre over ${acres} acre(s).`
    );
    assumptions.push(`Budget source: ${budget.assumptionSource}`);
  } else {
    assumptions.push(`No verified UAS Karnataka crop-budget baseline registered for '${params.crop}'.`);
  }

  if (priceValidation.priceStatus === 'FRESH') {
    assumptions.push(
      `Mandi spot price ₹${priceValidation.modalPricePerQuintal}/${priceValidation.priceUnit} from ${priceValidation.marketName} (${priceValidation.priceSource}, ${priceValidation.ageHours}h old).`
    );
  } else {
    assumptions.push(priceValidation.stalenessReason || 'Market spot price unavailable.');
  }

  // 1. Treatment Expenditure (only over verified priced treatments)
  let treatmentExpenditure: EconomicMetricValue;
  if (params.isHealthyOrNonPlant) {
    treatmentExpenditure = { status: 'AVAILABLE', amountInr: 0, reason: 'No treatment expenditure required.' };
  } else if (acres <= 0) {
    treatmentExpenditure = { status: 'UNAVAILABLE', amountInr: null, reason: 'Valid acreage required to compute input spend.' };
  } else if (params.verifiedTreatments.length === 0) {
    treatmentExpenditure = {
      status: 'UNAVAILABLE',
      amountInr: null,
      reason: 'No approved/verified treatments eligible for recommendation.'
    };
  } else {
    const priced = params.verifiedTreatments.filter(t => typeof t.pricePerAcre === 'number' && t.pricePerAcre >= 0);
    if (priced.length === 0) {
      treatmentExpenditure = { status: 'UNAVAILABLE', amountInr: null, reason: 'Input price per acre unavailable.' };
    } else {
      // Primary approved protocol cost (first approved treatment by priority)
      const primaryCost = Math.round(priced[0].pricePerAcre * acres);
      treatmentExpenditure = {
        status: 'AVAILABLE',
        amountInr: primaryCost
      };
      assumptions.push(
        `Treatment spend uses primary verified protocol (${priced[0].nameEn} @ ₹${priced[0].pricePerAcre}/acre × ${acres} ac).`
      );
    }
  }

  // 2. Illustrative Crop Value at Risk
  let expectedYieldQuintals: number | null = budget && acres > 0 ? Math.round(budget.expectedYieldQuintalsPerAcre * acres * 10) / 10 : null;
  let yieldAtRiskPct: number | null = null;
  let estimatedCropValueAtRisk: EconomicMetricValue & { isIllustrativeEstimate: boolean };

  if (params.isHealthyOrNonPlant) {
    yieldAtRiskPct = 0;
    estimatedCropValueAtRisk = {
      status: 'AVAILABLE',
      amountInr: 0,
      isIllustrativeEstimate: true,
      reason: 'Specimen healthy or non-disease; zero disease loss modeled.'
    };
  } else if (!budget || expectedYieldQuintals === null) {
    estimatedCropValueAtRisk = {
      status: 'UNAVAILABLE',
      amountInr: null,
      isIllustrativeEstimate: true,
      reason: `Missing validated yield/loss budget for crop '${params.crop}'.`
    };
  } else if (priceValidation.priceStatus !== 'FRESH' || priceValidation.modalPricePerQuintal === null) {
    estimatedCropValueAtRisk = {
      status: 'UNAVAILABLE',
      amountInr: null,
      isIllustrativeEstimate: true,
      reason: priceValidation.stalenessReason || 'Market price missing or stale.'
    };
  } else if (params.severity === 'UNKNOWN') {
    estimatedCropValueAtRisk = {
      status: 'UNAVAILABLE',
      amountInr: null,
      isIllustrativeEstimate: true,
      reason: 'Disease severity is UNKNOWN; crop loss impact cannot be responsibly modeled.'
    };
  } else {
    const lossFactor =
      params.severity === 'HIGH' || params.severity === 'CRITICAL'
        ? budget.typicalLossPctHighSeverity
        : params.severity === 'LOW'
          ? Math.round(budget.typicalLossPctModerateSeverity * 0.45 * 100) / 100
          : budget.typicalLossPctModerateSeverity;

    yieldAtRiskPct = Math.round(lossFactor * 100);
    const amountAtRisk = Math.round(expectedYieldQuintals * priceValidation.modalPricePerQuintal * lossFactor);
    estimatedCropValueAtRisk = {
      status: 'AVAILABLE',
      amountInr: amountAtRisk,
      isIllustrativeEstimate: true
    };
    assumptions.push(
      `Illustrative untreated yield loss band (${yieldAtRiskPct}%) assumes uncontrolled disease progression from regional baseline literature.`
    );
  }

  // 3. Potential Value Protected — STRICTLY UNAVAILABLE unless locally validated trial protection range exists
  const primaryVerified = params.verifiedTreatments[0];
  let potentialValueProtected: EconomicMetricValue & { trialCitation: string | null };
  if (params.isHealthyOrNonPlant) {
    potentialValueProtected = {
      status: 'AVAILABLE',
      amountInr: 0,
      trialCitation: null,
      reason: 'No intervention protection value applicable.'
    };
  } else if (
    estimatedCropValueAtRisk.status !== 'AVAILABLE' ||
    estimatedCropValueAtRisk.amountInr === null
  ) {
    potentialValueProtected = {
      status: 'UNAVAILABLE',
      amountInr: null,
      trialCitation: null,
      reason: 'Crop value at risk unavailable; potential value protected cannot be computed.'
    };
  } else if (
    !primaryVerified ||
    !primaryVerified.locallyValidatedProtectionRange ||
    !primaryVerified.locallyValidatedProtectionRange.citation
  ) {
    potentialValueProtected = {
      status: 'UNAVAILABLE',
      amountInr: null,
      trialCitation: null,
      reason:
        'UNAVAILABLE: No locally validated harvest-recovery field trial factor is cited for this crop-disease-treatment pair.'
    };
  } else {
    const conservativeRecovery = primaryVerified.locallyValidatedProtectionRange.minPct;
    const protectedAmt = Math.round(estimatedCropValueAtRisk.amountInr * conservativeRecovery);
    potentialValueProtected = {
      status: 'AVAILABLE',
      amountInr: protectedAmt,
      trialCitation: primaryVerified.locallyValidatedProtectionRange.citation
    };
    assumptions.push(
      `Conservative yield-recovery lower bound (${Math.round(conservativeRecovery * 100)}%) cited from ${primaryVerified.locallyValidatedProtectionRange.citation}.`
    );
  }

  // 4. Estimated Net Savings
  let estimatedNetSavings: EconomicMetricValue;
  if (
    potentialValueProtected.status === 'AVAILABLE' &&
    potentialValueProtected.amountInr !== null &&
    treatmentExpenditure.status === 'AVAILABLE' &&
    treatmentExpenditure.amountInr !== null
  ) {
    estimatedNetSavings = {
      status: 'AVAILABLE',
      amountInr: potentialValueProtected.amountInr - treatmentExpenditure.amountInr
    };
  } else {
    estimatedNetSavings = {
      status: 'UNAVAILABLE',
      amountInr: null,
      reason:
        potentialValueProtected.status === 'UNAVAILABLE'
          ? 'Net savings unavailable without locally validated yield-protection trial data.'
          : 'Treatment cost unavailable.'
    };
  }

  const nonGuaranteeNotice =
    'Economic figures are illustrative estimates only. Neither crop protection nor net financial returns are guaranteed under field variability, weather, resistance, or timing conditions.';

  const calculationFormula =
    estimatedCropValueAtRisk.status === 'AVAILABLE' && treatmentExpenditure.status === 'AVAILABLE'
      ? `Rx spend = ₹${treatmentExpenditure.amountInr}; Illustrative risk = ${acres} ac × ${budget?.expectedYieldQuintalsPerAcre} qtl × ₹${priceValidation.modalPricePerQuintal} × ${yieldAtRiskPct}% = ₹${estimatedCropValueAtRisk.amountInr}; Protected = ${potentialValueProtected.status === 'AVAILABLE' ? `₹${potentialValueProtected.amountInr}` : 'UNAVAILABLE'}`
      : `Rx spend = ${treatmentExpenditure.amountInr !== null ? `₹${treatmentExpenditure.amountInr}` : 'UNAVAILABLE'}; Crop risk/savings = UNAVAILABLE`;

  return {
    acres,
    crop: params.crop,
    expectedYieldQuintals,
    yieldAtRiskPct,
    priceValidation,
    treatmentExpenditure,
    estimatedCropValueAtRisk,
    potentialValueProtected,
    estimatedNetSavings,
    modalPricePerQuintal: priceValidation.modalPricePerQuintal,
    yieldAtRiskAmount: estimatedCropValueAtRisk.amountInr,
    treatmentCostTotal: treatmentExpenditure.amountInr,
    netProtectedAmount: estimatedNetSavings.amountInr,
    assumptions,
    nonGuaranteeNotice,
    calculationFormula
  };
}
