import {
  parseBigIntStrict,
  type BuyerReceivableRecord,
  type CanonicalFarmPlanRequest,
  type CanonicalFarmPlanResponse,
  type CashFlowCategory,
  type CompletenessStatus,
  type CropCycleRecord,
  type DirectExpenseRecord,
  type FeasibilityCheckResult,
  type FeasibilityStatus,
  type ForecastMode,
  type HorizonMode,
  type NonNegativePaiseString,
  type PeriodAccrualSummary,
  type PeriodCashFlowSummary,
  type PlanActivityRecord,
  type PlanningPeriod,
  type ReconciledLedgerEvent,
  type ScenarioPreviewCard,
  type SyncState
} from './planning-types.js';
import {
  resolveLocationProvenance,
  resolveRbiKccRuleVersion
} from './reference-data.js';
import { computeInventoryAndPayables } from './inventory-engine.js';
import { computeHarvestAndSalesState } from './harvest-inventory-engine.js';
import { CROP_CYCLE_DISCLAIMER, computeCropCycleProfitability } from './crop-cycle-engine.js';

export const CALCULATION_VERSION = '2026.11-bigint-ledger-v3';
export const PLAN_DISCLAIMER =
  'Financial projections, cash-flow timelines, and crop-cycle margins are deterministic estimates based on recorded farmer assumptions — not statutory accounting statements.';

const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const TITLE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getAsiaKolkataTodayIso(now = new Date()): string {
  // en-CA formats YYYY-MM-DD deterministically in the target timezone
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d };
}

function formatIsoParts(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function daysInMonthUtc(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function addMonthsClampedIso(iso: string, monthsToAdd: number): string {
  const { year, month, day } = parseIsoParts(iso);
  const zeroMonth = (month - 1) + monthsToAdd;
  const targetYear = year + Math.floor(zeroMonth / 12);
  const targetMonth = (zeroMonth % 12) + 1;
  const clampedDay = Math.min(day, daysInMonthUtc(targetYear, targetMonth));
  return formatIsoParts(targetYear, targetMonth, clampedDay);
}

function addDaysIso(iso: string, days: number): string {
  const { year, month, day } = parseIsoParts(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

function formatDayMonthShort(iso: string): string {
  const { month, day } = parseIsoParts(iso);
  return `${day} ${TITLE_MONTHS[month - 1]}`;
}

export function buildPlanningPeriods(asOfDate: string, horizonMode: HorizonMode): {
  startDate: string;
  exclusiveEndDate: string;
  periods: PlanningPeriod[];
} {
  const periods: PlanningPeriod[] = [];

  if (horizonMode === 'APR_MAR') {
    const { year, month } = parseIsoParts(asOfDate);
    const fyStartYear = month >= 4 ? year : year - 1;
    const baseStart = formatIsoParts(fyStartYear, 4, 1);
    for (let i = 0; i < 12; i++) {
      const pStart = addMonthsClampedIso(baseStart, i);
      const pEnd = addMonthsClampedIso(baseStart, i + 1);
      const { year: py, month: pm } = parseIsoParts(pStart);
      periods.push({
        index: i,
        key: `${pStart}_${pEnd}`,
        label: `${TITLE_MONTHS[pm - 1]} ${py}`,
        shortTag: SHORT_MONTHS[pm - 1],
        startDate: pStart,
        exclusiveEndDate: pEnd
      });
    }
    return {
      startDate: periods[0].startDate,
      exclusiveEndDate: periods[11].exclusiveEndDate,
      periods
    };
  }

  // ROLLING_12M starting at asOfDate ([startDate, exclusiveEndDate) exact interval)
  for (let i = 0; i < 12; i++) {
    const pStart = addMonthsClampedIso(asOfDate, i);
    const pEnd = addMonthsClampedIso(asOfDate, i + 1);
    const inclusiveEnd = addDaysIso(pEnd, -1);
    const { month: sm } = parseIsoParts(pStart);
    periods.push({
      index: i,
      key: `${pStart}_${pEnd}`,
      label: `${formatDayMonthShort(pStart)} – ${formatDayMonthShort(inclusiveEnd)}`,
      shortTag: SHORT_MONTHS[sm - 1],
      startDate: pStart,
      exclusiveEndDate: pEnd
    });
  }

  return {
    startDate: periods[0].startDate,
    exclusiveEndDate: periods[11].exclusiveEndDate,
    periods
  };
}

export function findPeriodIndex(isoDate: string, periods: PlanningPeriod[]): number | null {
  for (let i = 0; i < periods.length; i++) {
    if (isoDate >= periods[i].startDate && isoDate < periods[i].exclusiveEndDate) {
      return i;
    }
  }
  return null;
}

function getSensitivityMultipliers(mode: ForecastMode): { revPct: number; costPct: number } {
  switch (mode) {
    case 'CONSERVATIVE':
      return { revPct: 85, costPct: 110 };
    case 'OPTIMISTIC':
      return { revPct: 115, costPct: 95 };
    case 'BASE':
    default:
      return { revPct: 100, costPct: 100 };
  }
}

export function buildCanonicalFarmPlan(
  request: CanonicalFarmPlanRequest,
  options?: {
    planId?: string;
    planVersion?: number;
    persistenceStatus?: SyncState;
    includeSensitivityAndScenarios?: boolean;
  }
): CanonicalFarmPlanResponse {
  const asOfDate = request.asOfDate || getAsiaKolkataTodayIso();
  const horizonMode: HorizonMode = request.horizonMode || 'ROLLING_12M';
  const forecastMode: ForecastMode = request.forecastMode || 'BASE';
  const { revPct, costPct } = getSensitivityMultipliers(forecastMode);
  const horizon = buildPlanningPeriods(asOfDate, horizonMode);

  // Clone input arrays safely so Scenario overlays never mutate caller objects
  const cropCycles: CropCycleRecord[] = [...(request.cropCycles || [])];
  const activities: PlanActivityRecord[] = [...(request.activities || [])];
  const directExpenses: DirectExpenseRecord[] = [...(request.directExpenses || [])];
  const equipmentDepreciations = [...(request.equipmentDepreciations || [])];
  const openingInventoryLots = [...(request.openingInventoryLots || [])];
  const inputPurchases = [...(request.inputPurchases || [])];
  const inputConsumptions = [...(request.inputConsumptions || [])];
  const inventoryWriteOffs = [...(request.inventoryWriteOffs || [])];
  const harvestEvents = [...(request.harvestEvents || [])];
  const cropSales = [...(request.cropSales || [])];
  const actuals = [...(request.actuals || [])];

  // Auto-wrap orphan CROP activities cleanly with an isolated cropCycleId if user added CROP activity without explicit CropCycleRecord
  const explicitCycleIds = new Set(cropCycles.map(c => c.cropCycleId));
  for (const act of activities) {
    if (act.type === 'CROP') {
      const cid = act.cropCycleId || `cycle_${act.id}`;
      if (!explicitCycleIds.has(cid)) {
        explicitCycleIds.add(cid);
        cropCycles.push({
          cropCycleId: cid,
          cropName: act.crop || act.name,
          variety: act.variety || null,
          parcelIds: act.parcelId ? [act.parcelId] : [],
          acres: act.acres ?? null,
          sowingDate: act.startDate,
          expectedHarvestStartDate: act.harvestDate || act.endDate || null,
          expectedHarvestEndDate: act.harvestDate || act.endDate || null
        });
      }
    }
  }

  // Optional Scenario B overlay adds an isolated short-duration intercrop cycle
  const scenarioEvents: Array<{
    date: string;
    scope: ReconciledLedgerEvent['ledgerScope'];
    category: CashFlowCategory;
    subtype: string;
    amount: bigint;
    signedCashDelta: bigint;
    description: string;
    cropCycleId: string | null;
    linkedLoanId?: string | null;
  }> = [];

  if (request.appliedScenarioId === 'scenario_b') {
    const startDt = horizon.periods[0].startDate;
    const harvestDt = addDaysIso(startDt, 65);
    const intercropId = 'cycle_scenario_b_intercrop';
    if (!explicitCycleIds.has(intercropId)) {
      cropCycles.push({
        cropCycleId: intercropId,
        cropName: 'Tomato / Short-Duration Pulse Intercrop',
        variety: 'Arka Rakshak (Scenario B)',
        parcelIds: [],
        acres: 0.5,
        sowingDate: startDt,
        expectedHarvestStartDate: harvestDt,
        expectedHarvestEndDate: addDaysIso(harvestDt, 14),
        disposition: {
          cropCycleId: intercropId,
          cropName: 'Tomato / Pulse Intercrop',
          unit: 'quintal',
          grossExpectedYield: 25,
          postHarvestLoss: 1,
          homeConsumption: 1,
          retainedSeed: 0,
          expectedSaleQty: 23,
          expectedUnitPricePaise: '80000' // ₹800/qtl => ₹18,400 gross
        }
      });
      directExpenses.push({
        expenseId: 'exp_scenario_b_seedling',
        cropCycleId: intercropId,
        category: 'OTHER_DIRECT_CROP_EXPENSE',
        description: 'Scenario B Intercrop seedlings & drip fertigation',
        expenseDate: startDt,
        paymentDate: startDt,
        amountPaise: '320000' // ₹3,200
      });
    }
  }

  // 1. Run FEFO + BigInt Moving Weighted-Average Input Inventory & Payables Engine
  const inventory = computeInventoryAndPayables({
    asOfDate,
    openingInventoryLots,
    inputPurchases,
    inputConsumptions,
    inventoryWriteOffs
  });

  // 2. Run Harvested Produce Storage & Crop Sales / Buyer Receivables Engine
  const harvestSales = computeHarvestAndSalesState({
    harvestEvents,
    cropSales,
    horizonExclusiveEndDate: horizon.exclusiveEndDate
  });

  // 3. Reconciled Ledger Event Assembly
  const events: ReconciledLedgerEvent[] = [];
  let seq = 1;
  const pushEvent = (e: Omit<ReconciledLedgerEvent, 'ledgerEventId' | 'inHorizon' | 'periodIndex'>) => {
    const pIdx = findPeriodIndex(e.eventDate, horizon.periods);
    events.push({
      ledgerEventId: `led_${seq++}`,
      inHorizon: pIdx !== null,
      periodIndex: pIdx,
      ...e
    });
  };

  // 3a. Crop Sales -> REVENUE_RECOGNIZED (Accrual) + Immediate Cash / Receivable Settlement (Cash) + Marketing Outflows
  for (const ps of harvestSales.processedSales) {
    const s = ps.sale;
    const gross = parseBigIntStrict(ps.grossSalesRevenuePaise);
    const imm = parseBigIntStrict(ps.immediateCashReceiptPaise);

    // Revenue recognition on sale date (zero cash impact itself)
    if (gross > 0n) {
      pushEvent({
        eventDate: s.saleDate,
        ledgerScope: 'ACCRUAL_ACTIVITY',
        cashFlowCategory: 'NON_CASH_ACCRUAL',
        subtype: 'REVENUE_RECOGNIZED',
        amountPaise: gross.toString(10),
        signedCashDeltaPaise: '0',
        description: `Recognized sale revenue: ${s.cropName} (${s.quantitySold} ${s.unit}) to ${s.buyerName}`,
        cropCycleId: s.cropCycleId,
        linkedSaleId: s.saleId,
        linkedBatchId: s.fromStoredBatchId || null,
        linkedHarvestEventId: s.harvestEventId || null,
        sourceTransactionType: 'CROP_SALE'
      });
    }

    // Immediate cash receipt
    if (imm > 0n) {
      pushEvent({
        eventDate: s.saleDate,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: 'OPERATING_INFLOW',
        subtype: 'IMMEDIATE_SALE_RECEIPT',
        amountPaise: imm.toString(10),
        signedCashDeltaPaise: imm.toString(10),
        description: `Immediate sale cash receipt: ${s.cropName} from ${s.buyerName}`,
        cropCycleId: s.cropCycleId,
        linkedSaleId: s.saleId,
        linkedBatchId: s.fromStoredBatchId || null,
        sourceTransactionType: 'CROP_SALE_RECEIPT'
      });
    }

    // Actual settlement tranches on buyer receivable (no duplicate revenue recognition!)
    for (const tr of s.settlementTranches || []) {
      const trAmt = parseBigIntStrict(tr.amountPaise);
      if (trAmt > 0n) {
        pushEvent({
          eventDate: tr.settlementDate,
          ledgerScope: 'CASH_FLOW',
          cashFlowCategory: 'OPERATING_INFLOW',
          subtype: 'RECEIVABLE_SETTLEMENT',
          amountPaise: trAmt.toString(10),
          signedCashDeltaPaise: trAmt.toString(10),
          description: `Buyer receivable settlement (${tr.settlementId}) from ${s.buyerName}`,
          cropCycleId: s.cropCycleId,
          linkedSaleId: s.saleId,
          linkedReceivableId: `recv_${s.saleId}`,
          sourceTransactionType: 'RECEIVABLE_SETTLEMENT'
        });
      }
    }

    // Remaining open expected receivable settlement if buyer expectedSettlementDate is specified
    const recv = harvestSales.receivables.find(r => r.linkedSaleId === s.saleId);
    if (recv) {
      const outAmt = parseBigIntStrict(recv.outstandingPaise);
      if (outAmt > 0n && recv.expectedSettlementDate) {
        pushEvent({
          eventDate: recv.expectedSettlementDate,
          ledgerScope: 'CASH_FLOW',
          cashFlowCategory: 'OPERATING_INFLOW',
          subtype: 'RECEIVABLE_SETTLEMENT',
          amountPaise: outAmt.toString(10),
          signedCashDeltaPaise: outAmt.toString(10),
          description: `Scheduled buyer receivable settlement from ${s.buyerName}`,
          cropCycleId: s.cropCycleId,
          linkedSaleId: s.saleId,
          linkedReceivableId: recv.receivableId,
          sourceTransactionType: 'EXPECTED_RECEIVABLE_SETTLEMENT'
        });
      }
    }

    // Itemized Marketing Outflows (posted ONCE as marketing expense + cash outflow, never subtracted twice from revenue)
    const mkt = ps.marketingCosts;
    const addMarketingEvent = (subtype: string, label: string, amtStr: NonNegativePaiseString) => {
      const a = parseBigIntStrict(amtStr);
      if (a <= 0n) return;
      pushEvent({
        eventDate: mkt.paymentDate,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: 'OPERATING_OUTFLOW',
        subtype,
        amountPaise: a.toString(10),
        signedCashDeltaPaise: (-a).toString(10),
        description: `${label} for ${s.cropName} (${s.saleId})`,
        cropCycleId: s.cropCycleId,
        linkedSaleId: s.saleId,
        sourceTransactionType: 'MARKETING_COST'
      });
      pushEvent({
        eventDate: s.saleDate,
        ledgerScope: 'ACCRUAL_ACTIVITY',
        cashFlowCategory: 'NON_CASH_ACCRUAL',
        subtype,
        amountPaise: a.toString(10),
        signedCashDeltaPaise: '0',
        description: `${label} accrual for ${s.cropName} (${s.saleId})`,
        cropCycleId: s.cropCycleId,
        linkedSaleId: s.saleId,
        sourceTransactionType: 'MARKETING_COST'
      });
    };
    addMarketingEvent('MARKETING_TRANSPORTATION', 'Market transport cost', mkt.transportationPaise);
    addMarketingEvent('MARKETING_COMMISSION', 'APMC / buyer commission', mkt.commissionPaise);
    addMarketingEvent('MARKETING_PACKAGING', 'Packaging & bagging', mkt.packagingPaise);
    addMarketingEvent('MARKETING_OTHER', 'Other selling cost', mkt.otherSellingCostsPaise);
  }

  // 3b. Planned CropDisposition revenues ONLY when cropCycleId has NO explicit cropSales
  const saleCycleIds = new Set(cropSales.map(s => s.cropCycleId));
  for (const cycle of cropCycles) {
    if (saleCycleIds.has(cycle.cropCycleId)) continue;
    const disp = cycle.disposition;
    if (disp && disp.expectedSaleQty && disp.expectedSaleQty > 0 && disp.expectedUnitPricePaise) {
      const unitP = parseBigIntStrict(disp.expectedUnitPricePaise);
      const rev = (((BigInt(Math.round(disp.expectedSaleQty * 1000)) * unitP) / 1000n) * BigInt(revPct)) / 100n;
      const evDate = cycle.expectedHarvestEndDate || cycle.expectedHarvestStartDate;
      if (rev > 0n && evDate) {
        pushEvent({
          eventDate: evDate,
          ledgerScope: 'ACCRUAL_ACTIVITY',
          cashFlowCategory: 'NON_CASH_ACCRUAL',
          subtype: 'REVENUE_RECOGNIZED',
          amountPaise: rev.toString(10),
          signedCashDeltaPaise: '0',
          description: `Planned sale recognition: ${cycle.cropName} (${disp.expectedSaleQty} ${disp.unit})`,
          cropCycleId: cycle.cropCycleId,
          sourceTransactionType: 'PLANNED_CROP_DISPOSITION'
        });
        pushEvent({
          eventDate: evDate,
          ledgerScope: 'CASH_FLOW',
          cashFlowCategory: 'OPERATING_INFLOW',
          subtype: 'IMMEDIATE_SALE_RECEIPT',
          amountPaise: rev.toString(10),
          signedCashDeltaPaise: rev.toString(10),
          description: `Planned harvest cash inflow: ${cycle.cropName}`,
          cropCycleId: cycle.cropCycleId,
          sourceTransactionType: 'PLANNED_CROP_DISPOSITION'
        });
      }
    }
  }

  // 3c. Input Purchases & Supplier Credit Payables (Opening inventory generates ZERO new cash purchase!)
  for (const p of inputPurchases) {
    const total = parseBigIntStrict(p.totalCostPaise);
    let upfrontCash = 0n;
    if (p.paymentType === 'CASH') {
      upfrontCash = total;
    } else if (p.paymentType === 'PARTIAL') {
      upfrontCash = parseBigIntStrict(p.downPaymentPaise || '0');
    }

    if (upfrontCash > 0n) {
      pushEvent({
        eventDate: p.purchaseDate,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: 'OPERATING_OUTFLOW',
        subtype: 'INPUT_CASH_PURCHASE',
        amountPaise: upfrontCash.toString(10),
        signedCashDeltaPaise: (-upfrontCash).toString(10),
        description: `Input purchase (${p.paymentType}): ${p.itemName} [${p.batchLotId}] from ${p.supplier}`,
        cropCycleId: null,
        linkedPurchaseId: p.purchaseId,
        linkedLotId: p.batchLotId,
        sourceTransactionType: 'INPUT_PURCHASE'
      });
    }

    const payable = inventory.payables.find(pay => pay.linkedPurchaseId === p.purchaseId);
    if (payable) {
      const settled = parseBigIntStrict(payable.settledAmountPaise);
      const outstanding = parseBigIntStrict(payable.outstandingPaise);

      // CRITICAL ACCOUNTING RULE: Ordinary supplier trade credit settles strictly as OPERATING_OUTFLOW / SUPPLIER_PAYABLE_SETTLEMENT
      if (settled > 0n && p.settledDate) {
        pushEvent({
          eventDate: p.settledDate,
          ledgerScope: 'CASH_FLOW',
          cashFlowCategory: 'OPERATING_OUTFLOW',
          subtype: 'SUPPLIER_PAYABLE_SETTLEMENT',
          amountPaise: settled.toString(10),
          signedCashDeltaPaise: (-settled).toString(10),
          description: `Supplier trade payable settled: ${p.supplier} (${p.purchaseId})`,
          cropCycleId: null,
          linkedPurchaseId: p.purchaseId,
          linkedPayableId: payable.payableId,
          sourceTransactionType: 'SUPPLIER_PAYABLE_SETTLEMENT'
        });
      }
      if (outstanding > 0n && payable.dueDate) {
        pushEvent({
          eventDate: payable.dueDate,
          ledgerScope: 'CASH_FLOW',
          cashFlowCategory: 'OPERATING_OUTFLOW',
          subtype: 'SUPPLIER_PAYABLE_SETTLEMENT',
          amountPaise: outstanding.toString(10),
          signedCashDeltaPaise: (-outstanding).toString(10),
          description: `Scheduled supplier payable settlement due: ${p.supplier} (${p.purchaseId})`,
          cropCycleId: null,
          linkedPurchaseId: p.purchaseId,
          linkedPayableId: payable.payableId,
          sourceTransactionType: 'SUPPLIER_PAYABLE_DUE'
        });
      }
    }
  }

  // 3d. Input Consumption & Write-offs (Accrual only — NO duplicate cash outflow!)
  for (const alloc of inventory.allocations) {
    const cost = parseBigIntStrict(alloc.allocatedCostPaise);
    if (cost <= 0n) continue;
    pushEvent({
      eventDate: alloc.consumptionDate,
      ledgerScope: 'ACCRUAL_ACTIVITY',
      cashFlowCategory: 'NON_CASH_ACCRUAL',
      subtype: 'INPUT_CONSUMPTION_EXPENSE',
      amountPaise: cost.toString(10),
      signedCashDeltaPaise: '0',
      description: `Moving weighted-avg input consumption (${alloc.itemId} / FEFO lot ${alloc.batchLotId})`,
      cropCycleId: alloc.cropCycleId,
      linkedLotId: alloc.batchLotId,
      sourceTransactionType: 'INPUT_CONSUMPTION'
    });
  }

  for (const wo of inventory.writeOffs) {
    const val = parseBigIntStrict(wo.writeOffValuePaise);
    if (val <= 0n) continue;
    pushEvent({
      eventDate: wo.writeOffDate,
      ledgerScope: 'ACCRUAL_ACTIVITY',
      cashFlowCategory: 'NON_CASH_ACCRUAL',
      subtype: `INVENTORY_WRITE_OFF_${wo.reason}`,
      amountPaise: val.toString(10),
      signedCashDeltaPaise: '0',
      description: `Inventory write-off (${wo.reason}): ${wo.itemId} [${wo.batchLotId}]`,
      cropCycleId: null,
      linkedLotId: wo.batchLotId,
      linkedWriteOffId: wo.writeOffId,
      sourceTransactionType: 'INVENTORY_WRITE_OFF'
    });
  }

  // 3e. Direct Expenses (Cash + Accrual when operating)
  for (const exp of directExpenses) {
    const amt = (parseBigIntStrict(exp.amountPaise) * BigInt(costPct)) / 100n;
    if (amt <= 0n) continue;
    const payDt = exp.paymentDate || exp.expenseDate;
    let cfCat: CashFlowCategory = 'OPERATING_OUTFLOW';
    if (exp.category === 'CAPITAL_INVESTMENT') cfCat = 'INVESTING_CASH';
    else if (exp.category === 'LOAN_REPAYMENT') cfCat = 'FINANCING_CASH';
    else if (exp.category === 'HOUSEHOLD_WITHDRAWAL') cfCat = 'HOUSEHOLD_CASH';

    pushEvent({
      eventDate: payDt,
      ledgerScope: 'CASH_FLOW',
      cashFlowCategory: cfCat,
      subtype: exp.category,
      amountPaise: amt.toString(10),
      signedCashDeltaPaise: (-amt).toString(10),
      description: exp.description,
      cropCycleId: exp.cropCycleId || null,
      linkedLotId: exp.batchLotId || null,
      sourceTransactionType: 'DIRECT_EXPENSE'
    });

    if (cfCat === 'OPERATING_OUTFLOW') {
      pushEvent({
        eventDate: exp.expenseDate,
        ledgerScope: 'ACCRUAL_ACTIVITY',
        cashFlowCategory: 'NON_CASH_ACCRUAL',
        subtype: exp.category,
        amountPaise: amt.toString(10),
        signedCashDeltaPaise: '0',
        description: `${exp.description} (accrual)`,
        cropCycleId: exp.cropCycleId || null,
        sourceTransactionType: 'DIRECT_EXPENSE'
      });
    }
  }

  // 3f. Allocated Depreciation (Accrual / Crop-Cycle Economics only — zero cash impact)
  for (const dep of equipmentDepreciations) {
    const amt = parseBigIntStrict(dep.depreciationAmountPaise);
    if (amt <= 0n) continue;
    pushEvent({
      eventDate: dep.periodDate,
      ledgerScope: 'ACCRUAL_ACTIVITY',
      cashFlowCategory: 'NON_CASH_ACCRUAL',
      subtype: 'EQUIPMENT_DEPRECIATION',
      amountPaise: amt.toString(10),
      signedCashDeltaPaise: '0',
      description: `Equipment depreciation allocation (${dep.assetName})`,
      cropCycleId: dep.cropCycleId,
      sourceTransactionType: 'EQUIPMENT_DEPRECIATION'
    });
  }

  // 3g. Enterprise Activities (DAIRY, LIVESTOCK, OFF_FARM_INCOME, FARM_OPERATING_EXPENSE, CAPEX, HOUSEHOLD)
  for (const act of activities) {
    if (act.type === 'CROP') {
      // Handled via cropCycle disposition / sales if unlinked, except explicit activity-level CROP outflow when present
      if (act.expectedOutflowPaise) {
        const out = (parseBigIntStrict(act.expectedOutflowPaise) * BigInt(costPct)) / 100n;
        if (out > 0n) {
          const cid = act.cropCycleId || `cycle_${act.id}`;
          pushEvent({
            eventDate: act.startDate,
            ledgerScope: 'CASH_FLOW',
            cashFlowCategory: 'OPERATING_OUTFLOW',
            subtype: 'CROP_ACTIVITY_OUTFLOW',
            amountPaise: out.toString(10),
            signedCashDeltaPaise: (-out).toString(10),
            description: `${act.name} direct planned outlay`,
            cropCycleId: cid,
            linkedActivityId: act.id,
            sourceTransactionType: 'PLAN_ACTIVITY'
          });
          pushEvent({
            eventDate: act.startDate,
            ledgerScope: 'ACCRUAL_ACTIVITY',
            cashFlowCategory: 'NON_CASH_ACCRUAL',
            subtype: 'CROP_ACTIVITY_OUTFLOW',
            amountPaise: out.toString(10),
            signedCashDeltaPaise: '0',
            description: `${act.name} direct planned cost`,
            cropCycleId: cid,
            linkedActivityId: act.id,
            sourceTransactionType: 'PLAN_ACTIVITY'
          });
        }
      }
      if (act.expectedInflowPaise && !saleCycleIds.has(act.cropCycleId || `cycle_${act.id}`)) {
        const cid = act.cropCycleId || `cycle_${act.id}`;
        const hasDisposition = cropCycles.find(c => c.cropCycleId === cid)?.disposition?.expectedSaleQty;
        if (!hasDisposition) {
          const inf = (parseBigIntStrict(act.expectedInflowPaise) * BigInt(revPct)) / 100n;
          const evDt = act.harvestDate || act.endDate || act.startDate;
          if (inf > 0n) {
            pushEvent({
              eventDate: evDt,
              ledgerScope: 'CASH_FLOW',
              cashFlowCategory: 'OPERATING_INFLOW',
              subtype: 'CROP_ACTIVITY_INFLOW',
              amountPaise: inf.toString(10),
              signedCashDeltaPaise: inf.toString(10),
              description: `${act.name} expected crop receipt`,
              cropCycleId: cid,
              linkedActivityId: act.id,
              sourceTransactionType: 'PLAN_ACTIVITY'
            });
            pushEvent({
              eventDate: evDt,
              ledgerScope: 'ACCRUAL_ACTIVITY',
              cashFlowCategory: 'NON_CASH_ACCRUAL',
              subtype: 'REVENUE_RECOGNIZED',
              amountPaise: inf.toString(10),
              signedCashDeltaPaise: '0',
              description: `${act.name} planned crop revenue`,
              cropCycleId: cid,
              linkedActivityId: act.id,
              sourceTransactionType: 'PLAN_ACTIVITY'
            });
          }
        }
      }
      continue;
    }

    const baseInflow = act.expectedInflowPaise
      ? (parseBigIntStrict(act.expectedInflowPaise) * BigInt(revPct)) / 100n
      : 0n;
    const baseOutflow = act.expectedOutflowPaise
      ? (parseBigIntStrict(act.expectedOutflowPaise) * BigInt(costPct)) / 100n
      : 0n;

    const inflowDates: string[] = [];
    const outflowDates: string[] = [];
    if (act.recurrence === 'MONTHLY') {
      for (const p of horizon.periods) {
        if (p.exclusiveEndDate <= act.startDate) continue;
        if (act.endDate && p.startDate > act.endDate) continue;
        const evDt = act.startDate >= p.startDate ? act.startDate : p.startDate;
        inflowDates.push(evDt);
        outflowDates.push(evDt);
      }
    } else {
      if (baseInflow > 0n) inflowDates.push(act.harvestDate || act.endDate || act.startDate);
      if (baseOutflow > 0n) outflowDates.push(act.startDate);
    }

    for (const d of inflowDates) {
      if (baseInflow <= 0n) break;
      pushEvent({
        eventDate: d,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: 'OPERATING_INFLOW',
        subtype: `${act.type}_INFLOW`,
        amountPaise: baseInflow.toString(10),
        signedCashDeltaPaise: baseInflow.toString(10),
        description: `${act.name} cash inflow`,
        cropCycleId: null,
        linkedActivityId: act.id,
        sourceTransactionType: 'PLAN_ACTIVITY'
      });
      pushEvent({
        eventDate: d,
        ledgerScope: 'ACCRUAL_ACTIVITY',
        cashFlowCategory: 'NON_CASH_ACCRUAL',
        subtype: 'REVENUE_RECOGNIZED',
        amountPaise: baseInflow.toString(10),
        signedCashDeltaPaise: '0',
        description: `${act.name} revenue`,
        cropCycleId: null,
        linkedActivityId: act.id,
        sourceTransactionType: 'PLAN_ACTIVITY'
      });
    }

    let outCat: CashFlowCategory = 'OPERATING_OUTFLOW';
    if (act.type === 'CAPITAL_INVESTMENT' || act.type === 'EQUIPMENT') outCat = 'INVESTING_CASH';
    else if (act.type === 'HOUSEHOLD_WITHDRAWAL') outCat = 'HOUSEHOLD_CASH';

    for (const d of outflowDates) {
      if (baseOutflow <= 0n) break;
      pushEvent({
        eventDate: d,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: outCat,
        subtype: `${act.type}_OUTFLOW`,
        amountPaise: baseOutflow.toString(10),
        signedCashDeltaPaise: (-baseOutflow).toString(10),
        description: `${act.name} cash outflow`,
        cropCycleId: null,
        linkedActivityId: act.id,
        sourceTransactionType: 'PLAN_ACTIVITY'
      });
      if (outCat === 'OPERATING_OUTFLOW') {
        pushEvent({
          eventDate: d,
          ledgerScope: 'ACCRUAL_ACTIVITY',
          cashFlowCategory: 'NON_CASH_ACCRUAL',
          subtype: `${act.type}_EXPENSE`,
          amountPaise: baseOutflow.toString(10),
          signedCashDeltaPaise: '0',
          description: `${act.name} operating cost`,
          cropCycleId: null,
          linkedActivityId: act.id,
          sourceTransactionType: 'PLAN_ACTIVITY'
        });
      }
    }
  }

  // Compute baseline period summaries FIRST (so Scenario A/C size dynamically against actual worst deficit)
  const kccRule = resolveRbiKccRuleVersion(
    request.kccBankCategory || request.farmProfile.bankCategory || 'COMMERCIAL_BANK',
    request.kccCustomTerms?.sanctionOrRenewalDate || request.farmProfile.sanctionOrRenewalDate || asOfDate
  );

  // Compute baseline worst period net cash before financing scenario overlays
  const preOverlayPeriodNets = Array.from({ length: 12 }, () => 0n);
  for (const ev of events) {
    if (ev.inHorizon && ev.periodIndex !== null && ev.ledgerScope === 'CASH_FLOW') {
      preOverlayPeriodNets[ev.periodIndex] += parseBigIntStrict(ev.signedCashDeltaPaise);
    }
  }
  let baseWorstIdx = 0;
  let baseWorstNet = preOverlayPeriodNets[0];
  for (let i = 1; i < 12; i++) {
    if (preOverlayPeriodNets[i] < baseWorstNet) {
      baseWorstNet = preOverlayPeriodNets[i];
      baseWorstIdx = i;
    }
  }
  const baseDeficitMag = baseWorstNet < 0n ? -baseWorstNet : 0n;

  // Apply Scenario A (KCC) or Scenario C (Dairy Co-operative Advance) if selected
  if (request.appliedScenarioId === 'scenario_a') {
    const customLim = request.kccCustomTerms?.sanctionedLimitPaise
      ? parseBigIntStrict(request.kccCustomTerms.sanctionedLimitPaise)
      : parseBigIntStrict(kccRule.collateralFreeLimitPaise);
    const drawAmt =
      baseDeficitMag > 0n
        ? baseDeficitMag <= customLim
          ? baseDeficitMag
          : customLim
        : 1500000n <= customLim
          ? 1500000n
          : customLim;
    const ratePct = request.kccCustomTerms?.interestRatePct ?? kccRule.effectivePromptRatePct;
    const drawDate = request.kccCustomTerms?.sanctionOrRenewalDate || horizon.periods[baseWorstIdx].startDate;
    const repayDate =
      request.kccCustomTerms?.repaymentDate ||
      horizon.periods[Math.min(11, baseWorstIdx + 4)].startDate;
    // 4-month interest scaled in integer paise: draw * (ratePct*100 bps) / 10000 * 4/12
    const bps = BigInt(Math.round(ratePct * 100));
    const interest = (drawAmt * bps) / 30_000n;

    pushEvent({
      eventDate: drawDate,
      ledgerScope: 'CASH_FLOW',
      cashFlowCategory: 'FINANCING_CASH',
      subtype: 'KCC_DRAWDOWN',
      amountPaise: drawAmt.toString(10),
      signedCashDeltaPaise: drawAmt.toString(10),
      description: `Scenario A: ${kccRule.versionLabel} KCC working-capital drawdown`,
      cropCycleId: null, // Strictly excluded from crop-cycle margin!
      linkedLoanId: 'kcc_scenario_a',
      sourceTransactionType: 'SCENARIO_A_KCC'
    });
    pushEvent({
      eventDate: repayDate,
      ledgerScope: 'CASH_FLOW',
      cashFlowCategory: 'FINANCING_CASH',
      subtype: 'KCC_REPAYMENT',
      amountPaise: (drawAmt + interest).toString(10),
      signedCashDeltaPaise: (-(drawAmt + interest)).toString(10),
      description: `Scenario A: KCC principal + pro-rated interest (${ratePct}% p.a.)`,
      cropCycleId: null,
      linkedLoanId: 'kcc_scenario_a',
      sourceTransactionType: 'SCENARIO_A_KCC'
    });
  } else if (request.appliedScenarioId === 'scenario_c') {
    const advanceAmt = baseDeficitMag > 0n && baseDeficitMag < 1200000n ? baseDeficitMag : 1200000n;
    const drawDate = horizon.periods[baseWorstIdx].startDate;
    pushEvent({
      eventDate: drawDate,
      ledgerScope: 'CASH_FLOW',
      cashFlowCategory: 'FINANCING_CASH',
      subtype: 'DAIRY_COOP_ADVANCE',
      amountPaise: advanceAmt.toString(10),
      signedCashDeltaPaise: advanceAmt.toString(10),
      description: 'Scenario C: Dairy Co-operative Society 0% advance',
      cropCycleId: null,
      linkedLoanId: 'dairy_advance_c',
      sourceTransactionType: 'SCENARIO_C_DAIRY'
    });
    const inst = advanceAmt / 4n;
    let paid = 0n;
    for (let k = 1; k <= 4; k++) {
      const idx = Math.min(11, baseWorstIdx + k);
      const amt = k === 4 ? advanceAmt - paid : inst;
      paid += amt;
      pushEvent({
        eventDate: horizon.periods[idx].startDate,
        ledgerScope: 'CASH_FLOW',
        cashFlowCategory: 'FINANCING_CASH',
        subtype: 'DAIRY_COOP_DEDUCTION',
        amountPaise: amt.toString(10),
        signedCashDeltaPaise: (-amt).toString(10),
        description: `Scenario C: Dairy co-op milk-bill deduction (${k}/4)`,
        cropCycleId: null,
        linkedLoanId: 'dairy_advance_c',
        sourceTransactionType: 'SCENARIO_C_DAIRY'
      });
    }
  }
  void scenarioEvents;

  // 4. Aggregate 12 Period Cash-Flow & Accrual Summaries
  const hasOpeningCash =
    request.farmProfile.openingCashBalancePaise !== undefined &&
    request.farmProfile.openingCashBalancePaise !== null;
  let runningCash: bigint | null = hasOpeningCash
    ? parseBigIntStrict(request.farmProfile.openingCashBalancePaise!, 'openingCashBalancePaise')
    : null;
  const initialOpeningCashStr = runningCash !== null ? runningCash.toString(10) : null;

  const periodCashFlows: PeriodCashFlowSummary[] = [];
  const periodAccruals: PeriodAccrualSummary[] = [];

  let totalOpIn = 0n;
  let totalOpOut = 0n;
  let totalInvesting = 0n;
  let totalFinancing = 0n;
  let totalHousehold = 0n;
  let totalNetMove = 0n;

  let totalAccRev = 0n;
  let totalAccInput = 0n;
  let totalAccDirect = 0n;
  let totalAccWo = 0n;
  let totalAccDep = 0n;

  let worstKey: string | null = null;
  let worstLabel: string | null = null;
  let worstNetCash: bigint | null = null;

  for (let i = 0; i < 12; i++) {
    const p = horizon.periods[i];
    const pEvents = events.filter(e => e.inHorizon && e.periodIndex === i);

    let immSales = 0n;
    let recvSettle = 0n;
    let otherOpIn = 0n;
    let cashPurch = 0n;
    let paySettle = 0n;
    let dirCashOut = 0n;
    let mktCashOut = 0n;
    let invCash = 0n;
    let finCash = 0n;
    let hhCash = 0n;

    let accRev = 0n;
    let accInput = 0n;
    let accLabHarv = 0n;
    let accMkt = 0n;
    let accWo = 0n;
    let accDep = 0n;

    const cfTraceIds: string[] = [];
    const accTraceIds: string[] = [];

    for (const ev of pEvents) {
      const amt = parseBigIntStrict(ev.amountPaise);
      const signed = parseBigIntStrict(ev.signedCashDeltaPaise);

      if (ev.ledgerScope === 'CASH_FLOW') {
        cfTraceIds.push(ev.ledgerEventId);
        if (ev.cashFlowCategory === 'OPERATING_INFLOW') {
          if (ev.subtype === 'IMMEDIATE_SALE_RECEIPT') immSales += amt;
          else if (ev.subtype === 'RECEIVABLE_SETTLEMENT') recvSettle += amt;
          else otherOpIn += amt;
        } else if (ev.cashFlowCategory === 'OPERATING_OUTFLOW') {
          if (ev.subtype === 'INPUT_CASH_PURCHASE') cashPurch += amt;
          else if (ev.subtype === 'SUPPLIER_PAYABLE_SETTLEMENT') paySettle += amt;
          else if (ev.subtype.startsWith('MARKETING_')) mktCashOut += amt;
          else dirCashOut += amt;
        } else if (ev.cashFlowCategory === 'INVESTING_CASH') {
          invCash += signed;
        } else if (ev.cashFlowCategory === 'FINANCING_CASH') {
          finCash += signed;
        } else if (ev.cashFlowCategory === 'HOUSEHOLD_CASH') {
          hhCash += signed;
        }
      } else if (ev.ledgerScope === 'ACCRUAL_ACTIVITY') {
        accTraceIds.push(ev.ledgerEventId);
        if (ev.subtype === 'REVENUE_RECOGNIZED') accRev += amt;
        else if (ev.subtype === 'INPUT_CONSUMPTION_EXPENSE') accInput += amt;
        else if (ev.subtype.startsWith('INVENTORY_WRITE_OFF_')) accWo += amt;
        else if (ev.subtype === 'EQUIPMENT_DEPRECIATION') accDep += amt;
        else if (ev.subtype.startsWith('MARKETING_')) accMkt += amt;
        else accLabHarv += amt;
      }
    }

    const opIn = immSales + recvSettle + otherOpIn;
    const opOut = cashPurch + paySettle + dirCashOut + mktCashOut;
    const opNet = opIn - opOut;
    const totalMove = opNet + invCash + finCash + hhCash;

    totalOpIn += opIn;
    totalOpOut += opOut;
    totalInvesting += invCash;
    totalFinancing += finCash;
    totalHousehold += hhCash;
    totalNetMove += totalMove;

    const openStr = runningCash !== null ? runningCash.toString(10) : null;
    if (runningCash !== null) {
      runningCash += totalMove;
    }
    const closeStr = runningCash !== null ? runningCash.toString(10) : null;

    if (worstNetCash === null || totalMove < worstNetCash) {
      worstNetCash = totalMove;
      worstKey = p.key;
      worstLabel = p.label;
    }

    periodCashFlows.push({
      index: i,
      key: p.key,
      label: p.label,
      shortTag: p.shortTag,
      startDate: p.startDate,
      exclusiveEndDate: p.exclusiveEndDate,
      immediateSalesReceiptsPaise: immSales.toString(10),
      receivableSettlementReceiptsPaise: recvSettle.toString(10),
      otherOperatingInflowsPaise: otherOpIn.toString(10),
      operatingInflowsPaise: opIn.toString(10),
      cashPurchaseOutflowsPaise: cashPurch.toString(10),
      payableSettlementOutflowsPaise: paySettle.toString(10),
      directCashOperatingOutflowsPaise: dirCashOut.toString(10),
      marketingCashOutflowsPaise: mktCashOut.toString(10),
      operatingOutflowsPaise: opOut.toString(10),
      operatingNetCashFlowPaise: opNet.toString(10),
      investingCashFlowPaise: invCash.toString(10),
      financingCashFlowPaise: finCash.toString(10),
      householdCashFlowPaise: hhCash.toString(10),
      totalCashMovementPaise: totalMove.toString(10),
      openingCashPaise: openStr,
      closingCashPaise: closeStr,
      traceEventIds: cfTraceIds
    });

    const accExpTotal = accInput + accLabHarv + accMkt + accWo + accDep;
    const accNet = accRev - accExpTotal;
    totalAccRev += accRev;
    totalAccInput += accInput;
    totalAccDirect += accLabHarv + accMkt;
    totalAccWo += accWo;
    totalAccDep += accDep;

    const seasonalNote =
      accRev === 0n && accExpTotal > 0n
        ? 'Planting / cultivation expenditure period with no harvest revenue yet — evaluate profitability via Crop-Cycle Profitability rather than single-month net accrual.'
        : null;

    periodAccruals.push({
      index: i,
      key: p.key,
      label: p.label,
      startDate: p.startDate,
      exclusiveEndDate: p.exclusiveEndDate,
      recognizedRevenuePaise: accRev.toString(10),
      inputConsumptionExpensePaise: accInput.toString(10),
      directLabourAndHarvestExpensePaise: accLabHarv.toString(10),
      itemizedMarketingExpensePaise: accMkt.toString(10),
      writeOffExpensePaise: accWo.toString(10),
      depreciationExpensePaise: accDep.toString(10),
      netAccrualOperatingActivityPaise: accNet.toString(10),
      seasonalTimingNote: seasonalNote,
      traceEventIds: accTraceIds
    });
  }

  // 5. Compute Separate Crop-Cycle Profitability
  const cycleResults = computeCropCycleProfitability({
    horizonStartDate: horizon.startDate,
    horizonExclusiveEndDate: horizon.exclusiveEndDate,
    revenueMultiplierPct: revPct,
    costMultiplierPct: costPct,
    cropCycles,
    activities,
    directExpenses,
    equipmentDepreciations,
    inventoryAllocations: inventory.allocations,
    harvestEvents,
    harvestAndSales: harvestSales,
    reconciledEvents: events
  });

  // 6. Post-Horizon Commitments
  const postHorizonEvents = events.filter(e => e.eventDate >= horizon.exclusiveEndDate);
  let postCashIn = 0n;
  let postCashOut = 0n;
  let postAccRev = 0n;
  let postAccCost = 0n;
  for (const ev of postHorizonEvents) {
    const amt = parseBigIntStrict(ev.amountPaise);
    const signed = parseBigIntStrict(ev.signedCashDeltaPaise);
    if (ev.ledgerScope === 'CASH_FLOW') {
      if (signed > 0n) postCashIn += signed;
      else if (signed < 0n) postCashOut += -signed;
    } else if (ev.ledgerScope === 'ACCRUAL_ACTIVITY') {
      if (ev.subtype === 'REVENUE_RECOGNIZED') postAccRev += amt;
      else postAccCost += amt;
    }
  }

  // 7. Completeness, Missing Inputs & Liquidity Status
  const missingInputs: string[] = [];
  const dataQualityWarnings: string[] = [];

  const isEmptyFarm =
    cropCycles.length === 0 &&
    activities.length === 0 &&
    directExpenses.length === 0 &&
    inputPurchases.length === 0 &&
    harvestEvents.length === 0 &&
    cropSales.length === 0;

  if (isEmptyFarm) {
    missingInputs.push('No crop cycles, livestock/dairy enterprises, purchases, or expenses recorded yet.');
  }
  if (!hasOpeningCash) {
    missingInputs.push('Opening cash balance (optional; closing cash balance & exact deficit reserve remain UNAVAILABLE until provided).');
  }
  for (const c of cycleResults) {
    for (const mi of c.missingInputs) missingInputs.push(mi);
  }
  for (const r of harvestSales.receivables) {
    if (r.status !== 'SETTLED' && !r.expectedSettlementDate) {
      missingInputs.push(`Expected settlement date for buyer receivable '${r.buyerName}' (${r.linkedSaleId})`);
    }
  }
  if (harvestSales.anyValuationUnavailable) {
    missingInputs.push('Estimated market valuation per unit for stored unsold produce (physical quantity tracked accurately; valuation marked UNAVAILABLE).');
  }

  let completeness: CompletenessStatus;
  if (isEmptyFarm) {
    completeness = 'INSUFFICIENT_DATA';
  } else if (
    missingInputs.length > 0 ||
    cycleResults.some(c => c.completeness !== 'COMPLETE')
  ) {
    completeness = 'PARTIAL';
  } else {
    completeness = 'COMPLETE';
  }

  const locationResolution = resolveLocationProvenance(
    request.farmProfile.district,
    request.farmProfile.taluk
  );
  if (locationResolution.verificationWarning) {
    dataQualityWarnings.push(locationResolution.verificationWarning);
  }
  for (const alert of inventory.unsafeBatchAlerts) {
    dataQualityWarnings.push(alert.reason);
  }
  for (const sh of inventory.stockShortages) {
    dataQualityWarnings.push(sh.message);
  }

  // Liquidity gap evaluation: strictly UNKNOWN when opening cash is null!
  let liquidityGapStatus: 'SURPLUS' | 'DEFICIT' | 'UNKNOWN' = 'UNKNOWN';
  let liquidityGapPaise: NonNegativePaiseString | null = null;
  if (hasOpeningCash) {
    const reserve = request.farmProfile.minimumReservePaise
      ? parseBigIntStrict(request.farmProfile.minimumReservePaise)
      : 0n;
    let lowestClose = parseBigIntStrict(periodCashFlows[0].closingCashPaise!);
    for (const pcf of periodCashFlows) {
      const c = parseBigIntStrict(pcf.closingCashPaise!);
      if (c < lowestClose) lowestClose = c;
    }
    if (lowestClose < reserve) {
      liquidityGapStatus = 'DEFICIT';
      liquidityGapPaise = (reserve - lowestClose).toString(10);
    } else {
      liquidityGapStatus = 'SURPLUS';
      liquidityGapPaise = '0';
    }
  } else if (worstNetCash !== null && worstNetCash < 0n) {
    dataQualityWarnings.push(
      `Period '${worstLabel}' shows negative net cash movement of -₹${((-worstNetCash) / 100n).toString(10)}; total liquidity shortage cannot be computed without opening cash.`
    );
  }

  // 8. Resource Feasibility Checks
  const totalParcelAcres = (request.landParcels || []).reduce((s, p) => s + p.acres, 0);
  const totalActiveCycleAcres = cropCycles.reduce((s, c) => s + (c.acres || 0), 0);
  const landStatus: FeasibilityStatus =
    (request.landParcels || []).length === 0
      ? cropCycles.length > 0
        ? 'UNKNOWN'
        : 'UNKNOWN'
      : totalActiveCycleAcres > totalParcelAcres
        ? 'BLOCKED'
        : 'PASS';

  const waterCap = request.farmProfile.waterCapacityLitresPerDay;
  const peakWaterDemand = activities.reduce((m, a) => Math.max(m, a.waterDemandLitresPerDay || 0), 0);
  const waterStatus: FeasibilityStatus =
    waterCap == null ? 'UNKNOWN' : peakWaterDemand > waterCap ? 'BLOCKED' : peakWaterDemand > waterCap * 0.85 ? 'WARNING' : 'PASS';

  const labourCap = request.farmProfile.familyLabourPersonDaysPerMonth;
  const peakLabourDemand = activities.reduce((m, a) => Math.max(m, a.labourPersonDays || 0), 0);
  const labourStatus: FeasibilityStatus =
    labourCap == null ? 'UNKNOWN' : peakLabourDemand > labourCap ? 'WARNING' : 'PASS';

  const calendarStatus: FeasibilityStatus =
    locationResolution.zoneResolutionStatus === 'UNCERTAIN_NEEDS_TALUK'
      ? 'UNKNOWN'
      : locationResolution.zoneResolutionStatus === 'RESOLVED_HISTORICAL_ONLY'
        ? 'WARNING'
        : locationResolution.zoneResolutionStatus === 'RESOLVED_VERIFIED'
          ? 'PASS'
          : 'UNKNOWN';

  const capitalStatus: FeasibilityStatus =
    liquidityGapStatus === 'UNKNOWN' ? 'UNKNOWN' : liquidityGapStatus === 'DEFICIT' ? 'WARNING' : 'PASS';

  const allStatuses = [landStatus, waterStatus, labourStatus, calendarStatus, capitalStatus];
  const overallFeasibility: FeasibilityStatus = allStatuses.includes('BLOCKED')
    ? 'BLOCKED'
    : allStatuses.includes('WARNING')
      ? 'WARNING'
      : allStatuses.every(s => s === 'UNKNOWN')
        ? 'UNKNOWN'
        : 'PASS';

  const feasibility: FeasibilityCheckResult = {
    land: {
      status: landStatus,
      details:
        landStatus === 'UNKNOWN'
          ? ['Land parcel sizes not fully configured.']
          : [`Mapped parcels: ${totalParcelAcres.toFixed(2)} ac; scheduled cycles: ${totalActiveCycleAcres.toFixed(2)} ac.`]
    },
    water: {
      status: waterStatus,
      details:
        waterStatus === 'UNKNOWN'
          ? ['Daily water capacity (L/day) not specified.']
          : [`Peak daily demand ${peakWaterDemand} L vs capacity ${waterCap} L/day.`]
    },
    labour: {
      status: labourStatus,
      details:
        labourStatus === 'UNKNOWN'
          ? ['Family labour capacity (person-days/month) not specified.']
          : [`Peak monthly demand ${peakLabourDemand} person-days vs family capacity ${labourCap}.`]
    },
    calendar: {
      status: calendarStatus,
      details: [locationResolution.verificationWarning || 'Taluk calendar provenance verified.']
    },
    capital: {
      status: capitalStatus,
      details:
        capitalStatus === 'UNKNOWN'
          ? ['Opening cash balance missing; capital feasibility requires opening reserve.']
          : capitalStatus === 'WARNING'
            ? [`Projected cash dips ₹${(parseBigIntStrict(liquidityGapPaise || '0') / 100n).toString(10)} below reserve.`]
            : ['Projected closing cash stays above configured minimum reserve.']
    },
    overall: overallFeasibility
  };

  // 9. Scenarios A / B / C (Strictly 3 unified IDs matching Web & Android)
  const effectiveShortfall =
    liquidityGapPaise !== null
      ? parseBigIntStrict(liquidityGapPaise)
      : worstNetCash !== null && worstNetCash < 0n
        ? -worstNetCash
        : 1500000n;
  const kccLimit = request.kccCustomTerms?.sanctionedLimitPaise
    ? parseBigIntStrict(request.kccCustomTerms.sanctionedLimitPaise)
    : parseBigIntStrict(kccRule.collateralFreeLimitPaise);
  const kccDraw = effectiveShortfall <= kccLimit ? effectiveShortfall : kccLimit;

  const scenarios: ScenarioPreviewCard[] = [
    {
      id: 'scenario_a',
      badge: 'A',
      titleEn: 'Kisan Credit Card (KCC) Working Capital',
      titleKn: 'ಕಿಸಾನ್ ಕ್ರೆಡಿಟ್ ಕಾರ್ಡ್ (ಕೆ.ಸಿ.ಸಿ) ದುಡಿಯುವ ಬಂಡವಾಳ',
      descriptionEn: `Working-capital drawdown under ${kccRule.versionLabel} (${kccRule.effectivePromptRatePct}% prompt repayment rate). Excluded from crop-cycle profitability.`,
      descriptionKn: `${kccRule.versionLabel} ಅಡಿಯಲ್ಲಿ ಕೆಸಿಸಿ ದುಡಿಯುವ ಬಂಡವಾಳ (ಶೇ ${kccRule.effectivePromptRatePct} ಬಡ್ಡಿ). ಬೆಳೆ ಆವರ್ತ ಲಾಭದ ಲೆಕ್ಕದಿಂದ ಪ್ರತ್ಯೇಕವಾಗಿದೆ.`,
      indicativeOnly: !Boolean(request.kccCustomTerms?.sanctionedLimitPaise),
      regulatoryVersionLabel: kccRule.versionLabel,
      capitalRequiredOrAdvancePaise: kccDraw.toString(10),
      worstPeriodCashDeltaPaise: kccDraw.toString(10),
      cropCycleMarginDeltaPaise: '0',
      solvesLiquidityGap: kccDraw >= effectiveShortfall,
      caveats: [
        request.kccCustomTerms?.sanctionedLimitPaise
          ? 'Calculated using your entered KCC sanction terms.'
          : 'Indicative RBI benchmark — confirm actual sanction limit & renewal date with your bank.'
      ]
    },
    {
      id: 'scenario_b',
      badge: 'B',
      titleEn: 'Intercropping (Short-Duration Vegetable / Pulse)',
      titleKn: 'ಅಂತರಬೆಳೆ (ಅಲ್ಪಾವಧಿ ತರಕಾರಿ / ದ್ವಿದಳ ಧಾನ್ಯ)',
      descriptionEn: 'Add 65-day Tomato/Pulse furrow intercrop (₹3,200 seed outlay; illustrative ₹18,400 gross sales) to bridge mid-season cash gaps.',
      descriptionKn: 'ಮಧ್ಯಂತರ ನಗದು ಕೊರತೆಯನ್ನು ನೀಗಿಸಲು 65 ದಿನಗಳ ಟೊಮ್ಯಾಟೋ/ದ್ವಿದಳ ಅಂತರಬೆಳೆ ಯೋಜನೆ (₹3,200 ವೆಚ್ಚ).',
      indicativeOnly: true,
      regulatoryVersionLabel: 'UAS Dharwad Intercrop Estimate',
      capitalRequiredOrAdvancePaise: '320000',
      worstPeriodCashDeltaPaise: '-320000',
      cropCycleMarginDeltaPaise: '1520000',
      solvesLiquidityGap: effectiveShortfall <= 1520000n,
      caveats: ['Indicative yield/price assumption — edit parcel area and expected APMC price after applying.']
    },
    {
      id: 'scenario_c',
      badge: 'C',
      titleEn: 'Dairy Co-operative Advance',
      titleKn: 'ಹಾಲು ಒಕ್ಕೂಟದ ಮುಂಗಡ ಹಣ',
      descriptionEn: '0% interest dairy society advance against regular milk pours repaid over 4 periods; cash-flow bridge only (zero effect on crop margin).',
      descriptionKn: 'ನಿತ್ಯದ ಹಾಲು ಪೂರೈಕೆಯ ಮೇಲೆ ಶೂನ್ಯ ಬಡ್ಡಿ ಮುಂಗಡ; 4 ಅವಧಿಗಳಲ್ಲಿ ಕಡಿತಗೊಳ್ಳುತ್ತದೆ.',
      indicativeOnly: true,
      regulatoryVersionLabel: 'Milk Co-operative Society Advance Model',
      capitalRequiredOrAdvancePaise: (effectiveShortfall < 1200000n ? effectiveShortfall : 1200000n).toString(10),
      worstPeriodCashDeltaPaise: (effectiveShortfall < 1200000n ? effectiveShortfall : 1200000n).toString(10),
      cropCycleMarginDeltaPaise: '0',
      solvesLiquidityGap: effectiveShortfall <= 1200000n,
      caveats: ['Requires active dairy pour membership with Haveri / local Milk Union.']
    }
  ];

  // 10. Sensitivity Analysis (Conservative / Base / Optimistic)
  const sensitivityAnalysis: CanonicalFarmPlanResponse['sensitivityAnalysis'] = [];
  if (options?.includeSensitivityAndScenarios !== false) {
    for (const m of ['CONSERVATIVE', 'BASE', 'OPTIMISTIC'] as ForecastMode[]) {
      if (m === forecastMode) {
        sensitivityAnalysis.push({
          mode: m,
          netHorizonCashMovementPaise: totalNetMove.toString(10),
          totalRecognizedRevenuePaise: totalAccRev.toString(10),
          liquidityGapPaise
        });
      } else {
        const sub = buildCanonicalFarmPlan(
          { ...request, forecastMode: m },
          { includeSensitivityAndScenarios: false }
        );
        sensitivityAnalysis.push({
          mode: m,
          netHorizonCashMovementPaise: sub.cashFlowForecast.netHorizonCashMovementPaise,
          totalRecognizedRevenuePaise: sub.monthlyAccrualActivity.totalRecognizedRevenuePaise,
          liquidityGapPaise: sub.cashFlowForecast.liquidityGapPaise
        });
      }
    }
  }

  // 11. Actuals Summary & Variance against Planned
  let actualReceipts = 0n;
  let actualSpend = 0n;
  for (const a of actuals) {
    const amt = a.amountPaise ? parseBigIntStrict(a.amountPaise) : 0n;
    if (a.type === 'CROP_SALE' || a.type === 'BUYER_RECEIPT' || a.type === 'MILK_OR_LIVESTOCK_RECEIPT') {
      actualReceipts += amt;
    } else if (a.type === 'DIRECT_LABOUR' || a.type === 'SUPPLIER_PAYMENT' || a.type === 'INPUT_CONSUMPTION') {
      actualSpend += amt;
    }
  }
  const receiptVariance = actualReceipts - totalOpIn;
  const spendVariance = actualSpend - totalOpOut;

  const sourceReferences: CanonicalFarmPlanResponse['sourceReferences'] = [
    {
      title: 'Haveri 8-Taluk Historical Agro-Climatic Profile (2018–19)',
      organisation: 'ICAR-KVK Hanumanamatti (UAS Dharwad)',
      editionOrDate: '2018-2019',
      verificationStatus: 'HISTORICAL_EVIDENCE_NEEDS_CURRENT_UASD_VALIDATION'
    },
    {
      title: kccRule.versionLabel,
      organisation: 'Reserve Bank of India (RBI)',
      editionOrDate: 'FY 2026-27',
      verificationStatus: 'STATUTORY'
    }
  ];

  const openRecvTotal = harvestSales.receivables.reduce(
    (s, r) => s + parseBigIntStrict(r.outstandingPaise),
    0n
  );
  const openPayTotal = inventory.payables.reduce(
    (s, p) => s + parseBigIntStrict(p.outstandingPaise),
    0n
  );

  return {
    planId: options?.planId || `plan_${Date.now()}`,
    planVersion: options?.planVersion ?? 1,
    generatedAt: new Date().toISOString(),
    persistenceStatus: options?.persistenceStatus || 'LOCAL_DRAFT',
    completeness,
    missingInputs,
    disclaimer: CROP_CYCLE_DISCLAIMER,
    calculationVersion: CALCULATION_VERSION,
    horizonMode,
    forecastMode,
    appliedScenarioId: request.appliedScenarioId || null,
    planningHorizon: {
      timezone: 'Asia/Kolkata',
      startDate: horizon.startDate,
      exclusiveEndDate: horizon.exclusiveEndDate,
      periods: horizon.periods
    },
    locationResolution,
    cashFlowForecast: {
      openingCashBalancePaise: initialOpeningCashStr,
      closingCashBalancePaise: runningCash !== null ? runningCash.toString(10) : null,
      totalOperatingInflowsPaise: totalOpIn.toString(10),
      totalOperatingOutflowsPaise: totalOpOut.toString(10),
      totalInvestingCashFlowPaise: totalInvesting.toString(10),
      totalFinancingCashFlowPaise: totalFinancing.toString(10),
      totalHouseholdCashFlowPaise: totalHousehold.toString(10),
      netHorizonCashMovementPaise: totalNetMove.toString(10),
      worstPeriodKey: isEmptyFarm ? null : worstKey,
      worstPeriodLabel: isEmptyFarm ? null : worstLabel,
      worstPeriodNetCashPaise: isEmptyFarm || worstNetCash === null ? null : worstNetCash.toString(10),
      liquidityGapStatus,
      liquidityGapPaise,
      periods: periodCashFlows
    },
    monthlyAccrualActivity: {
      totalRecognizedRevenuePaise: totalAccRev.toString(10),
      totalInputConsumptionExpensePaise: totalAccInput.toString(10),
      totalDirectExpensesPaise: totalAccDirect.toString(10),
      totalWriteOffExpensePaise: totalAccWo.toString(10),
      totalDepreciationPaise: totalAccDep.toString(10),
      netAccrualOperatingResultPaise: (
        totalAccRev -
        totalAccInput -
        totalAccDirect -
        totalAccWo -
        totalAccDep
      ).toString(10),
      periods: periodAccruals
    },
    cropCycleProfitability: {
      disclaimer: CROP_CYCLE_DISCLAIMER,
      cycles: cycleResults
    },
    harvestedProduceSummary: {
      batches: harvestSales.batches,
      postHorizonStoredProduceCarryover: harvestSales.postHorizonStoredProduceCarryover,
      totalValuedStoredPaise: harvestSales.totalValuedStoredPaise,
      anyValuationUnavailable: harvestSales.anyValuationUnavailable
    },
    inputInventorySummary: {
      items: inventory.items,
      allConservationChecksPassed: inventory.allConservationChecksPassed,
      unsafeBatchAlerts: inventory.unsafeBatchAlerts
    },
    stockShortages: inventory.stockShortages,
    receivablesAndPayablesSummary: {
      openReceivablesPaise: openRecvTotal.toString(10),
      openPayablesPaise: openPayTotal.toString(10),
      receivables: harvestSales.receivables,
      payables: inventory.payables
    },
    postHorizonCommitments: {
      expectedCashInflowsPaise: postCashIn.toString(10),
      expectedCashOutflowsPaise: postCashOut.toString(10),
      expectedAccrualRevenuePaise: postAccRev.toString(10),
      expectedAccrualCostPaise: postAccCost.toString(10),
      events: postHorizonEvents
    },
    ledgerTraceIndex: {
      totalEvents: events.length,
      events
    },
    feasibility,
    scenarios,
    sensitivityAnalysis,
    sourceReferences,
    dataQualityWarnings,
    geminiGuidance: {
      status: 'DETERMINISTIC_FALLBACK',
      summaryEn: isEmptyFarm
        ? 'Your 12-month farm plan is empty. Add your taluk, land parcels, and first crop cycle or enterprise to compute cash flows and cycle profitability.'
        : `Forecast completeness: ${completeness}. Review your ${cycleResults.length} crop cycle(s), ${harvestSales.batches.length} harvested produce batch(es), and FEFO input stock status.`,
      summaryKn: isEmptyFarm
        ? 'ನಿಮ್ಮ 12-ತಿಂಗಳ ಕೃಷಿ ಯೋಜನೆ ಖಾಲಿಯಿದೆ. ನಗದು ಹರಿವು ಮತ್ತು ಬೆಳೆ ಲಾಭದ ಲೆಕ್ಕಾಚಾರಕ್ಕಾಗಿ ನಿಮ್ಮ ತಾಲ್ಲೂಕು, ಭೂಮಿ ಮತ್ತು ಮೊದಲ ಬೆಳೆ ಚಟುವಟಿಕೆಯನ್ನು ಸೇರಿಸಿ.'
        : `ಯೋಜನೆ ಸ್ಥಿತಿ: ${completeness}. ನಿಮ್ಮ ${cycleResults.length} ಬೆಳೆ ಆವರ್ತಗಳು ಮತ್ತು ದಾಸ್ತಾನು ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.`,
      priorityActionsEn: missingInputs.slice(0, 3),
      priorityActionsKn: [],
      disclaimer: PLAN_DISCLAIMER
    },
    actualsSummary: {
      recordedCount: actuals.length,
      totalActualReceiptsPaise: actualReceipts.toString(10),
      totalActualSpendPaise: actualSpend.toString(10)
    },
    varianceSummary: [
      {
        metric: 'Operating Cash Inflows vs Actual Receipts',
        cropCycleId: null,
        plannedPaise: totalOpIn.toString(10),
        actualPaise: actualReceipts.toString(10),
        variancePaise: receiptVariance.toString(10),
        variancePct: totalOpIn > 0n ? Number((receiptVariance * 100n) / totalOpIn) : null
      },
      {
        metric: 'Operating Cash Outflows vs Actual Spend',
        cropCycleId: null,
        plannedPaise: totalOpOut.toString(10),
        actualPaise: actualSpend.toString(10),
        variancePaise: spendVariance.toString(10),
        variancePct: totalOpOut > 0n ? Number((spendVariance * 100n) / totalOpOut) : null
      }
    ]
  };
}
