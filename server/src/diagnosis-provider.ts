import crypto from 'crypto';
import axios from 'axios';
import { GoogleGenAI } from '@google/genai';
import {
  validateAndInspectImages,
  type RawImagePayload,
  type Stage1ValidationReport
} from './image-validator.js';
import {
  treatmentRegistry,
  type TreatmentRegistryService,
  type RejectedTreatmentInfo
} from './treatment-registry.js';
import {
  calculateDeterministicEconomics,
  type DeterministicEconomicsResult,
  type MandiQuoteInput
} from './economics-engine.js';
import { SEED_VARIETIES, type TreatmentRecord } from './reference-data.js';
import {
  PROMPT_VERSION,
  GeminiVisionOutputSchema,
  GeminiFollowUpOutputSchema,
  SeedTagGeminiOutputSchema,
  type DiagnosticStatus,
  type HealthClassification,
  type DiseaseSeverity,
  type GeminiVisionOutput
} from './schemas.js';

export type ImageInput = RawImagePayload;

export interface DiagnosisContext {
  crop?: string;
  variety?: string;
  varietySource?: 'ai' | 'ocr' | 'registry' | 'skipped';
  seedTagData?: {
    varietyName?: string;
    lotNo?: string;
    certification?: string;
    confidence?: number;
    source?: 'ocr_packet' | 'manual_entry';
  } | null;
  district?: string;
  growthStage?: string;
  farmerReportedSymptoms?: string;
  acres?: number;
  userId?: string;
  livePaddyPrice?: number;
  mandiQuote?: MandiQuoteInput;
}

export interface DiagnosisResult {
  diagnosisId: string;
  diagnosticStatus: DiagnosticStatus;
  promptVersion: string;
  referenceVersion: string;
  isPlant: boolean;
  nonPlantReason?: string;
  crop: string;
  varietyGuess: {
    name: string;
    confidence: number;
    sourceNote: string;
  };
  imageQuality: {
    score: number;
    technicalGrade: 'HIGH' | 'MEDIUM' | 'LOW' | 'INVALID';
    missingAngles: string[];
    issues: string[];
  };
  healthClassification: HealthClassification;
  wholePlantAssessable: boolean;
  // Confidence integrity fields (Requirement A)
  modelConfidence: number;
  calibratedProbability: null;
  calibrationStatus: 'UNCALIBRATED';
  confidenceLabelEn: string;
  confidenceLabelKn: string;
  confidenceBreakdown: {
    angleCompleteness: string;
    visualClarity: string;
    differentialAmbiguity: string;
  };
  diagnosis: {
    nameEn: string;
    nameKn: string;
    pathogen: string;
    type: string;
    confidence: number;
    severity: 'low' | 'moderate' | 'high' | 'critical' | 'unknown';
    severityLevel: DiseaseSeverity;
    symptoms: string[];
    reasoning: string;
  } | null;
  visualEvidence: Array<{
    symptom: string;
    plantPart: string;
    description: string;
    region: string;
    extent: string;
    strength: string;
    angle: string;
    observationType: string;
  }>;
  differentials: Array<{
    name: string;
    scientificName?: string;
    confidence: number;
    modelConfidence: number;
    supportingSymptoms?: string[];
    contradictingEvidence?: string[];
    missingEvidence?: string[];
    reasoning?: string;
  }>;
  differentialSummary: string;
  treatmentIds: string[];
  treatments: TreatmentRecord[];
  rejectedTreatments: RejectedTreatmentInfo[];
  economics: DeterministicEconomicsResult;
  limitations: string[];
  needsExpert: boolean;
  imageHashes: Array<{ angle: string; sha256: string; decodedBytes: number; width: number; height: number }>;
  createdAt: string;
  trace: {
    model: string;
    provider: string;
    promptVersion: string;
    referenceVersion: string;
    latencyMs: number;
    cacheHit: boolean;
    coalesced: boolean;
    imageCount: number;
    totalSizeBytes: number;
    tokenCounts?: {
      promptTokens: number;
      candidatesTokens: number;
      totalTokens: number;
    };
    stages: Array<{
      name: string;
      latencyMs: number;
      status: 'OK' | 'FLAG';
    }>;
  };
}

export interface FollowUpResult {
  followUpId: string;
  priorDiagnosisId: string;
  diagnosticStatus: DiagnosticStatus;
  comparisonStatus: 'IMPROVED' | 'UNCHANGED' | 'WORSENED' | 'INCONCLUSIVE';
  independentAssessment: DiagnosisResult;
  visualChangeSummaryEn: string;
  visualChangeSummaryKn: string;
  matchingPartsCompared: string[];
  comparisonCaveats: string[];
  nonCausalDisclaimer: string;
  needsExpert: boolean;
  createdAt: string;
}

export interface SeedTagResult {
  readable: boolean;
  status: 'OCR_COMPLETED' | 'OCR_UNAVAILABLE' | 'UNREADABLE_TAG';
  varietyName: string;
  lotNo: string;
  certification: string;
  confidence: number;
  evidenceLabel: string;
  rawText?: string;
}

export class ImageValidationError extends Error {
  public readonly report: Stage1ValidationReport;
  constructor(message: string, report: Stage1ValidationReport) {
    super(message);
    this.name = 'ImageValidationError';
    this.report = report;
  }
}

export interface GeminiContentCaller {
  generateContent(params: {
    model: string;
    contents: any[];
    config?: Record<string, any>;
  }): Promise<{
    text?: string;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  }>;
}

export const MODEL_CAPABILITIES: Record<
  string,
  { supportsImageInput: boolean; supportsStructuredJson: boolean; verifiedNote: string }
> = {
  'gemini-2.5-flash': {
    supportsImageInput: true,
    supportsStructuredJson: true,
    verifiedNote: 'Fast production multimodal vision & OCR model'
  },
  'gemini-3.6-flash': {
    supportsImageInput: true,
    supportsStructuredJson: true,
    verifiedNote: 'Configured primary multimodal vision & OCR model'
  },
  'gemini-3.8-live': {
    supportsImageInput: true,
    supportsStructuredJson: true,
    verifiedNote: 'Configured conversational assistant model'
  },
  'gemini-3.5-flash-lite': {
    // Do NOT silently assume unverified fallback supports image inspection unless explicitly enabled & verified
    supportsImageInput: process.env.FALLBACK_MODEL_SUPPORTS_IMAGES === 'true',
    supportsStructuredJson: true,
    verifiedNote: 'Planning/text fallback; image input gated behind explicit runtime verification'
  }
};

export interface DiagnosisProvider {
  diagnose(images: ImageInput[], ctx: DiagnosisContext): Promise<DiagnosisResult>;
  diagnoseFollowUp(
    priorDiagnosis: DiagnosisResult,
    images: ImageInput[],
    ctx: DiagnosisContext & { daysSinceLastScan?: number; treatmentAppliedNote?: string }
  ): Promise<FollowUpResult>;
  ocrSeedTag(image: ImageInput): Promise<SeedTagResult>;
}

interface CacheEntry {
  result: DiagnosisResult;
  expiresAtMs: number;
}

const CACHE_TTL_MS = Number(process.env.DIAGNOSIS_CACHE_TTL_MS || 15 * 60 * 1000);
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_VISION_TIMEOUT_MS || 35000);

export class GeminiProvider implements DiagnosisProvider {
  private caller: GeminiContentCaller | null = null;
  private registry: TreatmentRegistryService;
  private primaryVisionModel: string;
  private fallbackVisionModel: string;
  private cache = new Map<string, CacheEntry>();
  private inFlight = new Map<string, Promise<DiagnosisResult>>();

  constructor(options?: {
    caller?: GeminiContentCaller | null;
    registry?: TreatmentRegistryService;
    primaryVisionModel?: string;
    fallbackVisionModel?: string;
  }) {
    this.registry = options?.registry || treatmentRegistry;
    this.registry.onCacheInvalidate(() => this.clearCache());

    const sanitize = (v: string | undefined, fb: string) =>
      (v || '').replace(/[<>]/g, '').trim() || fb;

    this.primaryVisionModel =
      options?.primaryVisionModel || sanitize(process.env.GEMINI_MODEL_VISION, 'gemini-2.5-flash');
    this.fallbackVisionModel =
      options?.fallbackVisionModel || sanitize(process.env.GEMINI_MODEL_FALLBACK, 'gemini-3.6-flash');

    if (options && 'caller' in options) {
      this.caller = options.caller || null;
    } else {
      const apiKey = process.env.GEMINI_API_KEY || '';
      if (apiKey) {
        const sdk = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
        this.caller = {
          generateContent: p => sdk.models.generateContent(p as any)
        };
      }
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async computeContextHash(
    report: Stage1ValidationReport,
    ctx: DiagnosisContext,
    referenceVersion: string
  ): Promise<string> {
    const hash = crypto.createHash('sha256');
    const sorted = [...report.validatedImages].sort((a, b) => a.angle.localeCompare(b.angle));
    for (const img of sorted) {
      hash.update(`${img.angle}:${img.sha256};`);
    }
    hash.update(`uid=${ctx.userId || 'anon'};`);
    hash.update(`crop=${(ctx.crop || 'unspecified').toLowerCase()};`);
    hash.update(`variety=${(ctx.variety || 'unspecified').toLowerCase()};`);
    hash.update(`district=${(ctx.district || 'haveri').toLowerCase()};`);
    hash.update(`symptoms=${(ctx.farmerReportedSymptoms || '').toLowerCase()};`);
    hash.update(`stage=${(ctx.growthStage || '').toLowerCase()};`);
    hash.update(`model=${this.primaryVisionModel};`);
    hash.update(`prompt=${PROMPT_VERSION};`);
    hash.update(`ref=${referenceVersion};`);
    return hash.digest('hex');
  }

  private async callModelWithTimeout(
    model: string,
    contents: any[],
    config: Record<string, any>
  ): Promise<{
    text?: string;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  }> {
    if (!this.caller) {
      throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
    }
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`GEMINI_TIMEOUT_${GEMINI_TIMEOUT_MS}ms`)), GEMINI_TIMEOUT_MS)
    );
    return Promise.race([
      this.caller.generateContent({ model, contents, config }),
      timeoutPromise
    ]);
  }

  private async invokeVisionStage2(
    report: Stage1ValidationReport,
    ctx: DiagnosisContext,
    approvedTreatments: TreatmentRecord[]
  ): Promise<{
    parsed: GeminiVisionOutput;
    modelUsed: string;
    tokenCounts: { promptTokens: number; candidatesTokens: number; totalTokens: number };
  }> {
    const cropLabel = ctx.crop || 'unspecified';
    const matchingVarieties = SEED_VARIETIES.filter(
      v => v.crop.toLowerCase() === cropLabel.toLowerCase()
    )
      .slice(0, 8)
      .map(v => `${v.name} (blast: ${v.blastResistance})`)
      .join('; ');

    const approvedListPrompt =
      approvedTreatments.length > 0
        ? approvedTreatments
            .map(
              t =>
                `- "${t.id}": ${t.nameEn} [crops: ${t.compatibleCrops.join(',')}; diseases: ${t.compatibleDiseases.join(',')}]`
            )
            .join('\n')
        : '(No pre-approved production treatments registered for this crop — leave treatmentIds as [] and set needsExpert=true for clinical advice.)';

    const seedTagNote = ctx.seedTagData?.varietyName
      ? `Seed packet OCR/entry note (treat strictly as packet context, NOT genetic visual proof): ${ctx.seedTagData.varietyName}, lot=${ctx.seedTagData.lotNo || 'n/a'}`
      : 'No seed packet evidence provided.';

    const prompt = `Prompt Version: ${PROMPT_VERSION}
You are an agricultural plant pathologist specializing in Karnataka crops (UAS Dharwad / IIHR / ICAR).
Inspect the uploaded crop photograph(s) carefully across all angles provided: ${report.validatedImages
      .map(i => `${i.angle} (${i.width}x${i.height}, ${i.detectedMimeType})`)
      .join(', ')}.

Field context:
- Reported crop: ${cropLabel}
- Reported variety: ${ctx.variety || 'Unknown'} (source: ${ctx.varietySource || 'unspecified'})
- ${seedTagNote}
- Regional cultivar traits: ${matchingVarieties || 'None loaded'}
- District: ${ctx.district || 'Haveri'}
- Growth stage: ${ctx.growthStage || 'Unspecified'}
- Farmer notes: ${ctx.farmerReportedSymptoms || 'None'}
- Technical missing angles: ${report.missingAngles.join(', ') || 'none'}

STRICT SCIENTIFIC RULES:
1. Semantic Plant Check FIRST: If the uploaded photos are valid photographs that do NOT depict recognizable plant foliage/stems/fruit (e.g. selfie, receipt, soil-only, machinery), set isPlant=false and nonPlantReason concisely.
2. Evidence Grounding: Only report symptoms actually visible in the uploaded photos. Link each symptom to an uploaded angle and mark observationType DIRECT_VISUAL vs CONTEXTUAL_INFERENCE.
3. Whole-Plant Assessability: Set wholePlantAssessable=false if 'canopy' angle is missing or heavily occluded.
4. Classify healthClassification into one of: HEALTHY, DISEASED, PEST_INFESTATION, NUTRIENT_DEFICIENCY, ENVIRONMENTAL_STRESS, PHYSICAL_DAMAGE, MULTIPLE_CONDITIONS, UNKNOWN, INSUFFICIENT_EVIDENCE.
5. Keep severity (LOW|MODERATE|HIGH|CRITICAL|UNKNOWN) strictly about disease burden, separate from image quality.
6. Provide up to 3 candidate conditions sorted by likelihood, plus differentialSummary explaining why the primary condition leads over mimics.
7. Confidence Honesty: primaryDiagnosis.modelConfidence (0.0..1.0) is an AI model estimate, NOT statistical certainty. If <0.70, conflicting evidence, or missing crucial angles, set needsExpert=true.
8. Treatment Whitelist: ONLY choose treatmentIds from the approved list below. NEVER invent chemical names, brand names, or unregistered IDs:
${approvedListPrompt}
9. Respond ONLY with strict JSON matching keys:
{
  "isPlant": boolean,
  "nonPlantReason"?: string,
  "crop": string,
  "varietyAssessment": { "visualCluesEn": string, "matchesReportedVariety": "CONSISTENT"|"UNCERTAIN"|"INCONSISTENT"|"UNSPECIFIED", "confidence": number },
  "healthClassification": string,
  "angleInspections": [{ "angle": string, "plantVisibility": "CLEAR"|"PARTIAL"|"NONE", "leafVisibility": "CLEAR"|"PARTIAL"|"NONE", "symptomVisibility": "CLEAR"|"PARTIAL"|"NONE", "obstruction": string }],
  "wholePlantAssessable": boolean,
  "severity": "LOW"|"MODERATE"|"HIGH"|"CRITICAL"|"UNKNOWN",
  "primaryDiagnosis": { "nameEn": string, "nameKn": string, "pathogen": string, "type": "fungal"|"bacterial"|"viral"|"pest"|"deficiency"|"environmental"|"physical"|"healthy"|"unknown", "modelConfidence": number, "symptoms": string[], "reasoning": string },
  "visualEvidence": [{ "symptom": string, "plantPart": string, "description": string, "region": string, "extent": string, "strength": "HIGH"|"MEDIUM"|"LOW", "angle": string, "observationType": "DIRECT_VISUAL"|"CONTEXTUAL_INFERENCE" }],
  "candidates": [{ "commonName": string, "nameKn": string, "scientificName": string, "category": string, "modelConfidence": number, "supportingSymptoms": string[], "contradictingEvidence": string[], "missingEvidence": string[], "supportingAngles": string[], "reasoning": string }],
  "differentialSummary": string,
  "treatmentIds": string[],
  "limitations": string[],
  "needsExpert": boolean
}`;

    const parts: any[] = [{ text: prompt }];
    for (const img of report.validatedImages) {
      parts.push({
        inlineData: {
          mimeType: img.detectedMimeType,
          data: img.cleanBase64
        }
      });
    }

    const primaryCaps = MODEL_CAPABILITIES[this.primaryVisionModel] || { supportsImageInput: true };
    if (!primaryCaps.supportsImageInput) {
      throw new Error(`PRIMARY_MODEL_NOT_IMAGE_CAPABLE:${this.primaryVisionModel}`);
    }

    let response;
    let modelUsed = this.primaryVisionModel;

    try {
      response = await this.callModelWithTimeout(this.primaryVisionModel, parts, {
        responseMimeType: 'application/json'
      });
    } catch (primaryErr: any) {
      const fbCaps = MODEL_CAPABILITIES[this.fallbackVisionModel];
      if (!fbCaps?.supportsImageInput || this.fallbackVisionModel === this.primaryVisionModel) {
        throw primaryErr;
      }
      modelUsed = this.fallbackVisionModel;
      response = await this.callModelWithTimeout(this.fallbackVisionModel, parts, {
        responseMimeType: 'application/json'
      });
    }

    const rawJson = JSON.parse(response.text || '{}');
    const parsed = GeminiVisionOutputSchema.parse(rawJson);

    return {
      parsed,
      modelUsed,
      tokenCounts: {
        promptTokens: response.usageMetadata?.promptTokenCount || 0,
        candidatesTokens: response.usageMetadata?.candidatesTokenCount || 0,
        totalTokens: response.usageMetadata?.totalTokenCount || 0
      }
    };
  }

  private buildUnavailableOrRuleResult(params: {
    diagnosisId: string;
    report: Stage1ValidationReport;
    ctx: DiagnosisContext;
    referenceVersion: string;
    startMs: number;
    stages: Array<{ name: string; latencyMs: number; status: 'OK' | 'FLAG' }>;
    reason: string;
    reasonCode: 'TECHNICAL_LOW_QUALITY' | 'AI_UNAVAILABLE';
  }): DiagnosisResult {
    const { ctx } = params;
    const acres = ctx.acres || 3.0;
    const crop = ctx.crop || 'paddy';
    const mandiQuote: MandiQuoteInput = ctx.mandiQuote || {
      modalPricePerQuintal: ctx.livePaddyPrice || null,
      marketName: `${ctx.district || 'Haveri'} APMC`,
      priceSource: ctx.livePaddyPrice ? 'Krishi Marata Vahini (KSAMB)' : 'Unavailable',
      priceTimestamp: ctx.livePaddyPrice ? new Date().toISOString() : undefined
    };

    const economics = calculateDeterministicEconomics({
      crop,
      acres,
      severity: 'UNKNOWN',
      verifiedTreatments: [],
      mandiQuote
    });

    const isLowQuality = params.reasonCode === 'TECHNICAL_LOW_QUALITY';
    const farmerSym = (ctx.farmerReportedSymptoms || '').toLowerCase();
    const hasRuleMatch =
      !isLowQuality &&
      crop.toLowerCase().includes('paddy') &&
      (farmerSym.includes('diamond') || farmerSym.includes('spindle') || farmerSym.includes('blast'));

    const diagnosticStatus: DiagnosticStatus = isLowQuality
      ? 'INSUFFICIENT_EVIDENCE'
      : hasRuleMatch
        ? 'RULE_BASED_GUIDANCE'
        : 'AI_DIAGNOSIS_UNAVAILABLE';

    const limitations = [
      ...params.report.technicalIssues,
      params.reason
    ];
    if (hasRuleMatch) {
      limitations.push(
        'RULE_BASED_GUIDANCE ONLY: AI image inspection was unavailable; provisional non-visual guidance reflects farmer-reported symptoms only and requires UAS expert confirmation.'
      );
    }

    return {
      diagnosisId: params.diagnosisId,
      diagnosticStatus,
      promptVersion: PROMPT_VERSION,
      referenceVersion: params.referenceVersion,
      isPlant: true,
      crop,
      varietyGuess: {
        name: ctx.variety || 'Unspecified',
        confidence: 0,
        sourceNote: 'Visual variety verification unavailable.'
      },
      imageQuality: {
        score: params.report.qualityScore,
        technicalGrade: params.report.overallTechnicalGrade,
        missingAngles: params.report.missingAngles,
        issues: params.report.technicalIssues
      },
      healthClassification: 'INSUFFICIENT_EVIDENCE',
      wholePlantAssessable: false,
      modelConfidence: 0,
      calibratedProbability: null,
      calibrationStatus: 'UNCALIBRATED',
      confidenceLabelEn: 'AI-Estimated Confidence (Unavailable)',
      confidenceLabelKn: 'AI ಅಂದಾಜು ವಿಶ್ವಾಸ (ಲಭ್ಯವಿಲ್ಲ)',
      confidenceBreakdown: {
        angleCompleteness: params.report.missingAngles.length === 0 ? 'All 3 angles supplied' : `Missing: ${params.report.missingAngles.join(', ')}`,
        visualClarity: `Technical Grade: ${params.report.overallTechnicalGrade}`,
        differentialAmbiguity: isLowQuality
          ? 'Blocked prior to AI inference due to low technical image clarity.'
          : 'AI vision inference unavailable; no visual diagnosis performed.'
      },
      diagnosis: isLowQuality
        ? {
            nameEn: 'Insufficient Image Clarity — Retake Recommended',
            nameKn: 'ಚಿತ್ರದ ಸ್ಪಷ್ಟತೆ ಕಡಿಮೆಯಿದೆ — ಮರುಚಿತ್ರ ತೆಗೆಯಿರಿ',
            pathogen: 'Unassessed',
            type: 'unknown',
            confidence: 0,
            severity: 'unknown',
            severityLevel: 'UNKNOWN',
            symptoms: [],
            reasoning: params.reason
          }
        : hasRuleMatch
          ? {
              nameEn: 'Non-Visual Checklist Guidance (Suspected Foliar Blast Pattern)',
              nameKn: 'ದೃಶ್ಯ-ರಹಿತ ಮಾರ್ಗದರ್ಶನ (ತಜ್ಞರ ದೃಢೀಕರಣ ಅಗತ್ಯ)',
              pathogen: 'Requires visual / UAS confirmation',
              type: 'unknown',
              confidence: 0,
              severity: 'unknown',
              severityLevel: 'UNKNOWN',
              symptoms: [ctx.farmerReportedSymptoms || 'Farmer-reported spindle spots'],
              reasoning:
                'AI vision service was unavailable. Guidance is based strictly on farmer-described symptoms and is NOT a visual diagnosis.'
            }
          : {
              nameEn: 'AI Vision Diagnosis Unavailable',
              nameKn: 'AI ರೋಗ ನಿರ್ಣಯ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ',
              pathogen: 'Unassessed',
              type: 'unknown',
              confidence: 0,
              severity: 'unknown',
              severityLevel: 'UNKNOWN',
              symptoms: [],
              reasoning:
                'Live visual inspection could not be completed. Retry scan or submit clear photographs to a UAS Agronomist.'
            },
      visualEvidence: [],
      differentials: [],
      differentialSummary: params.reason,
      treatmentIds: [],
      treatments: [],
      rejectedTreatments: [],
      economics,
      limitations,
      needsExpert: true,
      imageHashes: params.report.validatedImages.map(i => ({
        angle: i.angle,
        sha256: i.sha256,
        decodedBytes: i.decodedBytes,
        width: i.width,
        height: i.height
      })),
      createdAt: new Date().toISOString(),
      trace: {
        model: 'NONE',
        provider: 'GeminiProvider',
        promptVersion: PROMPT_VERSION,
        referenceVersion: params.referenceVersion,
        latencyMs: Date.now() - params.startMs,
        cacheHit: false,
        coalesced: false,
        imageCount: params.report.validatedImages.length,
        totalSizeBytes: params.report.totalDecodedBytes,
        stages: params.stages
      }
    };
  }

  private formatGeminiDiagnosis(params: {
    diagnosisId: string;
    report: Stage1ValidationReport;
    ctx: DiagnosisContext;
    parsed: GeminiVisionOutput;
    modelUsed: string;
    tokenCounts: { promptTokens: number; candidatesTokens: number; totalTokens: number };
    verifiedTreatments: TreatmentRecord[];
    rejectedTreatments: RejectedTreatmentInfo[];
    referenceVersion: string;
    startMs: number;
    stages: Array<{ name: string; latencyMs: number; status: 'OK' | 'FLAG' }>;
  }): DiagnosisResult {
    const { parsed, report, ctx } = params;
    const diagnosisId = params.diagnosisId;
    const crop = parsed.crop && parsed.crop !== 'unknown' ? parsed.crop : ctx.crop || 'paddy';

    // Handle Stage 2 NOT_A_PLANT explicitly
    if (!parsed.isPlant) {
      const economics = calculateDeterministicEconomics({
        crop,
        acres: ctx.acres || 3.0,
        severity: 'UNKNOWN',
        verifiedTreatments: [],
        mandiQuote: ctx.mandiQuote || { modalPricePerQuintal: ctx.livePaddyPrice || null },
        isHealthyOrNonPlant: true
      });
      return {
        diagnosisId,
        diagnosticStatus: 'NOT_A_PLANT',
        promptVersion: PROMPT_VERSION,
        referenceVersion: params.referenceVersion,
        isPlant: false,
        nonPlantReason: parsed.nonPlantReason || 'No recognizable plant leaves, stems, or crop tissue detected.',
        crop,
        varietyGuess: { name: ctx.variety || 'Not applicable', confidence: 0, sourceNote: 'Non-plant image detected.' },
        imageQuality: {
          score: report.qualityScore,
          technicalGrade: report.overallTechnicalGrade,
          missingAngles: report.missingAngles,
          issues: report.technicalIssues
        },
        healthClassification: 'UNKNOWN',
        wholePlantAssessable: false,
        modelConfidence: 0,
        calibratedProbability: null,
        calibrationStatus: 'UNCALIBRATED',
        confidenceLabelEn: 'AI-Estimated Confidence (Not A Plant)',
        confidenceLabelKn: 'AI ಅಂದಾಜು ವಿಶ್ವಾಸ (ಸಸ್ಯವಲ್ಲದ ಚಿತ್ರ)',
        confidenceBreakdown: {
          angleCompleteness: 'Non-plant subject uploaded',
          visualClarity: `Technical Grade: ${report.overallTechnicalGrade}`,
          differentialAmbiguity: 'No plant pathology performed on non-plant photographs.'
        },
        diagnosis: null,
        visualEvidence: [],
        differentials: [],
        differentialSummary:
          parsed.nonPlantReason || 'Uploaded photographs do not show recognizable crop foliage. Retake close-up leaf photos in daylight.',
        treatmentIds: [],
        treatments: [],
        rejectedTreatments: [],
        economics,
        limitations: [
          ...report.technicalIssues,
          'Photographs do not contain identifiable crop foliage; retake Upper Leaf, Canopy, and Underside angles.'
        ],
        needsExpert: false,
        imageHashes: report.validatedImages.map(i => ({
          angle: i.angle,
          sha256: i.sha256,
          decodedBytes: i.decodedBytes,
          width: i.width,
          height: i.height
        })),
        createdAt: new Date().toISOString(),
        trace: {
          model: params.modelUsed,
          provider: 'GeminiProvider',
          promptVersion: PROMPT_VERSION,
          referenceVersion: params.referenceVersion,
          latencyMs: Date.now() - params.startMs,
          cacheHit: false,
          coalesced: false,
          imageCount: report.validatedImages.length,
          totalSizeBytes: report.totalDecodedBytes,
          tokenCounts: params.tokenCounts,
          stages: params.stages
        }
      };
    }

    const modelConfidence = parsed.primaryDiagnosis.modelConfidence;
    const isHealthy = parsed.healthClassification === 'HEALTHY';
    const needsExpertReasons: string[] = [...parsed.limitations, ...report.technicalIssues];
    let needsExpert = Boolean(parsed.needsExpert);

    if (modelConfidence < 0.7) {
      needsExpert = true;
      needsExpertReasons.push(
        `AI-estimated confidence (${Math.round(modelConfidence * 100)}%) is below the 70% automated guidance threshold.`
      );
    }

    if (
      !isHealthy &&
      params.verifiedTreatments.length === 0 &&
      (parsed.healthClassification === 'DISEASED' || parsed.healthClassification === 'PEST_INFESTATION')
    ) {
      needsExpert = true;
      needsExpertReasons.push(
        'No safety-complete, expert-approved treatment protocol is currently registered for this crop-condition pair. UAS Agronomist review required.'
      );
    }

    if (params.rejectedTreatments.length > 0) {
      needsExpertReasons.push(
        `Blocked unapproved/incompatible treatment IDs: ${params.rejectedTreatments.map(r => `${r.id} (${r.reason})`).join(', ')}.`
      );
    }

    if (!parsed.wholePlantAssessable) {
      needsExpertReasons.push('Whole-plant severity cannot be fully assessed without a clear wide canopy shot.');
    }

    let diagnosticStatus: DiagnosticStatus = 'AI_DIAGNOSIS_COMPLETED';
    if (
      parsed.healthClassification === 'INSUFFICIENT_EVIDENCE' ||
      (modelConfidence < 0.45 && parsed.visualEvidence.length === 0)
    ) {
      diagnosticStatus = 'INSUFFICIENT_EVIDENCE';
      needsExpert = true;
    } else if (needsExpert) {
      diagnosticStatus = 'EXPERT_REVIEW_REQUIRED';
    }

    const mandiQuote: MandiQuoteInput = ctx.mandiQuote || {
      modalPricePerQuintal: ctx.livePaddyPrice || null,
      marketName: `${ctx.district || 'Haveri'} APMC`,
      priceSource: ctx.livePaddyPrice ? 'Krishi Marata Vahini (KSAMB)' : 'Unavailable',
      priceTimestamp: ctx.livePaddyPrice ? new Date().toISOString() : undefined
    };

    const economics = calculateDeterministicEconomics({
      crop,
      acres: ctx.acres || 3.0,
      severity: isHealthy ? 'LOW' : parsed.severity,
      verifiedTreatments: isHealthy ? [] : params.verifiedTreatments,
      mandiQuote,
      isHealthyOrNonPlant: isHealthy
    });

    const sevLower = parsed.severity.toLowerCase() as 'low' | 'moderate' | 'high' | 'critical' | 'unknown';

    return {
      diagnosisId,
      diagnosticStatus,
      promptVersion: PROMPT_VERSION,
      referenceVersion: params.referenceVersion,
      isPlant: true,
      crop,
      varietyGuess: {
        name: ctx.variety || 'Unspecified (Visual Only)',
        confidence: parsed.varietyAssessment.confidence,
        sourceNote: parsed.varietyAssessment.visualCluesEn
      },
      imageQuality: {
        score: report.qualityScore,
        technicalGrade: report.overallTechnicalGrade,
        missingAngles: report.missingAngles,
        issues: report.technicalIssues
      },
      healthClassification: parsed.healthClassification,
      wholePlantAssessable: parsed.wholePlantAssessable,
      modelConfidence,
      calibratedProbability: null,
      calibrationStatus: 'UNCALIBRATED',
      confidenceLabelEn: 'AI-Estimated Confidence',
      confidenceLabelKn: 'AI ಅಂದಾಜು ವಿಶ್ವಾಸ',
      confidenceBreakdown: {
        angleCompleteness:
          report.missingAngles.length === 0
            ? '3/3 angles evaluated (upper, canopy, underside)'
            : `Partial capture (missing ${report.missingAngles.join(', ')})`,
        visualClarity: `Technical Grade: ${report.overallTechnicalGrade}`,
        differentialAmbiguity:
          parsed.candidates.length > 1
            ? `${parsed.candidates.length} competing conditions considered`
            : 'Single primary pattern noted'
      },
      diagnosis: {
        nameEn: parsed.primaryDiagnosis.nameEn,
        nameKn: parsed.primaryDiagnosis.nameKn || parsed.primaryDiagnosis.nameEn,
        pathogen: parsed.primaryDiagnosis.pathogen,
        type: parsed.primaryDiagnosis.type,
        confidence: modelConfidence,
        severity: sevLower,
        severityLevel: parsed.severity,
        symptoms: parsed.primaryDiagnosis.symptoms,
        reasoning: parsed.primaryDiagnosis.reasoning
      },
      visualEvidence: parsed.visualEvidence.map(v => ({
        symptom: v.symptom || 'Symptom observed',
        plantPart: v.plantPart || 'leaf',
        description: v.description || '',
        region: v.region || 'lamina',
        extent: v.extent || 'localized',
        strength: v.strength || 'MEDIUM',
        angle: v.angle || 'upper',
        observationType: v.observationType || 'DIRECT_VISUAL'
      })),
      differentials: parsed.candidates.slice(0, 3).map(c => ({
        name: c.commonName,
        scientificName: c.scientificName,
        confidence: c.modelConfidence,
        modelConfidence: c.modelConfidence,
        supportingSymptoms: c.supportingSymptoms,
        contradictingEvidence: c.contradictingEvidence,
        missingEvidence: c.missingEvidence,
        reasoning: c.reasoning
      })),
      differentialSummary: parsed.differentialSummary,
      treatmentIds: isHealthy ? [] : params.verifiedTreatments.map(t => t.id),
      treatments: isHealthy ? [] : params.verifiedTreatments,
      rejectedTreatments: params.rejectedTreatments,
      economics,
      limitations: Array.from(new Set(needsExpertReasons)),
      needsExpert,
      imageHashes: report.validatedImages.map(i => ({
        angle: i.angle,
        sha256: i.sha256,
        decodedBytes: i.decodedBytes,
        width: i.width,
        height: i.height
      })),
      createdAt: new Date().toISOString(),
      trace: {
        model: params.modelUsed,
        provider: 'GeminiProvider',
        promptVersion: PROMPT_VERSION,
        referenceVersion: params.referenceVersion,
        latencyMs: Date.now() - params.startMs,
        cacheHit: false,
        coalesced: false,
        imageCount: report.validatedImages.length,
        totalSizeBytes: report.totalDecodedBytes,
        tokenCounts: params.tokenCounts,
        stages: params.stages
      }
    };
  }

  async diagnose(images: ImageInput[], ctx: DiagnosisContext): Promise<DiagnosisResult> {
    const startMs = Date.now();
    const stages: Array<{ name: string; latencyMs: number; status: 'OK' | 'FLAG' }> = [];

    // Stage 1: Technical Image & Binary Validation
    const report = validateAndInspectImages(images, true);
    stages.push({
      name: 'STAGE1_IMAGE_BINARY_&_QUALITY',
      latencyMs: report.latencyMs,
      status: report.validForAiInference ? 'OK' : 'FLAG'
    });

    if (!report.valid) {
      throw new ImageValidationError(
        report.technicalIssues.join(' ') || 'Uploaded image failed Stage 1 binary integrity checks.',
        report
      );
    }

    const referenceVersion = await this.registry.getReferenceVersion();

    if (report.overallTechnicalGrade === 'LOW') {
      return this.buildUnavailableOrRuleResult({
        diagnosisId: `diag_${crypto.randomUUID()}`,
        report,
        ctx,
        referenceVersion,
        startMs,
        stages,
        reason: `Image technical quality is LOW (${report.technicalIssues.join('; ')}). Please capture clear daylight photos.`,
        reasonCode: 'TECHNICAL_LOW_QUALITY'
      });
    }

    // Check Context-Aware Cache + Scoped In-Flight Request Coalescing
    const cacheKey = await this.computeContextHash(report, ctx, referenceVersion);
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      const cloned: DiagnosisResult = structuredClone(cached.result);
      cloned.trace.cacheHit = true;
      cloned.trace.coalesced = false;
      cloned.trace.latencyMs = Date.now() - startMs;
      cloned.trace.stages = stages;
      return cloned;
    }

    if (this.inFlight.has(cacheKey)) {
      const joined = await this.inFlight.get(cacheKey)!;
      const cloned: DiagnosisResult = structuredClone(joined);
      cloned.trace.cacheHit = true;
      cloned.trace.coalesced = true;
      cloned.trace.latencyMs = Date.now() - startMs;
      return cloned;
    }

    const workPromise = (async (): Promise<DiagnosisResult> => {
      const s2Start = Date.now();
      const crop = ctx.crop || 'paddy';
      const approvedTreatments = await this.registry.listApprovedForCrop(crop);

      let aiOut;
      try {
        aiOut = await this.invokeVisionStage2(report, ctx, approvedTreatments);
        stages.push({
          name: 'STAGE2_GEMINI_MULTIMODAL_VISION',
          latencyMs: Date.now() - s2Start,
          status: 'OK'
        });
      } catch (err: any) {
        stages.push({
          name: 'STAGE2_GEMINI_MULTIMODAL_VISION',
          latencyMs: Date.now() - s2Start,
          status: 'FLAG'
        });
        return this.buildUnavailableOrRuleResult({
          diagnosisId: `diag_${crypto.randomUUID()}`,
          report,
          ctx,
          referenceVersion,
          startMs,
          stages,
          reason: `Gemini Vision service unavailable (${err.message || 'timeout/quota'}). Never fabricating pathology.`,
          reasonCode: 'AI_UNAVAILABLE'
        });
      }

      // Stage 3: Authoritative Registry & Deterministic Economics Validation
      const s3Start = Date.now();
      const validationOutcome = await this.registry.validateCandidateTreatmentIds(
        aiOut.parsed.treatmentIds,
        aiOut.parsed.crop && aiOut.parsed.crop !== 'unknown' ? aiOut.parsed.crop : crop,
        aiOut.parsed.primaryDiagnosis.nameEn,
        aiOut.parsed.primaryDiagnosis.pathogen
      );
      stages.push({
        name: 'STAGE3_REGISTRY_&_ECONOMICS',
        latencyMs: Date.now() - s3Start,
        status: validationOutcome.rejectedTreatments.length > 0 ? 'FLAG' : 'OK'
      });

      const finalResult = this.formatGeminiDiagnosis({
        diagnosisId: `diag_${crypto.randomUUID()}`,
        report,
        ctx,
        parsed: aiOut.parsed,
        modelUsed: aiOut.modelUsed,
        tokenCounts: aiOut.tokenCounts,
        verifiedTreatments: validationOutcome.verifiedTreatments,
        rejectedTreatments: validationOutcome.rejectedTreatments,
        referenceVersion: validationOutcome.referenceVersion,
        startMs,
        stages
      });

      // Only cache completed valid AI decisions (never cache outage responses)
      if (
        finalResult.diagnosticStatus === 'AI_DIAGNOSIS_COMPLETED' ||
        finalResult.diagnosticStatus === 'EXPERT_REVIEW_REQUIRED' ||
        finalResult.diagnosticStatus === 'NOT_A_PLANT'
      ) {
        this.cache.set(cacheKey, {
          result: structuredClone(finalResult),
          expiresAtMs: Date.now() + CACHE_TTL_MS
        });
      }

      return finalResult;
    })();

    this.inFlight.set(cacheKey, workPromise);
    try {
      return await workPromise;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  async diagnoseFollowUp(
    priorDiagnosis: DiagnosisResult,
    images: ImageInput[],
    ctx: DiagnosisContext & { daysSinceLastScan?: number; treatmentAppliedNote?: string }
  ): Promise<FollowUpResult> {
    const nonCausalDisclaimer =
      'Follow-up visual comparison observes symptom appearance changes across uploaded photos only. It does NOT verify causal chemical effectiveness because rainfall, humidity, spray timing, dosage accuracy, and growth stage vary in the field.';

    // Step 1: Analyze new photographs completely independently first
    const independentAssessment = await this.diagnose(images, {
      ...ctx,
      crop: ctx.crop || priorDiagnosis.crop,
      variety: ctx.variety || priorDiagnosis.varietyGuess.name
    });

    const followUpId = `fu_${crypto.randomUUID()}`;

    if (
      independentAssessment.diagnosticStatus === 'NOT_A_PLANT' ||
      independentAssessment.diagnosticStatus === 'INSUFFICIENT_EVIDENCE' ||
      independentAssessment.diagnosticStatus === 'AI_DIAGNOSIS_UNAVAILABLE'
    ) {
      return {
        followUpId,
        priorDiagnosisId: priorDiagnosis.diagnosisId,
        diagnosticStatus: independentAssessment.diagnosticStatus,
        comparisonStatus: 'INCONCLUSIVE',
        independentAssessment,
        visualChangeSummaryEn:
          independentAssessment.diagnosticStatus === 'NOT_A_PLANT'
            ? 'New upload did not contain recognizable plant tissue; comparison is inconclusive.'
            : 'Independent evaluation of new photographs could not establish clear visual comparison.',
        visualChangeSummaryKn:
          'ಹೊಸ ಚಿತ್ರಗಳಿಂದ ಬೆಳೆಯ ಸ್ಥಿತಿಯನ್ನು ನಿಖರವಾಗಿ ಹೋಲಿಕೆ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸ್ಪಷ್ಟ ಚಿತ್ರಗಳೊಂದಿಗೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
        matchingPartsCompared: [],
        comparisonCaveats: [
          ...independentAssessment.limitations,
          'Lighting, angle distance, and technical clarity prevented reliable visual progression comparison.'
        ],
        nonCausalDisclaimer,
        needsExpert: true,
        createdAt: new Date().toISOString()
      };
    }

    // Step 2: Compare independent assessment against verified prior baseline
    const baseCaveats: string[] = [
      'Angle, camera distance, solar lighting, and leaf maturity between scans can alter lesion appearance.',
      ...(independentAssessment.imageQuality.missingAngles.length > 0
        ? [`Missing angles in new scan: ${independentAssessment.imageQuality.missingAngles.join(', ')}`]
        : [])
    ];
    if (ctx.daysSinceLastScan !== undefined) {
      baseCaveats.push(`Elapsed interval reported by farmer: ${ctx.daysSinceLastScan} day(s).`);
    }

    const priorAngles = new Set(priorDiagnosis.imageHashes.map(h => h.angle));
    const newAngles = independentAssessment.imageHashes.map(h => h.angle);
    const matchingPartsCompared = newAngles.filter(a => priorAngles.has(a));

    let comparisonStatus: 'IMPROVED' | 'UNCHANGED' | 'WORSENED' | 'INCONCLUSIVE' = 'INCONCLUSIVE';
    let summaryEn = '';
    let summaryKn = '';

    // If caller injected a comparative Gemini step or when Gemini key is live, run structured comparative prompt
    if (this.caller && MODEL_CAPABILITIES[this.primaryVisionModel]?.supportsImageInput) {
      try {
        const compPrompt = `You are comparing two independent assessments of the same plot (do NOT mutate the prior record).
Prior diagnosis (${priorDiagnosis.createdAt}): ${priorDiagnosis.diagnosis?.nameEn || 'Unknown'}, severity=${priorDiagnosis.diagnosis?.severityLevel || 'UNKNOWN'}, symptoms=${JSON.stringify(priorDiagnosis.diagnosis?.symptoms || [])}.
New independent diagnosis (${independentAssessment.createdAt}): ${independentAssessment.diagnosis?.nameEn || 'Unknown'}, severity=${independentAssessment.diagnosis?.severityLevel || 'UNKNOWN'}, healthClassification=${independentAssessment.healthClassification}, symptoms=${JSON.stringify(independentAssessment.diagnosis?.symptoms || [])}.
Farmer note: ${ctx.treatmentAppliedNote || 'None'}, days elapsed=${ctx.daysSinceLastScan ?? 'unknown'}.
Matching angles inspected: ${matchingPartsCompared.join(', ') || 'none'}.
Classify progression into IMPROVED, UNCHANGED, WORSENED, or INCONCLUSIVE. Never claim treatment caused improvement.
Output JSON: { "comparisonStatus": "IMPROVED"|"UNCHANGED"|"WORSENED"|"INCONCLUSIVE", "visualChangeSummaryEn": string, "visualChangeSummaryKn": string, "comparisonCaveats": string[], "needsExpert": boolean }`;

        const resp = await this.callModelWithTimeout(
          this.primaryVisionModel,
          [{ text: compPrompt }],
          { responseMimeType: 'application/json' }
        );
        const parsedComp = JSON.parse(resp.text || '{}');
        // Validate via schema slice
        if (['IMPROVED', 'UNCHANGED', 'WORSENED', 'INCONCLUSIVE'].includes(parsedComp.comparisonStatus)) {
          comparisonStatus = parsedComp.comparisonStatus;
          summaryEn = parsedComp.visualChangeSummaryEn || '';
          summaryKn = parsedComp.visualChangeSummaryKn || '';
          if (Array.isArray(parsedComp.comparisonCaveats)) {
            baseCaveats.push(...parsedComp.comparisonCaveats);
          }
        }
      } catch {
        // Fall through cleanly to deterministic state diff from the two independent assessments
      }
    }

    if (!summaryEn) {
      const rank: Record<string, number> = { LOW: 1, MODERATE: 2, HIGH: 3, CRITICAL: 4 };
      const priorSev = priorDiagnosis.diagnosis?.severityLevel || 'UNKNOWN';
      const newSev = independentAssessment.diagnosis?.severityLevel || 'UNKNOWN';

      if (matchingPartsCompared.length === 0) {
        comparisonStatus = 'INCONCLUSIVE';
        summaryEn = 'Uploaded follow-up angles do not overlap with baseline angles; progression is inconclusive.';
        summaryKn = 'ಹೊಸ ಮತ್ತು ಹಳೆಯ ಚಿತ್ರಗಳ ಕೋನಗಳು ಹೊಂದಾಣಿಕೆಯಾಗದ ಕಾರಣ ಪ್ರಗತಿ ನಿರ್ಣಯಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.';
      } else if (independentAssessment.healthClassification === 'HEALTHY' && priorDiagnosis.healthClassification !== 'HEALTHY') {
        comparisonStatus = 'IMPROVED';
        summaryEn = 'Newly uploaded foliage angles show healthy leaf lamina compared to prior symptomatic baseline.';
        summaryKn = 'ಹಿಂದಿನ ರೋಗದ ಲಕ್ಷಣಗಳಿಗೆ ಹೋಲಿಸಿದರೆ ಹೊಸ ಚಿತ್ರಗಳಲ್ಲಿ ಎಲೆಗಳು ಆರೋಗ್ಯಕರವಾಗಿ ಕಾಣುತ್ತಿವೆ.';
      } else if (rank[newSev] && rank[priorSev]) {
        if (rank[newSev] < rank[priorSev]) {
          comparisonStatus = 'IMPROVED';
          summaryEn = `Estimated visual lesion severity is lower (${newSev}) compared to baseline (${priorSev}) across matching ${matchingPartsCompared.join('/')} angles.`;
          summaryKn = `ಹಿಂದಿನ (${priorSev}) ಸ್ಥಿತಿಗೆ ಹೋಲಿಸಿದರೆ ಹೊಸ ಚಿತ್ರಗಳಲ್ಲಿ ರೋಗದ ತೀವ್ರತೆ (${newSev}) ಕಡಿಮೆಯಾಗಿದೆ.`;
        } else if (rank[newSev] > rank[priorSev]) {
          comparisonStatus = 'WORSENED';
          summaryEn = `Visual symptom severity appears higher (${newSev}) than baseline (${priorSev}); escalate to a UAS agronomist.`;
          summaryKn = `ಹಿಂದಿನ (${priorSev}) ಸ್ಥಿತಿಗಿಂತ ಹೊಸ ಚಿತ್ರಗಳಲ್ಲಿ ರೋಗದ ತೀವ್ರತೆ (${newSev}) ಹೆಚ್ಚಾಗಿರುವುದು ಕಂಡುಬಂದಿದೆ; ತಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ.`;
        } else {
          comparisonStatus = 'UNCHANGED';
          summaryEn = `Visual lesion extent remains comparable (${newSev}) to baseline (${priorSev}).`;
          summaryKn = `ಹಿಂದಿನ ಸ್ಥಿತಿಗೆ ಹೋಲಿಸಿದರೆ ಎಲೆಗಳ ಲಕ್ಷಣಗಳಲ್ಲಿ ದೊಡ್ಡ ಬದಲಾವಣೆ ಕಂಡುಬಂದಿಲ್ಲ (${newSev}).`;
        }
      } else {
        comparisonStatus = 'INCONCLUSIVE';
        summaryEn = 'Severity or lighting comparability is insufficient to classify change reliably.';
        summaryKn = 'ಹೋಲಿಕೆಗೆ ಸಾಕಷ್ಟು ಸ್ಪಷ್ಟ ಪುರಾವೆ ಲಭ್ಯವಿಲ್ಲ.';
      }
    }

    return {
      followUpId,
      priorDiagnosisId: priorDiagnosis.diagnosisId,
      diagnosticStatus: independentAssessment.diagnosticStatus,
      comparisonStatus,
      independentAssessment,
      visualChangeSummaryEn: summaryEn,
      visualChangeSummaryKn: summaryKn,
      matchingPartsCompared,
      comparisonCaveats: Array.from(new Set(baseCaveats)),
      nonCausalDisclaimer,
      needsExpert: comparisonStatus === 'WORSENED' || comparisonStatus === 'INCONCLUSIVE' || independentAssessment.needsExpert,
      createdAt: new Date().toISOString()
    };
  }

  async ocrSeedTag(image: ImageInput): Promise<SeedTagResult> {
    const validation = validateAndInspectImages([{ ...image, angle: 'seed_tag' }], false);
    if (!validation.valid || validation.validatedImages.length === 0) {
      return {
        readable: false,
        status: 'UNREADABLE_TAG',
        varietyName: 'UNAVAILABLE',
        lotNo: 'UNAVAILABLE',
        certification: 'UNAVAILABLE',
        confidence: 0,
        evidenceLabel: `Invalid seed packet image: ${validation.technicalIssues.join(' ')}`
      };
    }

    if (!this.caller) {
      return {
        readable: false,
        status: 'OCR_UNAVAILABLE',
        varietyName: 'UNAVAILABLE',
        lotNo: 'UNAVAILABLE',
        certification: 'UNAVAILABLE',
        confidence: 0,
        evidenceLabel: 'Seed packet OCR unavailable (AI vision key not configured). Select variety manually or Skip.'
      };
    }

    const artifact = validation.validatedImages[0];
    try {
      const response = await this.callModelWithTimeout(
        this.primaryVisionModel,
        [
          {
            text: 'Extract printed seed variety name, lot number, and certification agency text ONLY from visible printed text on this Indian seed packet or tag. Do NOT guess varieties if text is illegible (set readable=false). Output JSON: {readable: boolean, varietyName: string, lotNo: string, certification: string, confidence: number, rawText?: string}.'
          },
          {
            inlineData: {
              mimeType: artifact.detectedMimeType,
              data: artifact.cleanBase64
            }
          }
        ],
        { responseMimeType: 'application/json' }
      );
      const parsed = SeedTagGeminiOutputSchema.parse(JSON.parse(response.text || '{}'));
      if (!parsed.readable || parsed.varietyName.toLowerCase() === 'unreadable') {
        return {
          readable: false,
          status: 'UNREADABLE_TAG',
          varietyName: 'UNAVAILABLE',
          lotNo: parsed.lotNo || 'UNAVAILABLE',
          certification: parsed.certification || 'UNAVAILABLE',
          confidence: parsed.confidence,
          evidenceLabel: 'Seed packet text unreadable; select cultivar manually or skip.',
          rawText: parsed.rawText
        };
      }
      return {
        readable: true,
        status: 'OCR_COMPLETED',
        varietyName: parsed.varietyName,
        lotNo: parsed.lotNo,
        certification: parsed.certification,
        confidence: parsed.confidence,
        evidenceLabel: 'Packet/Invoice OCR Evidence Only (Does not genetically verify field crop).',
        rawText: parsed.rawText
      };
    } catch (err: any) {
      return {
        readable: false,
        status: 'OCR_UNAVAILABLE',
        varietyName: 'UNAVAILABLE',
        lotNo: 'UNAVAILABLE',
        certification: 'UNAVAILABLE',
        confidence: 0,
        evidenceLabel: `OCR service unavailable (${err.message}); please select cultivar manually.`
      };
    }
  }
}

export class LocalProvider implements DiagnosisProvider {
  private serviceUrl: string;

  constructor() {
    this.serviceUrl = process.env.LOCAL_INFERENCE_URL || 'http://localhost:8000';
  }

  async diagnose(images: ImageInput[], ctx: DiagnosisContext): Promise<DiagnosisResult> {
    const response = await axios.post(
      `${this.serviceUrl}/diagnose`,
      { images, context: ctx },
      { timeout: 12000 }
    );
    return response.data;
  }

  async diagnoseFollowUp(
    priorDiagnosis: DiagnosisResult,
    images: ImageInput[],
    ctx: DiagnosisContext
  ): Promise<FollowUpResult> {
    const response = await axios.post(
      `${this.serviceUrl}/diagnose/follow-up`,
      { priorDiagnosisId: priorDiagnosis.diagnosisId, images, context: ctx },
      { timeout: 12000 }
    );
    return response.data;
  }

  async ocrSeedTag(image: ImageInput): Promise<SeedTagResult> {
    const response = await axios.post(
      `${this.serviceUrl}/ocr-seed-tag`,
      { image },
      { timeout: 8000 }
    );
    return response.data;
  }
}

export function getDiagnosisProvider(): DiagnosisProvider {
  const providerType = process.env.DIAGNOSIS_PROVIDER || 'gemini';
  if (providerType === 'local') {
    return new LocalProvider();
  }
  return new GeminiProvider();
}
