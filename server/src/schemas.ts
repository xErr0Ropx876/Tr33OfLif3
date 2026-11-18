import { z } from 'zod';

export const PROMPT_VERSION = '2026-11-v2';

export const DiagnosticStatusEnum = z.enum([
  'AI_DIAGNOSIS_COMPLETED',
  'NOT_A_PLANT',
  'AI_DIAGNOSIS_UNAVAILABLE',
  'RULE_BASED_GUIDANCE',
  'INSUFFICIENT_EVIDENCE',
  'EXPERT_REVIEW_REQUIRED'
]);
export type DiagnosticStatus = z.infer<typeof DiagnosticStatusEnum>;

export const HealthClassificationEnum = z.enum([
  'HEALTHY',
  'DISEASED',
  'PEST_INFESTATION',
  'NUTRIENT_DEFICIENCY',
  'ENVIRONMENTAL_STRESS',
  'PHYSICAL_DAMAGE',
  'MULTIPLE_CONDITIONS',
  'UNKNOWN',
  'INSUFFICIENT_EVIDENCE'
]);
export type HealthClassification = z.infer<typeof HealthClassificationEnum>;

export const DiseaseSeverityEnum = z.enum([
  'LOW',
  'MODERATE',
  'HIGH',
  'CRITICAL',
  'UNKNOWN'
]);
export type DiseaseSeverity = z.infer<typeof DiseaseSeverityEnum>;

export const TechnicalQualityGradeEnum = z.enum([
  'HIGH',
  'MEDIUM',
  'LOW',
  'INVALID'
]);
export type TechnicalQualityGrade = z.infer<typeof TechnicalQualityGradeEnum>;

export const ImageAngleEnum = z.enum(['upper', 'canopy', 'underside', 'seed_tag']);
export type ImageAngle = z.infer<typeof ImageAngleEnum>;

export const ImageInputSchema = z.object({
  angle: ImageAngleEnum.default('upper'),
  mimeType: z.string().min(3).max(64).default('image/jpeg'),
  dataBase64: z.string().min(8, 'Image base64 payload cannot be empty'),
  sizeBytes: z.number().int().nonnegative().optional(),
  clientCapturedAt: z.string().optional()
});

export const SeedTagEvidenceSchema = z.object({
  varietyName: z.string().optional(),
  lotNo: z.string().optional(),
  certification: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  source: z.enum(['ocr_packet', 'manual_entry']).optional()
});

export const DiagnoseRequestSchema = z.object({
  images: z.array(ImageInputSchema).min(1, 'At least 1 leaf/canopy image is required').max(3, 'Maximum 3 primary images supported'),
  crop: z.string().trim().min(1).max(64).default('paddy'),
  variety: z.string().trim().max(120).optional(),
  varietySource: z.enum(['ai', 'ocr', 'registry', 'skipped']).default('registry'),
  seedTagData: SeedTagEvidenceSchema.nullable().optional(),
  district: z.string().trim().max(80).default('Haveri'),
  growthStage: z.string().trim().max(80).optional(),
  farmerReportedSymptoms: z.string().trim().max(500).optional(),
  acres: z.coerce.number().positive().max(1000).default(3.0),
  livePaddyPrice: z.coerce.number().positive().optional(),
  marketName: z.string().trim().max(80).optional(),
  priceSource: z.string().trim().max(120).optional(),
  priceTimestamp: z.string().optional(),
  priceFrequency: z.enum(['DAILY_APMC', 'WEEKLY_PORTAL', 'SEASONAL_MSP']).optional(),
  consentEvaluationDataUse: z.boolean().optional()
});

export const FollowUpRequestSchema = z.object({
  priorDiagnosisId: z.string().trim().min(3).max(120),
  images: z.array(ImageInputSchema).min(1, 'At least 1 follow-up image is required').max(3),
  farmerReportedSymptoms: z.string().trim().max(500).optional(),
  growthStage: z.string().trim().max(80).optional(),
  daysSinceLastScan: z.coerce.number().min(0).max(365).optional(),
  treatmentAppliedNote: z.string().trim().max(300).optional()
});

export const OcrSeedTagRequestSchema = z.object({
  image: ImageInputSchema
});

export const ExpertSubmitSchema = z.object({
  diagnosisId: z.string().trim().max(120).optional(),
  crop: z.string().trim().min(1).max(64),
  variety: z.string().trim().min(1).max(120),
  acres: z.coerce.number().positive().max(1000).default(3),
  district: z.string().trim().max(80).default('Haveri'),
  farmerName: z.string().trim().max(100).optional(),
  village: z.string().trim().max(100).optional(),
  taluk: z.string().trim().max(100).optional(),
  diagnosis: z.object({
    nameEn: z.string(),
    confidence: z.number().min(0).max(1).default(0.5)
  }).optional(),
  proposedRx: z.string().trim().max(400).optional(),
  leafAngles: z.array(z.string()).optional(),
  imageHashes: z.array(z.string()).optional(),
  consentGiven: z.boolean().refine(v => v === true, 'Explicit clinical escalation consent is required'),
  evaluationConsent: z.boolean().default(false)
});

export const ExpertVerdictSchema = z.object({
  caseId: z.string().trim().min(3).max(120),
  verdict: z.enum(['CONFIRM', 'CORRECT', 'REJECT']),
  verdictDiseaseName: z.string().trim().max(120).optional(),
  recommendedTreatmentIds: z.array(z.string()).max(5).default([]),
  notes: z.string().trim().min(3, 'Expert notes are required').max(1500)
});

export const TreatmentApprovalSchema = z.object({
  action: z.enum(['APPROVE', 'RETIRE', 'MARK_PENDING']),
  phiDays: z.number().int().min(0).max(365).nullable().optional(),
  reiHours: z.number().int().min(0).max(240).nullable().optional(),
  verificationNote: z.string().trim().min(5, 'Verification note and citation required').max(1000)
});

// Strict Zod schema for Stage 2 Gemini structured JSON output
export const SymptomEvidenceSchema = z.object({
  symptom: z.string(),
  plantPart: z.string().default('leaf'),
  description: z.string(),
  region: z.string().default('lamina'),
  extent: z.string().default('localized'),
  strength: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
  angle: z.string().default('upper'),
  observationType: z.enum(['DIRECT_VISUAL', 'CONTEXTUAL_INFERENCE']).default('DIRECT_VISUAL')
});

export const AngleInspectionSchema = z.object({
  angle: z.string(),
  plantVisibility: z.enum(['CLEAR', 'PARTIAL', 'NONE']).default('CLEAR'),
  leafVisibility: z.enum(['CLEAR', 'PARTIAL', 'NONE']).default('CLEAR'),
  symptomVisibility: z.enum(['CLEAR', 'PARTIAL', 'NONE']).default('PARTIAL'),
  obstruction: z.string().default('none')
});

export const CandidateConditionSchema = z.object({
  commonName: z.string(),
  nameKn: z.string().default(''),
  scientificName: z.string().default('Unknown'),
  category: z.enum(['fungal', 'bacterial', 'viral', 'pest', 'deficiency', 'environmental', 'physical', 'healthy', 'unknown']).default('fungal'),
  modelConfidence: z.number().min(0).max(1),
  supportingSymptoms: z.array(z.string()).default([]),
  contradictingEvidence: z.array(z.string()).default([]),
  missingEvidence: z.array(z.string()).default([]),
  supportingAngles: z.array(z.string()).default([]),
  reasoning: z.string()
});

export const GeminiVisionOutputSchema = z.object({
  isPlant: z.boolean(),
  nonPlantReason: z.string().optional(),
  crop: z.string().default('unknown'),
  varietyAssessment: z.object({
    visualCluesEn: z.string().default('Varietal genetics cannot be verified from leaf photos alone.'),
    matchesReportedVariety: z.enum(['CONSISTENT', 'UNCERTAIN', 'INCONSISTENT', 'UNSPECIFIED']).default('UNCERTAIN'),
    confidence: z.number().min(0).max(1).default(0.3)
  }).default({
    visualCluesEn: 'Varietal genetics cannot be verified from leaf photos alone.',
    matchesReportedVariety: 'UNCERTAIN',
    confidence: 0.3
  }),
  healthClassification: HealthClassificationEnum.default('UNKNOWN'),
  angleInspections: z.array(AngleInspectionSchema).default([]),
  wholePlantAssessable: z.boolean().default(false),
  severity: DiseaseSeverityEnum.default('UNKNOWN'),
  primaryDiagnosis: z.object({
    nameEn: z.string(),
    nameKn: z.string().default(''),
    pathogen: z.string().default('Unidentified'),
    type: z.enum(['fungal', 'bacterial', 'viral', 'pest', 'deficiency', 'environmental', 'physical', 'healthy', 'unknown']).default('unknown'),
    modelConfidence: z.number().min(0).max(1),
    symptoms: z.array(z.string()).default([]),
    reasoning: z.string()
  }),
  visualEvidence: z.array(SymptomEvidenceSchema).default([]),
  candidates: z.array(CandidateConditionSchema).max(3).default([]),
  differentialSummary: z.string().default(''),
  treatmentIds: z.array(z.string()).default([]),
  limitations: z.array(z.string()).default([]),
  needsExpert: z.boolean().default(false)
});

export type GeminiVisionOutput = z.infer<typeof GeminiVisionOutputSchema>;

export const GeminiFollowUpOutputSchema = z.object({
  independentAssessment: GeminiVisionOutputSchema,
  comparisonStatus: z.enum(['IMPROVED', 'UNCHANGED', 'WORSENED', 'INCONCLUSIVE']),
  visualChangeSummaryEn: z.string(),
  visualChangeSummaryKn: z.string().default(''),
  matchingPartsCompared: z.array(z.string()).default([]),
  comparisonCaveats: z.array(z.string()).default([]),
  needsExpert: z.boolean().default(false)
});

export type GeminiFollowUpOutput = z.infer<typeof GeminiFollowUpOutputSchema>;

export const SeedTagGeminiOutputSchema = z.object({
  readable: z.boolean().default(true),
  varietyName: z.string().default('Unreadable'),
  lotNo: z.string().default('UNAVAILABLE'),
  certification: z.string().default('UNVERIFIED_PACKET'),
  confidence: z.number().min(0).max(1).default(0),
  rawText: z.string().optional()
});

// ============================================================
// BigInt-Safe Decimal-String Monetary & 12-Month Farm Plan Schemas
// ============================================================

export const DecimalPaiseStringSchema = z
  .union([z.string(), z.number().int().refine(Number.isSafeInteger, 'Unsafe integer; send decimal string')])
  .transform(v => (typeof v === 'number' ? String(v) : v.trim()))
  .refine(v => /^-?(0|[1-9]\d*)$/.test(v), 'Monetary paise must be a canonical decimal integer string (no decimals or scientific notation)')
  .refine(v => v.length <= 30, 'Monetary paise decimal string exceeds 30-digit bound');

export const NonNegativeDecimalPaiseStringSchema = DecimalPaiseStringSchema.refine(
  v => !v.startsWith('-'),
  'Monetary paise amount must be non-negative'
);

export const IsoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

export const HorizonModeSchema = z.enum(['ROLLING_12M', 'APR_MAR']);
export const ForecastModeSchema = z.enum(['CONSERVATIVE', 'BASE', 'OPTIMISTIC']);
export const ScenarioIdSchema = z.enum(['scenario_a', 'scenario_b', 'scenario_c']);
export const RbiKccBankCategorySchema = z.enum([
  'COMMERCIAL_BANK',
  'SMALL_FINANCE_BANK',
  'REGIONAL_RURAL_BANK',
  'RURAL_COOPERATIVE_BANK'
]);

export const InventoryUnitSchema = z.enum(['mg', 'g', 'kg', 'quintal', 'ton', 'ml', 'l', 'count']);
export const HarvestUnitSchema = z.enum(['mg', 'g', 'kg', 'quintal', 'ton', 'count']);

export const FarmResourceProfileSchema = z.object({
  farmerName: z.string().trim().max(120).optional(),
  district: z.string().trim().min(1).max(80).default('Haveri'),
  taluk: z.string().trim().max(80).nullable().optional(),
  village: z.string().trim().max(100).nullable().optional(),
  openingCashBalancePaise: DecimalPaiseStringSchema.nullable().optional(),
  minimumReservePaise: NonNegativeDecimalPaiseStringSchema.nullable().optional(),
  waterCapacityLitresPerDay: z.number().nonnegative().max(10_000_000).nullable().optional(),
  familyLabourPersonDaysPerMonth: z.number().nonnegative().max(500).nullable().optional(),
  bankCategory: RbiKccBankCategorySchema.optional(),
  sanctionOrRenewalDate: IsoDateSchema.nullable().optional()
});

export const LandParcelSchema = z.object({
  parcelId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  acres: z.number().positive().max(10000),
  soilType: z.string().trim().max(80).nullable().optional(),
  irrigationType: z.enum(['RAINFED', 'BOREWELL', 'CANAL', 'DRIP', 'UNKNOWN']).optional()
});

export const CropDispositionInputSchema = z.object({
  cropCycleId: z.string().trim().min(1).max(80),
  cropName: z.string().trim().min(1).max(80),
  unit: z.enum(['kg', 'quintal', 'ton', 'count']).default('quintal'),
  grossExpectedYield: z.number().nonnegative().nullable().optional(),
  postHarvestLoss: z.number().nonnegative().nullable().optional(),
  homeConsumption: z.number().nonnegative().nullable().optional(),
  retainedSeed: z.number().nonnegative().nullable().optional(),
  expectedSaleQty: z.number().nonnegative().nullable().optional(),
  expectedUnitPricePaise: NonNegativeDecimalPaiseStringSchema.nullable().optional()
});

export const CropCycleSchema = z.object({
  cropCycleId: z.string().trim().min(1).max(80),
  cropName: z.string().trim().min(1).max(80),
  variety: z.string().trim().max(120).nullable().optional(),
  parcelIds: z.array(z.string().trim().min(1).max(80)).default([]),
  acres: z.number().positive().max(10000).nullable().optional(),
  sowingDate: IsoDateSchema,
  expectedHarvestStartDate: IsoDateSchema.nullable().optional(),
  expectedHarvestEndDate: IsoDateSchema.nullable().optional(),
  ratoonOrParentCycleId: z.string().trim().max(80).nullable().optional(),
  disposition: CropDispositionInputSchema.nullable().optional(),
  intercropWithCycleId: z.string().trim().max(80).nullable().optional()
});

export const PlanActivitySchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.enum([
    'CROP',
    'DAIRY',
    'LIVESTOCK',
    'EQUIPMENT',
    'OFF_FARM_INCOME',
    'FARM_OPERATING_EXPENSE',
    'CAPITAL_INVESTMENT',
    'HOUSEHOLD_WITHDRAWAL'
  ]),
  cropCycleId: z.string().trim().max(80).nullable().optional(),
  name: z.string().trim().min(1).max(160),
  nameKn: z.string().trim().max(160).optional(),
  crop: z.string().trim().max(80).nullable().optional(),
  variety: z.string().trim().max(120).nullable().optional(),
  parcelId: z.string().trim().max(80).nullable().optional(),
  acres: z.number().nonnegative().max(10000).nullable().optional(),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullable().optional(),
  harvestDate: IsoDateSchema.nullable().optional(),
  recurrence: z.enum(['ONE_TIME', 'MONTHLY', 'SEASONAL']).optional(),
  expectedInflowPaise: NonNegativeDecimalPaiseStringSchema.nullable().optional(),
  expectedOutflowPaise: NonNegativeDecimalPaiseStringSchema.nullable().optional(),
  waterDemandLitresPerDay: z.number().nonnegative().max(10_000_000).nullable().optional(),
  labourPersonDays: z.number().nonnegative().max(1000).nullable().optional(),
  notes: z.string().trim().max(500).optional()
});

export const DirectExpenseSchema = z.object({
  expenseId: z.string().trim().min(1).max(80),
  cropCycleId: z.string().trim().max(80).nullable().optional(),
  category: z.enum([
    'INPUT_APPLICATION',
    'DIRECT_LABOUR',
    'HARVEST_COST',
    'OTHER_DIRECT_CROP_EXPENSE',
    'FARM_OVERHEAD',
    'CAPITAL_INVESTMENT',
    'HOUSEHOLD_WITHDRAWAL',
    'LOAN_REPAYMENT',
    'TREATMENT_RX'
  ]),
  description: z.string().trim().min(1).max(240),
  expenseDate: IsoDateSchema,
  paymentDate: IsoDateSchema.nullable().optional(),
  amountPaise: NonNegativeDecimalPaiseStringSchema,
  treatmentId: z.string().trim().max(80).nullable().optional(),
  batchLotId: z.string().trim().max(80).nullable().optional()
});

export const EquipmentDepreciationSchema = z.object({
  allocationId: z.string().trim().min(1).max(80),
  assetName: z.string().trim().min(1).max(120),
  cropCycleId: z.string().trim().min(1).max(80),
  periodDate: IsoDateSchema,
  depreciationAmountPaise: NonNegativeDecimalPaiseStringSchema,
  methodNote: z.string().trim().max(240).optional()
});

export const InputPurchaseSchema = z.object({
  purchaseId: z.string().trim().min(1).max(80),
  itemId: z.string().trim().min(1).max(80),
  itemName: z.string().trim().min(1).max(140),
  itemCategory: z.enum(['SEED', 'FERTILIZER', 'PESTICIDE', 'FEED', 'OTHER']).default('OTHER'),
  batchLotId: z.string().trim().min(1).max(80),
  purchaseDate: IsoDateSchema,
  expiryDate: IsoDateSchema.nullable().optional(),
  unit: InventoryUnitSchema,
  quantity: z.number().positive(),
  totalCostPaise: NonNegativeDecimalPaiseStringSchema,
  supplier: z.string().trim().min(1).max(120),
  paymentType: z.enum(['CASH', 'CREDIT', 'PARTIAL']).default('CASH'),
  downPaymentPaise: NonNegativeDecimalPaiseStringSchema.optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  settledDate: IsoDateSchema.nullable().optional(),
  settledAmountPaise: NonNegativeDecimalPaiseStringSchema.optional(),
  verificationStatus: z.enum(['VERIFIED', 'PENDING_VERIFICATION', 'UNVERIFIED']).optional(),
  recallWithdrawalStatus: z.enum(['ACTIVE', 'RECALLED', 'WITHDRAWN']).optional(),
  physicalCondition: z.enum(['USABLE', 'DAMAGED']).optional(),
  storageCondition: z.string().trim().max(120).nullable().optional(),
  densityGramsPerMl: z.number().positive().max(25).nullable().optional(),
  densityVerified: z.boolean().optional(),
  treatmentId: z.string().trim().max(80).nullable().optional()
});

export const InputConsumptionSchema = z.object({
  consumptionId: z.string().trim().min(1).max(80),
  itemId: z.string().trim().min(1).max(80),
  cropCycleId: z.string().trim().max(80).nullable().optional(),
  activityId: z.string().trim().max(80).nullable().optional(),
  consumptionDate: IsoDateSchema,
  unit: InventoryUnitSchema,
  quantity: z.number().positive(),
  densityGramsPerMl: z.number().positive().max(25).nullable().optional(),
  densityVerified: z.boolean().optional(),
  treatmentId: z.string().trim().max(80).nullable().optional(),
  requestedBatchLotId: z.string().trim().max(80).nullable().optional()
});

export const InventoryWriteOffSchema = z.object({
  writeOffId: z.string().trim().min(1).max(80),
  itemId: z.string().trim().min(1).max(80),
  batchLotId: z.string().trim().min(1).max(80),
  writeOffDate: IsoDateSchema,
  reason: z.enum(['EXPIRED', 'RECALLED', 'DAMAGED']),
  unit: InventoryUnitSchema,
  quantity: z.number().positive(),
  writeOffValuePaise: NonNegativeDecimalPaiseStringSchema.default('0'),
  notes: z.string().trim().max(300).optional()
});

export const HarvestEventSchema = z.object({
  harvestEventId: z.string().trim().min(1).max(80),
  cropCycleId: z.string().trim().min(1).max(80),
  cropName: z.string().trim().min(1).max(80),
  harvestDate: IsoDateSchema,
  unit: HarvestUnitSchema,
  harvestedQuantity: z.number().positive(),
  soldImmediatelyQuantity: z.number().nonnegative().default(0),
  transferredToStorageQuantity: z.number().nonnegative().default(0),
  retainedHouseholdQuantity: z.number().nonnegative().default(0),
  harvestLossQuantity: z.number().nonnegative().default(0),
  storageLocation: z.string().trim().max(140).nullable().optional(),
  storageDate: IsoDateSchema.nullable().optional(),
  qualityGrade: z.string().trim().max(60).nullable().optional(),
  moistureObservations: z.string().trim().max(200).nullable().optional(),
  storageLossesQuantity: z.number().nonnegative().default(0),
  estimatedStoredUnitPricePaise: NonNegativeDecimalPaiseStringSchema.nullable().optional()
});

export const CropSaleTransactionSchema = z.object({
  saleId: z.string().trim().min(1).max(80),
  cropCycleId: z.string().trim().min(1).max(80),
  harvestEventId: z.string().trim().max(80).nullable().optional(),
  fromStoredBatchId: z.string().trim().max(80).nullable().optional(),
  saleDate: IsoDateSchema,
  cropName: z.string().trim().min(1).max(80),
  unit: HarvestUnitSchema,
  quantitySold: z.number().positive(),
  salePricePerUnitPaise: NonNegativeDecimalPaiseStringSchema,
  grossSalesRevenuePaise: NonNegativeDecimalPaiseStringSchema.optional(),
  buyerName: z.string().trim().min(1).max(120),
  paymentType: z.enum(['IMMEDIATE_CASH', 'DELAYED_RECEIVABLE', 'PARTIAL']),
  immediateCashReceiptPaise: NonNegativeDecimalPaiseStringSchema.optional(),
  expectedSettlementDate: IsoDateSchema.nullable().optional(),
  settlementTranches: z
    .array(
      z.object({
        settlementId: z.string().trim().min(1).max(80),
        settlementDate: IsoDateSchema,
        amountPaise: NonNegativeDecimalPaiseStringSchema,
        note: z.string().trim().max(200).optional()
      })
    )
    .optional(),
  marketingCosts: z
    .object({
      transportationExpensePaise: NonNegativeDecimalPaiseStringSchema.optional(),
      marketingCommissionPaise: NonNegativeDecimalPaiseStringSchema.optional(),
      packagingExpensePaise: NonNegativeDecimalPaiseStringSchema.optional(),
      otherSellingCostsPaise: NonNegativeDecimalPaiseStringSchema.optional(),
      paymentDate: IsoDateSchema.nullable().optional()
    })
    .optional()
});

export const ActualTransactionSchema = z.object({
  actualId: z.string().trim().min(1).max(80),
  cropCycleId: z.string().trim().max(80).nullable().optional(),
  actualDate: IsoDateSchema,
  type: z.enum([
    'INPUT_CONSUMPTION',
    'DIRECT_LABOUR',
    'HARVEST',
    'CROP_SALE',
    'BUYER_RECEIPT',
    'SUPPLIER_PAYMENT',
    'MILK_OR_LIVESTOCK_RECEIPT'
  ]),
  amountPaise: NonNegativeDecimalPaiseStringSchema.nullable().optional(),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(24).nullable().optional(),
  linkedEntityId: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional()
});

export const PlanGenerateRequestSchema = z.object({
  asOfDate: IsoDateSchema.optional(),
  horizonMode: HorizonModeSchema.optional(),
  forecastMode: ForecastModeSchema.optional(),
  appliedScenarioId: ScenarioIdSchema.nullable().optional(),
  expectedPlanVersion: z.number().int().nonnegative().nullable().optional(),
  farmProfile: FarmResourceProfileSchema.default({ district: 'Haveri' }),
  landParcels: z.array(LandParcelSchema).optional(),
  cropCycles: z.array(CropCycleSchema).optional(),
  activities: z.array(PlanActivitySchema).optional(),
  directExpenses: z.array(DirectExpenseSchema).optional(),
  equipmentDepreciations: z.array(EquipmentDepreciationSchema).optional(),
  openingInventoryLots: z.array(InputPurchaseSchema).optional(),
  inputPurchases: z.array(InputPurchaseSchema).optional(),
  inputConsumptions: z.array(InputConsumptionSchema).optional(),
  inventoryWriteOffs: z.array(InventoryWriteOffSchema).optional(),
  harvestEvents: z.array(HarvestEventSchema).optional(),
  cropSales: z.array(CropSaleTransactionSchema).optional(),
  actuals: z.array(ActualTransactionSchema).optional(),
  kccBankCategory: RbiKccBankCategorySchema.optional(),
  kccCustomTerms: z
    .object({
      sanctionedLimitPaise: NonNegativeDecimalPaiseStringSchema.optional(),
      interestRatePct: z.number().min(0).max(40).optional(),
      sanctionOrRenewalDate: IsoDateSchema.optional(),
      repaymentDate: IsoDateSchema.optional()
    })
    .nullable()
    .optional(),
  notes: z.string().trim().max(1000).optional()
});

export const ScenarioPreviewRequestSchema = PlanGenerateRequestSchema.extend({
  candidateScenarioId: ScenarioIdSchema
});

export const ScenarioApplyRequestSchema = z.object({
  scenarioId: ScenarioIdSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional(),
  kccCustomTerms: PlanGenerateRequestSchema.shape.kccCustomTerms
});

export const ExpenseUpsertRequestSchema = z.object({
  expense: DirectExpenseSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const CropSaleRequestSchema = z.object({
  sale: CropSaleTransactionSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const ReceivableSettleRequestSchema = z.object({
  saleId: z.string().trim().min(1).max(80),
  settlementId: z.string().trim().min(1).max(80),
  settlementDate: IsoDateSchema,
  amountPaise: NonNegativeDecimalPaiseStringSchema,
  note: z.string().trim().max(200).optional(),
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const PayableSettleRequestSchema = z.object({
  purchaseId: z.string().trim().min(1).max(80),
  settledDate: IsoDateSchema,
  amountPaise: NonNegativeDecimalPaiseStringSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const InventoryPurchaseRequestSchema = z.object({
  purchase: InputPurchaseSchema,
  isOpeningInventory: z.boolean().optional(),
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const InventoryConsumeRequestSchema = z.object({
  consumption: InputConsumptionSchema,
  confirmShortage: z.boolean().optional(),
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const InventoryWriteOffRequestSchema = z.object({
  writeOff: InventoryWriteOffSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const ActualsRecordRequestSchema = z.object({
  actual: ActualTransactionSchema,
  expectedPlanVersion: z.number().int().nonnegative().optional()
});

export const OfflineMergeRequestSchema = z.object({
  mergeStrategy: z.enum(['USE_LOCAL_DRAFT', 'KEEP_CLOUD_PLAN', 'MERGE_ACTIVITIES_AND_RECORDS']),
  localPlan: PlanGenerateRequestSchema,
  expectedPlanVersion: z.number().int().nonnegative().nullable().optional()
});

export const GeminiPlanningGuidanceSchema = z.object({
  summaryEn: z.string().min(5).max(800),
  summaryKn: z.string().min(5).max(800),
  priorityActionsEn: z.array(z.string().min(3).max(240)).max(5).default([]),
  priorityActionsKn: z.array(z.string().min(3).max(240)).max(5).default([])
});

