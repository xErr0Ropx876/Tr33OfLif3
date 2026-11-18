// Canonical types & BigInt decimal-string monetary arithmetic for Tree of Life Whole-Farm Planning Engine

export type DecimalPaiseString = string; // Canonical decimal integer string in paise, e.g. "5000000" or "-1240000"
export type NonNegativePaiseString = string; // "^(0|[1-9]\\d*)$"
export type DecimalQtyBaseString = string; // Canonical base integer units (mg, uL/mL, count) as decimal string

export const SAFE_PAISE_FORMAT = /^-?(0|[1-9]\d*)$/;

export function parseBigIntStrict(val: string | number | bigint | null | undefined, fieldName = 'value'): bigint {
  if (typeof val === 'bigint') return val;
  if (typeof val === 'number') {
    if (!Number.isInteger(val) || !Number.isSafeInteger(val)) {
      throw new Error(`UNSAFE_NUMBER_${fieldName}: numeric literal must be a safe integer or decimal string`);
    }
    return BigInt(val);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!SAFE_PAISE_FORMAT.test(trimmed)) {
      throw new Error(`INVALID_DECIMAL_INTEGER_${fieldName}: '${trimmed}'`);
    }
    return BigInt(trimmed);
  }
  throw new Error(`MISSING_INTEGER_${fieldName}`);
}

export function formatBigIntStr(v: bigint): string {
  return v.toString(10);
}

export function addPaiseStr(a: DecimalPaiseString, b: DecimalPaiseString): DecimalPaiseString {
  return (parseBigIntStrict(a, 'a') + parseBigIntStrict(b, 'b')).toString(10);
}

export function subPaiseStr(a: DecimalPaiseString, b: DecimalPaiseString): DecimalPaiseString {
  return (parseBigIntStrict(a, 'a') - parseBigIntStrict(b, 'b')).toString(10);
}

export function inrToPaiseBigInt(inr: number): bigint {
  if (!Number.isFinite(inr)) throw new Error('INVALID_INR_AMOUNT');
  return BigInt(Math.round(inr * 100));
}

export function inrToPaiseStr(inr: number): DecimalPaiseString {
  return inrToPaiseBigInt(inr).toString(10);
}

export type CompletenessStatus = 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';
export type ForecastMode = 'CONSERVATIVE' | 'BASE' | 'OPTIMISTIC';
export type HorizonMode = 'ROLLING_12M' | 'APR_MAR';
export type FeasibilityStatus = 'PASS' | 'WARNING' | 'BLOCKED' | 'UNKNOWN';
export type SyncState =
  | 'LOCAL_DRAFT'
  | 'PENDING_CALCULATION'
  | 'CACHED_FORECAST'
  | 'AUTHORITATIVE_SYNCED'
  | 'SYNC_FAILED';

export type ClassificationSystem =
  | 'KARNATAKA_AGRO_CLIMATIC_ZONE'
  | 'UAS_NARP_RESEARCH_ZONE'
  | 'ICAR_AGRO_ECOLOGICAL_SUBREGION';

export type VerificationStatus =
  | 'CURRENT_VERIFIED'
  | 'HISTORICAL_EVIDENCE_NEEDS_CURRENT_UASD_VALIDATION'
  | 'UNVERIFIED';

export interface TalukZoneClassificationRecord {
  district: string;
  taluk: string;
  classificationSystem: ClassificationSystem;
  zoneCode: string;
  zoneName: string;
  sourceOrganisation: string;
  sourceDocument: string;
  sourceEdition: string;
  publicationDate: string;
  verificationDate: string;
  verificationStatus: VerificationStatus;
  effectivePeriod: string | null;
}

export type RbiKccBankCategory =
  | 'COMMERCIAL_BANK'
  | 'SMALL_FINANCE_BANK'
  | 'REGIONAL_RURAL_BANK'
  | 'RURAL_COOPERATIVE_BANK';

export interface PlanningPeriod {
  index: number; // 0..11
  key: string; // YYYY-MM-DD_YYYY-MM-DD
  label: string; // e.g. "18 Nov – 17 Dec" or "Apr 2026"
  shortTag: string; // e.g. "NOV"
  startDate: string; // inclusive YYYY-MM-DD (Asia/Kolkata)
  exclusiveEndDate: string; // exclusive YYYY-MM-DD (Asia/Kolkata)
}

export interface FarmResourceProfile {
  farmerName?: string;
  district: string;
  taluk?: string | null;
  village?: string | null;
  openingCashBalancePaise?: DecimalPaiseString | null; // Optional — null stays UNAVAILABLE, never 0
  minimumReservePaise?: NonNegativePaiseString | null;
  waterCapacityLitresPerDay?: number | null;
  familyLabourPersonDaysPerMonth?: number | null;
  bankCategory?: RbiKccBankCategory;
  sanctionOrRenewalDate?: string | null;
}

export interface LandParcelRecord {
  parcelId: string;
  name: string;
  acres: number;
  soilType?: string | null;
  irrigationType?: 'RAINFED' | 'BOREWELL' | 'CANAL' | 'DRIP' | 'UNKNOWN';
}

export type ActivityCategory =
  | 'CROP'
  | 'DAIRY'
  | 'LIVESTOCK'
  | 'EQUIPMENT'
  | 'OFF_FARM_INCOME'
  | 'FARM_OPERATING_EXPENSE'
  | 'CAPITAL_INVESTMENT'
  | 'HOUSEHOLD_WITHDRAWAL';

export interface PlanActivityRecord {
  id: string;
  type: ActivityCategory;
  cropCycleId?: string | null;
  name: string;
  nameKn?: string;
  crop?: string | null;
  variety?: string | null;
  parcelId?: string | null;
  acres?: number | null;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD
  harvestDate?: string | null; // YYYY-MM-DD
  recurrence?: 'ONE_TIME' | 'MONTHLY' | 'SEASONAL';
  expectedInflowPaise?: NonNegativePaiseString | null;
  expectedOutflowPaise?: NonNegativePaiseString | null;
  waterDemandLitresPerDay?: number | null;
  labourPersonDays?: number | null;
  notes?: string;
}

export type CropCycleStatus =
  | 'PLANNED'
  | 'ACTIVE_INCOMPLETE'
  | 'COMPLETED_IN_HORIZON'
  | 'EXTENDS_POST_HORIZON';

export interface CropDispositionInput {
  cropCycleId: string;
  cropName: string;
  unit: 'kg' | 'quintal' | 'ton' | 'count';
  grossExpectedYield?: number | null;
  postHarvestLoss?: number | null;
  homeConsumption?: number | null;
  retainedSeed?: number | null;
  expectedSaleQty?: number | null;
  expectedUnitPricePaise?: NonNegativePaiseString | null;
}

export interface CropCycleRecord {
  cropCycleId: string;
  cropName: string;
  variety?: string | null;
  parcelIds: string[];
  acres?: number | null;
  sowingDate: string; // YYYY-MM-DD
  expectedHarvestStartDate?: string | null;
  expectedHarvestEndDate?: string | null;
  ratoonOrParentCycleId?: string | null;
  disposition?: CropDispositionInput | null;
  intercropWithCycleId?: string | null;
}

export interface DirectExpenseRecord {
  expenseId: string;
  cropCycleId?: string | null;
  category:
    | 'INPUT_APPLICATION'
    | 'DIRECT_LABOUR'
    | 'HARVEST_COST'
    | 'OTHER_DIRECT_CROP_EXPENSE'
    | 'FARM_OVERHEAD'
    | 'CAPITAL_INVESTMENT'
    | 'HOUSEHOLD_WITHDRAWAL'
    | 'LOAN_REPAYMENT'
    | 'TREATMENT_RX';
  description: string;
  expenseDate: string; // YYYY-MM-DD
  paymentDate?: string | null; // Defaults to expenseDate if immediate cash
  amountPaise: NonNegativePaiseString;
  treatmentId?: string | null;
  batchLotId?: string | null;
}

export interface EquipmentDepreciationRecord {
  allocationId: string;
  assetName: string;
  cropCycleId: string;
  periodDate: string; // YYYY-MM-DD
  depreciationAmountPaise: NonNegativePaiseString;
  methodNote?: string;
}

// ============================================================
// Agricultural Input Inventory (FEFO + BigInt Moving Weighted-Avg)
// ============================================================

export type InputCategory = 'SEED' | 'FERTILIZER' | 'PESTICIDE' | 'FEED' | 'OTHER';
export type InventoryUnit = 'mg' | 'g' | 'kg' | 'quintal' | 'ton' | 'ml' | 'l' | 'count';
export type InventoryBaseUnit = 'mg' | 'ml' | 'count';

export interface InputPurchaseRecord {
  purchaseId: string;
  itemId: string;
  itemName: string;
  itemCategory: InputCategory;
  batchLotId: string;
  purchaseDate: string; // YYYY-MM-DD
  expiryDate?: string | null; // YYYY-MM-DD
  unit: InventoryUnit;
  quantity: number; // positive finite in `unit`
  totalCostPaise: NonNegativePaiseString;
  supplier: string;
  paymentType: 'CASH' | 'CREDIT' | 'PARTIAL';
  downPaymentPaise?: NonNegativePaiseString;
  dueDate?: string | null;
  settledDate?: string | null;
  settledAmountPaise?: NonNegativePaiseString;
  verificationStatus?: 'VERIFIED' | 'PENDING_VERIFICATION' | 'UNVERIFIED';
  recallWithdrawalStatus?: 'ACTIVE' | 'RECALLED' | 'WITHDRAWN';
  physicalCondition?: 'USABLE' | 'DAMAGED';
  storageCondition?: string | null;
  densityGramsPerMl?: number | null;
  densityVerified?: boolean;
  treatmentId?: string | null;
}

export interface InputBatchRecord {
  itemId: string;
  itemName: string;
  itemCategory: InputCategory;
  batchLotId: string;
  purchaseDate: string;
  expiryDate: string | null;
  baseUnit: InventoryBaseUnit;
  originalQuantityBase: DecimalQtyBaseString;
  availableQuantityBase: DecimalQtyBaseString;
  supplier: string;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'UNVERIFIED';
  recallWithdrawalStatus: 'ACTIVE' | 'RECALLED' | 'WITHDRAWN';
  physicalCondition: 'USABLE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'DAMAGED' | 'WRITTEN_OFF';
  storageCondition: string | null;
  treatmentId: string | null;
}

export interface InputConsumptionRecord {
  consumptionId: string;
  itemId: string;
  cropCycleId?: string | null;
  activityId?: string | null;
  consumptionDate: string; // YYYY-MM-DD
  unit: InventoryUnit;
  quantity: number;
  densityGramsPerMl?: number | null;
  densityVerified?: boolean;
  treatmentId?: string | null;
  requestedBatchLotId?: string | null;
}

export interface InventoryWriteOffRecord {
  writeOffId: string;
  itemId: string;
  batchLotId: string;
  writeOffDate: string; // YYYY-MM-DD
  reason: 'EXPIRED' | 'RECALLED' | 'DAMAGED';
  unit: InventoryUnit;
  quantity: number;
  writeOffValuePaise: NonNegativePaiseString;
  notes?: string;
}

export interface StockShortageWarning {
  itemId: string;
  itemName: string;
  cropCycleId: string | null;
  requiredDate: string;
  baseUnit: InventoryBaseUnit;
  requiredQuantityBase: DecimalQtyBaseString;
  availableQuantityBase: DecimalQtyBaseString;
  shortfallQuantityBase: DecimalQtyBaseString;
  message: string;
}

export interface BatchConsumptionAllocation {
  consumptionId: string;
  itemId: string;
  batchLotId: string;
  expiryDate: string | null;
  quantityBase: DecimalQtyBaseString;
  allocatedCostPaise: NonNegativePaiseString;
  cropCycleId: string | null;
  consumptionDate: string;
}

export interface InventoryItemSummary {
  itemId: string;
  itemName: string;
  itemCategory: InputCategory;
  baseUnit: InventoryBaseUnit;
  openingQuantityBase: DecimalQtyBaseString;
  openingValuePaise: NonNegativePaiseString;
  purchasedQuantityBase: DecimalQtyBaseString;
  purchasedValuePaise: NonNegativePaiseString;
  consumedQuantityBase: DecimalQtyBaseString;
  cumulativeConsumptionValuePaise: NonNegativePaiseString;
  writtenOffQuantityBase: DecimalQtyBaseString;
  writtenOffValuePaise: NonNegativePaiseString;
  remainingQuantityBase: DecimalQtyBaseString;
  remainingValuePaise: NonNegativePaiseString;
  movingWeightedAvgUnitCostPerBasePaiseDisplay: string;
  conservationCheckPassed: boolean;
  nearExpiryBatchCount: number;
  expiredBatchCount: number;
  recalledBatchCount: number;
  batches: InputBatchRecord[];
  allocations: BatchConsumptionAllocation[];
  writeOffs: InventoryWriteOffRecord[];
}

// ============================================================
// Harvested Crop Inventory & Stored Produce Lifecycle (Distinct from Input Inventory)
// ============================================================

export interface HarvestEventInput {
  harvestEventId: string;
  cropCycleId: string;
  cropName: string;
  harvestDate: string; // YYYY-MM-DD
  unit: 'mg' | 'g' | 'kg' | 'quintal' | 'ton' | 'count';
  harvestedQuantity: number;
  soldImmediatelyQuantity: number;
  transferredToStorageQuantity: number;
  retainedHouseholdQuantity: number;
  harvestLossQuantity?: number;
  storageLocation?: string | null;
  storageDate?: string | null;
  qualityGrade?: string | null;
  moistureObservations?: string | null;
  storageLossesQuantity?: number;
  estimatedStoredUnitPricePaise?: NonNegativePaiseString | null; // Optional — if null, stored valuation is UNAVAILABLE
}

export interface CropSaleTransactionInput {
  saleId: string;
  cropCycleId: string;
  harvestEventId?: string | null;
  fromStoredBatchId?: string | null;
  saleDate: string; // YYYY-MM-DD
  cropName: string;
  unit: 'mg' | 'g' | 'kg' | 'quintal' | 'ton' | 'count';
  quantitySold: number;
  salePricePerUnitPaise: NonNegativePaiseString;
  grossSalesRevenuePaise?: NonNegativePaiseString;
  buyerName: string;
  paymentType: 'IMMEDIATE_CASH' | 'DELAYED_RECEIVABLE' | 'PARTIAL';
  immediateCashReceiptPaise?: NonNegativePaiseString;
  expectedSettlementDate?: string | null;
  settlementTranches?: Array<{
    settlementId: string;
    settlementDate: string;
    amountPaise: NonNegativePaiseString;
    note?: string;
  }>;
  marketingCosts?: {
    transportationExpensePaise?: NonNegativePaiseString;
    marketingCommissionPaise?: NonNegativePaiseString;
    packagingExpensePaise?: NonNegativePaiseString;
    otherSellingCostsPaise?: NonNegativePaiseString;
    paymentDate?: string | null;
  };
}

export interface HarvestedProduceBatchState {
  batchId: string;
  harvestEventId: string;
  cropCycleId: string;
  cropName: string;
  harvestDate: string;
  unit: 'mg' | 'g' | 'kg' | 'quintal' | 'ton' | 'count';
  baseUnit: 'mg' | 'count';
  harvestedQuantityBase: DecimalQtyBaseString;
  soldImmediatelyQuantityBase: DecimalQtyBaseString;
  retainedHouseholdQuantityBase: DecimalQtyBaseString;
  harvestLossQuantityBase: DecimalQtyBaseString;
  transferredToStorageQuantityBase: DecimalQtyBaseString;
  storageLocation: string | null;
  storageDate: string | null;
  qualityGrade: string | null;
  moistureObservations: string | null;
  storageLossesBase: DecimalQtyBaseString;
  subsequentSoldQuantityBase: DecimalQtyBaseString;
  remainingStoredQuantityBase: DecimalQtyBaseString;
  valuationStatus: 'VALUED' | 'UNAVAILABLE';
  storedValuationPaise: NonNegativePaiseString | null;
  subsequentSaleIds: string[];
  carriedBeyondHorizon: boolean;
}

export interface BuyerReceivableRecord {
  receivableId: string;
  linkedSaleId: string;
  cropCycleId: string;
  buyerName: string;
  saleDate: string;
  expectedSettlementDate: string | null;
  initialAmountPaise: NonNegativePaiseString;
  settledAmountPaise: NonNegativePaiseString;
  outstandingPaise: NonNegativePaiseString;
  status: 'OPEN' | 'PARTIAL' | 'SETTLED';
  settlementIds: string[];
}

export interface SupplierPayableRecord {
  payableId: string;
  linkedPurchaseId: string;
  itemId: string;
  supplier: string;
  purchaseDate: string;
  dueDate: string | null;
  initialAmountPaise: NonNegativePaiseString;
  settledAmountPaise: NonNegativePaiseString;
  outstandingPaise: NonNegativePaiseString;
  status: 'OPEN' | 'PARTIAL' | 'SETTLED';
}

export type CashFlowCategory =
  | 'OPERATING_INFLOW'
  | 'OPERATING_OUTFLOW'
  | 'INVESTING_CASH'
  | 'FINANCING_CASH'
  | 'HOUSEHOLD_CASH'
  | 'NON_CASH_ACCRUAL';

export interface ReconciledLedgerEvent {
  ledgerEventId: string;
  eventDate: string; // YYYY-MM-DD
  inHorizon: boolean;
  periodIndex: number | null;
  ledgerScope: 'CASH_FLOW' | 'ACCRUAL_ACTIVITY' | 'CROP_CYCLE_ECONOMICS' | 'INVENTORY_VALUATION';
  cashFlowCategory: CashFlowCategory;
  subtype: string;
  amountPaise: NonNegativePaiseString;
  signedCashDeltaPaise: DecimalPaiseString; // 0 for pure accrual
  description: string;
  cropCycleId: string | null;
  linkedSaleId?: string | null;
  linkedReceivableId?: string | null;
  linkedPurchaseId?: string | null;
  linkedPayableId?: string | null;
  linkedLotId?: string | null;
  linkedBatchId?: string | null;
  linkedHarvestEventId?: string | null;
  linkedWriteOffId?: string | null;
  linkedLoanId?: string | null;
  linkedActivityId?: string | null;
  sourceTransactionType: string;
}

export interface CropCycleProfitabilityResult {
  cropCycleId: string;
  cropName: string;
  variety: string | null;
  acres: number | null;
  sowingDate: string;
  expectedHarvestStartDate: string | null;
  expectedHarvestEndDate: string | null;
  cycleStatus: CropCycleStatus;
  horizonCoverageStatus: 'WITHIN_HORIZON' | 'OVERLAPS_START' | 'EXTENDS_POST_HORIZON';
  completeness: CompletenessStatus;
  missingInputs: string[];
  disclaimer: string;
  recognizedGrossSalesPaise: NonNegativePaiseString;
  inputConsumptionCostPaise: NonNegativePaiseString;
  directLabourCostPaise: NonNegativePaiseString;
  harvestCostPaise: NonNegativePaiseString;
  itemizedMarketingCostPaise: {
    transportationPaise: NonNegativePaiseString;
    commissionPaise: NonNegativePaiseString;
    packagingPaise: NonNegativePaiseString;
    otherSellingCostsPaise: NonNegativePaiseString;
    totalMarketingPaise: NonNegativePaiseString;
  };
  otherDirectCropExpensesPaise: NonNegativePaiseString;
  grossMarginBeforeDepreciationPaise: DecimalPaiseString | null;
  allocatedDepreciationPaise: NonNegativePaiseString;
  netMarginAfterDepreciationPaise: DecimalPaiseString | null;
  excludedItemsDisclosure: {
    loanDrawdownsExcludedPaise: NonNegativePaiseString;
    loanPrincipalRepaymentsExcludedPaise: NonNegativePaiseString;
    capitalExpenditureExcludedPaise: NonNegativePaiseString;
    householdWithdrawalsExcludedPaise: NonNegativePaiseString;
    note: string;
  };
  postHorizonCommitments: {
    expectedRevenuePaise: NonNegativePaiseString;
    expectedCostPaise: NonNegativePaiseString;
  };
  retainedHouseholdQtyDisplay: string | null;
  unsoldStoredQtyDisplay: string | null;
  traceEventIds: string[];
}

export interface PeriodCashFlowSummary {
  index: number;
  key: string;
  label: string;
  shortTag: string;
  startDate: string;
  exclusiveEndDate: string;
  immediateSalesReceiptsPaise: NonNegativePaiseString;
  receivableSettlementReceiptsPaise: NonNegativePaiseString;
  otherOperatingInflowsPaise: NonNegativePaiseString;
  operatingInflowsPaise: NonNegativePaiseString;
  cashPurchaseOutflowsPaise: NonNegativePaiseString;
  payableSettlementOutflowsPaise: NonNegativePaiseString;
  directCashOperatingOutflowsPaise: NonNegativePaiseString;
  marketingCashOutflowsPaise: NonNegativePaiseString;
  operatingOutflowsPaise: NonNegativePaiseString;
  operatingNetCashFlowPaise: DecimalPaiseString;
  investingCashFlowPaise: DecimalPaiseString;
  financingCashFlowPaise: DecimalPaiseString;
  householdCashFlowPaise: DecimalPaiseString;
  totalCashMovementPaise: DecimalPaiseString;
  openingCashPaise: DecimalPaiseString | null; // null => UNAVAILABLE
  closingCashPaise: DecimalPaiseString | null; // null => UNAVAILABLE
  traceEventIds: string[];
}

export interface PeriodAccrualSummary {
  index: number;
  key: string;
  label: string;
  startDate: string;
  exclusiveEndDate: string;
  recognizedRevenuePaise: NonNegativePaiseString;
  inputConsumptionExpensePaise: NonNegativePaiseString;
  directLabourAndHarvestExpensePaise: NonNegativePaiseString;
  itemizedMarketingExpensePaise: NonNegativePaiseString;
  writeOffExpensePaise: NonNegativePaiseString;
  depreciationExpensePaise: NonNegativePaiseString;
  netAccrualOperatingActivityPaise: DecimalPaiseString;
  seasonalTimingNote: string | null;
  traceEventIds: string[];
}

export interface FeasibilityCheckResult {
  land: { status: FeasibilityStatus; details: string[] };
  water: { status: FeasibilityStatus; details: string[] };
  labour: { status: FeasibilityStatus; details: string[] };
  calendar: { status: FeasibilityStatus; details: string[] };
  capital: { status: FeasibilityStatus; details: string[] };
  overall: FeasibilityStatus;
}

export interface ActualTransactionRecord {
  actualId: string;
  cropCycleId?: string | null;
  actualDate: string; // YYYY-MM-DD
  type:
    | 'INPUT_CONSUMPTION'
    | 'DIRECT_LABOUR'
    | 'HARVEST'
    | 'CROP_SALE'
    | 'BUYER_RECEIPT'
    | 'SUPPLIER_PAYMENT'
    | 'MILK_OR_LIVESTOCK_RECEIPT';
  amountPaise?: NonNegativePaiseString | null;
  quantity?: number | null;
  unit?: string | null;
  linkedEntityId?: string | null;
  notes?: string | null;
}

export interface ScenarioPreviewCard {
  id: 'scenario_a' | 'scenario_b' | 'scenario_c';
  badge: 'A' | 'B' | 'C';
  titleEn: string;
  titleKn: string;
  descriptionEn: string;
  descriptionKn: string;
  indicativeOnly: boolean;
  regulatoryVersionLabel: string;
  capitalRequiredOrAdvancePaise: NonNegativePaiseString;
  worstPeriodCashDeltaPaise: DecimalPaiseString;
  cropCycleMarginDeltaPaise: DecimalPaiseString;
  solvesLiquidityGap: boolean;
  caveats: string[];
}

export interface CanonicalFarmPlanRequest {
  asOfDate?: string; // Defaults to Asia/Kolkata today YYYY-MM-DD
  horizonMode?: HorizonMode;
  forecastMode?: ForecastMode;
  appliedScenarioId?: 'scenario_a' | 'scenario_b' | 'scenario_c' | null;
  expectedPlanVersion?: number | null;
  farmProfile: FarmResourceProfile;
  landParcels?: LandParcelRecord[];
  cropCycles?: CropCycleRecord[];
  activities?: PlanActivityRecord[];
  directExpenses?: DirectExpenseRecord[];
  equipmentDepreciations?: EquipmentDepreciationRecord[];
  openingInventoryLots?: InputPurchaseRecord[];
  inputPurchases?: InputPurchaseRecord[];
  inputConsumptions?: InputConsumptionRecord[];
  inventoryWriteOffs?: InventoryWriteOffRecord[];
  harvestEvents?: HarvestEventInput[];
  cropSales?: CropSaleTransactionInput[];
  actuals?: ActualTransactionRecord[];
  kccBankCategory?: RbiKccBankCategory;
  kccCustomTerms?: {
    sanctionedLimitPaise?: NonNegativePaiseString;
    interestRatePct?: number;
    sanctionOrRenewalDate?: string;
    repaymentDate?: string;
  } | null;
  notes?: string;
}

export interface CanonicalFarmPlanResponse {
  planId: string;
  planVersion: number;
  generatedAt: string;
  persistenceStatus: SyncState;
  completeness: CompletenessStatus;
  missingInputs: string[];
  disclaimer: string;
  calculationVersion: string;
  horizonMode: HorizonMode;
  forecastMode: ForecastMode;
  appliedScenarioId: 'scenario_a' | 'scenario_b' | 'scenario_c' | null;
  planningHorizon: {
    timezone: 'Asia/Kolkata';
    startDate: string;
    exclusiveEndDate: string;
    periods: PlanningPeriod[];
  };
  locationResolution: {
    district: string;
    taluk: string | null;
    zoneResolutionStatus: 'RESOLVED_HISTORICAL_ONLY' | 'RESOLVED_VERIFIED' | 'UNCERTAIN_NEEDS_TALUK' | 'UNRESOLVED';
    zoneCalendarAutoAttached: boolean;
    verificationWarning: string | null;
    records: TalukZoneClassificationRecord[];
  };
  cashFlowForecast: {
    openingCashBalancePaise: DecimalPaiseString | null; // UNAVAILABLE when null
    closingCashBalancePaise: DecimalPaiseString | null;
    totalOperatingInflowsPaise: NonNegativePaiseString;
    totalOperatingOutflowsPaise: NonNegativePaiseString;
    totalInvestingCashFlowPaise: DecimalPaiseString;
    totalFinancingCashFlowPaise: DecimalPaiseString;
    totalHouseholdCashFlowPaise: DecimalPaiseString;
    netHorizonCashMovementPaise: DecimalPaiseString;
    worstPeriodKey: string | null;
    worstPeriodLabel: string | null;
    worstPeriodNetCashPaise: DecimalPaiseString | null;
    liquidityGapStatus: 'SURPLUS' | 'DEFICIT' | 'UNKNOWN';
    liquidityGapPaise: NonNegativePaiseString | null;
    periods: PeriodCashFlowSummary[];
  };
  monthlyAccrualActivity: {
    totalRecognizedRevenuePaise: NonNegativePaiseString;
    totalInputConsumptionExpensePaise: NonNegativePaiseString;
    totalDirectExpensesPaise: NonNegativePaiseString;
    totalWriteOffExpensePaise: NonNegativePaiseString;
    totalDepreciationPaise: NonNegativePaiseString;
    netAccrualOperatingResultPaise: DecimalPaiseString;
    periods: PeriodAccrualSummary[];
  };
  cropCycleProfitability: {
    disclaimer: string;
    cycles: CropCycleProfitabilityResult[];
  };
  harvestedProduceSummary: {
    batches: HarvestedProduceBatchState[];
    postHorizonStoredProduceCarryover: HarvestedProduceBatchState[];
    totalValuedStoredPaise: NonNegativePaiseString;
    anyValuationUnavailable: boolean;
  };
  inputInventorySummary: {
    items: InventoryItemSummary[];
    allConservationChecksPassed: boolean;
    unsafeBatchAlerts: Array<{ itemId: string; batchLotId: string; reason: string; treatmentId?: string | null }>;
  };
  stockShortages: StockShortageWarning[];
  receivablesAndPayablesSummary: {
    openReceivablesPaise: NonNegativePaiseString;
    openPayablesPaise: NonNegativePaiseString;
    receivables: BuyerReceivableRecord[];
    payables: SupplierPayableRecord[];
  };
  postHorizonCommitments: {
    expectedCashInflowsPaise: NonNegativePaiseString;
    expectedCashOutflowsPaise: NonNegativePaiseString;
    expectedAccrualRevenuePaise: NonNegativePaiseString;
    expectedAccrualCostPaise: NonNegativePaiseString;
    events: ReconciledLedgerEvent[];
  };
  ledgerTraceIndex: {
    totalEvents: number;
    events: ReconciledLedgerEvent[];
  };
  feasibility: FeasibilityCheckResult;
  scenarios: ScenarioPreviewCard[];
  sensitivityAnalysis: Array<{
    mode: ForecastMode;
    netHorizonCashMovementPaise: DecimalPaiseString;
    totalRecognizedRevenuePaise: NonNegativePaiseString;
    liquidityGapPaise: NonNegativePaiseString | null;
  }>;
  sourceReferences: Array<{
    title: string;
    organisation: string;
    editionOrDate: string;
    verificationStatus: VerificationStatus | 'STATUTORY';
  }>;
  dataQualityWarnings: string[];
  geminiGuidance: {
    status: 'GENERATED' | 'UNAVAILABLE' | 'DETERMINISTIC_FALLBACK';
    summaryEn: string;
    summaryKn: string;
    priorityActionsEn: string[];
    priorityActionsKn: string[];
    disclaimer: string;
  };
  actualsSummary: {
    recordedCount: number;
    totalActualReceiptsPaise: NonNegativePaiseString;
    totalActualSpendPaise: NonNegativePaiseString;
  };
  varianceSummary: Array<{
    metric: string;
    cropCycleId: string | null;
    plannedPaise: DecimalPaiseString;
    actualPaise: DecimalPaiseString;
    variancePaise: DecimalPaiseString;
    variancePct: number | null; // null if baseline is 0
  }>;
}
