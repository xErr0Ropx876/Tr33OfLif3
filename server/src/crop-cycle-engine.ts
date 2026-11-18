import {
  parseBigIntStrict,
  type BatchConsumptionAllocation,
  type CropCycleProfitabilityResult,
  type CropCycleRecord,
  type CropCycleStatus,
  type DirectExpenseRecord,
  type EquipmentDepreciationRecord,
  type HarvestedProduceBatchState,
  type HarvestEventInput,
  type PlanActivityRecord,
  type ReconciledLedgerEvent
} from './planning-types.js';
import type { HarvestAndSalesResult } from './harvest-inventory-engine.js';

export const CROP_CYCLE_DISCLAIMER =
  'Estimate based on recorded farmer assumptions — not a statutory accounting statement.';

export const EXCLUDED_NON_ENTERPRISE_NOTE =
  'Loan drawdowns, loan principal repayments, lump-sum capital equipment purchases, and household withdrawals contribute ₹0 to crop-cycle margin.';

const NON_CYCLE_EXPENSE_CATEGORIES = new Set<DirectExpenseRecord['category']>([
  'CAPITAL_INVESTMENT',
  'LOAN_REPAYMENT',
  'HOUSEHOLD_WITHDRAWAL'
]);

const NON_CYCLE_ACTIVITY_TYPES = new Set<PlanActivityRecord['type']>([
  'CAPITAL_INVESTMENT',
  'HOUSEHOLD_WITHDRAWAL',
  'EQUIPMENT'
]);

export function computeCropCycleProfitability(params: {
  horizonStartDate: string;
  horizonExclusiveEndDate: string;
  revenueMultiplierPct: number; // e.g. 85 conservative, 100 base, 115 optimistic
  costMultiplierPct: number;
  cropCycles: CropCycleRecord[];
  activities: PlanActivityRecord[];
  directExpenses: DirectExpenseRecord[];
  equipmentDepreciations: EquipmentDepreciationRecord[];
  inventoryAllocations: BatchConsumptionAllocation[];
  harvestEvents: HarvestEventInput[];
  harvestAndSales: HarvestAndSalesResult;
  reconciledEvents?: ReconciledLedgerEvent[];
}): CropCycleProfitabilityResult[] {
  const results: CropCycleProfitabilityResult[] = [];

  for (const cycle of params.cropCycles) {
    const cid = cycle.cropCycleId;
    const missingInputs: string[] = [];

    // 1. Revenue: realized/scheduled crop sales first; otherwise fall back to planned disposition if priced
    const cycleSales = params.harvestAndSales.processedSales.filter(ps => ps.sale.cropCycleId === cid);

    let recognizedGrossSales = 0n;
    let transportMkt = 0n;
    let commMkt = 0n;
    let packMkt = 0n;
    let otherMkt = 0n;

    let postHorizonExpectedRevenue = 0n;

    if (cycleSales.length > 0) {
      for (const ps of cycleSales) {
        const gross = parseBigIntStrict(ps.grossSalesRevenuePaise);
        recognizedGrossSales += gross;
        if (ps.sale.saleDate >= params.horizonExclusiveEndDate) {
          postHorizonExpectedRevenue += gross;
        }
        transportMkt += parseBigIntStrict(ps.marketingCosts.transportationPaise);
        commMkt += parseBigIntStrict(ps.marketingCosts.commissionPaise);
        packMkt += parseBigIntStrict(ps.marketingCosts.packagingPaise);
        otherMkt += parseBigIntStrict(ps.marketingCosts.otherSellingCostsPaise);
      }
    } else if (cycle.disposition) {
      const disp = cycle.disposition;
      if (disp.expectedSaleQty != null && disp.expectedSaleQty > 0 && disp.expectedUnitPricePaise) {
        const price = parseBigIntStrict(disp.expectedUnitPricePaise);
        const scaledQty = BigInt(Math.round(disp.expectedSaleQty * 1000));
        const plannedRev = (((scaledQty * price) / 1000n) * BigInt(params.revenueMultiplierPct)) / 100n;
        const harvestDate = cycle.expectedHarvestEndDate || cycle.expectedHarvestStartDate;
        if (harvestDate && harvestDate >= params.horizonExclusiveEndDate) {
          postHorizonExpectedRevenue += plannedRev;
        } else {
          recognizedGrossSales += plannedRev;
        }
      } else if ((disp.expectedSaleQty ?? 0) > 0 && !disp.expectedUnitPricePaise) {
        missingInputs.push(`Expected selling price per ${disp.unit} for ${cycle.cropName}`);
      }
    } else {
      const hasHarvestOrPostHorizon = Boolean(cycle.expectedHarvestStartDate);
      if (!hasHarvestOrPostHorizon) {
        missingInputs.push(`Expected harvest date & crop disposition for ${cycle.cropName}`);
      }
    }

    // Also include explicit CROP activity inflows attached to cropCycleId only if neither sales nor disposition provided revenue
    if (recognizedGrossSales === 0n && postHorizonExpectedRevenue === 0n) {
      const linkedActs = params.activities.filter(a => a.type === 'CROP' && a.cropCycleId === cid && a.expectedInflowPaise);
      for (const act of linkedActs) {
        const inf = (parseBigIntStrict(act.expectedInflowPaise!) * BigInt(params.revenueMultiplierPct)) / 100n;
        const harvestDt = act.harvestDate || act.endDate || act.startDate;
        if (harvestDt >= params.horizonExclusiveEndDate) {
          postHorizonExpectedRevenue += inf;
        } else {
          recognizedGrossSales += inf;
        }
      }
    }

    // 2. Input Consumption Costs (strictly weighted-average physical allocations tied to this cropCycleId)
    let inputConsumptionCost = 0n;
    for (const alloc of params.inventoryAllocations) {
      if (alloc.cropCycleId === cid) {
        inputConsumptionCost += parseBigIntStrict(alloc.allocatedCostPaise);
      }
    }

    // 3. Direct Expenses & Strict Exclusion Tracking (Loans / CAPEX / Household = ₹0 in crop margin)
    let directLabourCost = 0n;
    let harvestCost = 0n;
    let otherDirectCosts = 0n;
    let postHorizonExpectedCost = 0n;

    let capexExcluded = 0n;
    let loanRepaymentExcluded = 0n;
    let householdExcluded = 0n;

    for (const exp of params.directExpenses) {
      if (exp.cropCycleId !== cid) continue;
      const amt = (parseBigIntStrict(exp.amountPaise) * BigInt(params.costMultiplierPct)) / 100n;

      if (exp.category === 'CAPITAL_INVESTMENT') {
        capexExcluded += amt;
        continue;
      }
      if (exp.category === 'LOAN_REPAYMENT') {
        loanRepaymentExcluded += amt;
        continue;
      }
      if (exp.category === 'HOUSEHOLD_WITHDRAWAL') {
        householdExcluded += amt;
        continue;
      }
      if (exp.expenseDate >= params.horizonExclusiveEndDate) {
        postHorizonExpectedCost += amt;
      }

      if (exp.category === 'DIRECT_LABOUR') {
        directLabourCost += amt;
      } else if (exp.category === 'HARVEST_COST') {
        harvestCost += amt;
      } else if (!NON_CYCLE_EXPENSE_CATEGORIES.has(exp.category)) {
        otherDirectCosts += amt;
      }
    }

    // 4. Activity-level outflows attached to cropCycleId (non-CAPEX/non-household only)
    for (const act of params.activities) {
      if (act.cropCycleId !== cid) continue;
      const outAmt = act.expectedOutflowPaise
        ? (parseBigIntStrict(act.expectedOutflowPaise) * BigInt(params.costMultiplierPct)) / 100n
        : 0n;
      if (NON_CYCLE_ACTIVITY_TYPES.has(act.type)) {
        if (act.type === 'CAPITAL_INVESTMENT' || act.type === 'EQUIPMENT') capexExcluded += outAmt;
        if (act.type === 'HOUSEHOLD_WITHDRAWAL') householdExcluded += outAmt;
        continue;
      }
      if (outAmt > 0n) {
        if (act.startDate >= params.horizonExclusiveEndDate) {
          postHorizonExpectedCost += outAmt;
        }
        otherDirectCosts += outAmt;
      }
    }

    // 5. Allocated Equipment Depreciation (shown SEPARATELY below gross margin)
    let allocatedDepreciation = 0n;
    for (const dep of params.equipmentDepreciations) {
      if (dep.cropCycleId === cid) {
        allocatedDepreciation += parseBigIntStrict(dep.depreciationAmountPaise);
      }
    }

    const totalMarketing = transportMkt + commMkt + packMkt + otherMkt;
    const totalOperatingCropCosts =
      inputConsumptionCost + directLabourCost + harvestCost + totalMarketing + otherDirectCosts;

    // 6. Horizon Coverage & Crop-Cycle Status
    const harvestEnd = cycle.expectedHarvestEndDate || cycle.expectedHarvestStartDate;
    let horizonCoverageStatus: CropCycleProfitabilityResult['horizonCoverageStatus'] = 'WITHIN_HORIZON';
    if (harvestEnd && harvestEnd >= params.horizonExclusiveEndDate) {
      horizonCoverageStatus = 'EXTENDS_POST_HORIZON';
    } else if (cycle.sowingDate < params.horizonStartDate) {
      horizonCoverageStatus = 'OVERLAPS_START';
    }

    const cycleHarvestEvents = params.harvestEvents.filter(h => h.cropCycleId === cid);
    const hasRevenueEvidence = recognizedGrossSales > 0n || cycleSales.length > 0 || cycleHarvestEvents.length > 0;

    let cycleStatus: CropCycleStatus;
    if (horizonCoverageStatus === 'EXTENDS_POST_HORIZON') {
      cycleStatus = 'EXTENDS_POST_HORIZON';
    } else if (hasRevenueEvidence && missingInputs.length === 0) {
      cycleStatus = 'COMPLETED_IN_HORIZON';
    } else if (totalOperatingCropCosts > 0n || cycle.sowingDate <= params.horizonExclusiveEndDate) {
      cycleStatus = 'ACTIVE_INCOMPLETE';
    } else {
      cycleStatus = 'PLANNED';
    }

    // Completeness & Margin Availability Rules:
    // Never treat missing price/yield as zero profit on active cycles extending outside or missing price!
    const hasMissingPriceForActive = missingInputs.length > 0 && recognizedGrossSales === 0n;
    const completeness: CropCycleProfitabilityResult['completeness'] = hasMissingPriceForActive
      ? totalOperatingCropCosts > 0n
        ? 'PARTIAL'
        : 'INSUFFICIENT_DATA'
      : horizonCoverageStatus === 'EXTENDS_POST_HORIZON' && recognizedGrossSales === 0n
        ? 'PARTIAL'
        : 'COMPLETE';

    const canComputeMargin = !hasMissingPriceForActive && (recognizedGrossSales > 0n || totalOperatingCropCosts > 0n) && completeness === 'COMPLETE';
    const grossMarginBeforeDep = canComputeMargin ? recognizedGrossSales - totalOperatingCropCosts : null;
    const netMarginAfterDep =
      grossMarginBeforeDep !== null ? grossMarginBeforeDep - allocatedDepreciation : null;

    // Retained household & unsold stored summary for this cropCycleId
    const cycleBatches: HarvestedProduceBatchState[] = params.harvestAndSales.batches.filter(
      b => b.cropCycleId === cid
    );
    let retainedDisp: string | null = null;
    let storedDisp: string | null = null;
    if (cycleBatches.length > 0) {
      const retSum = cycleBatches.reduce((s, b) => s + parseBigIntStrict(b.retainedHouseholdQuantityBase), 0n);
      const storSum = cycleBatches.reduce((s, b) => s + parseBigIntStrict(b.remainingStoredQuantityBase), 0n);
      const u = cycleBatches[0].baseUnit;
      if (retSum > 0n) retainedDisp = `${retSum.toString(10)} ${u}`;
      if (storSum > 0n) storedDisp = `${storSum.toString(10)} ${u}`;
    }

    const traceEventIds = (params.reconciledEvents || [])
      .filter(e => e.cropCycleId === cid)
      .map(e => e.ledgerEventId);

    results.push({
      cropCycleId: cid,
      cropName: cycle.cropName,
      variety: cycle.variety || null,
      acres: cycle.acres ?? null,
      sowingDate: cycle.sowingDate,
      expectedHarvestStartDate: cycle.expectedHarvestStartDate || null,
      expectedHarvestEndDate: cycle.expectedHarvestEndDate || null,
      cycleStatus,
      horizonCoverageStatus,
      completeness,
      missingInputs,
      disclaimer: CROP_CYCLE_DISCLAIMER,
      recognizedGrossSalesPaise: recognizedGrossSales.toString(10),
      inputConsumptionCostPaise: inputConsumptionCost.toString(10),
      directLabourCostPaise: directLabourCost.toString(10),
      harvestCostPaise: harvestCost.toString(10),
      itemizedMarketingCostPaise: {
        transportationPaise: transportMkt.toString(10),
        commissionPaise: commMkt.toString(10),
        packagingPaise: packMkt.toString(10),
        otherSellingCostsPaise: otherMkt.toString(10),
        totalMarketingPaise: totalMarketing.toString(10)
      },
      otherDirectCropExpensesPaise: otherDirectCosts.toString(10),
      grossMarginBeforeDepreciationPaise: grossMarginBeforeDep !== null ? grossMarginBeforeDep.toString(10) : null,
      allocatedDepreciationPaise: allocatedDepreciation.toString(10),
      netMarginAfterDepreciationPaise: netMarginAfterDep !== null ? netMarginAfterDep.toString(10) : null,
      excludedItemsDisclosure: {
        loanDrawdownsExcludedPaise: '0',
        loanPrincipalRepaymentsExcludedPaise: loanRepaymentExcluded.toString(10),
        capitalExpenditureExcludedPaise: capexExcluded.toString(10),
        householdWithdrawalsExcludedPaise: householdExcluded.toString(10),
        note: EXCLUDED_NON_ENTERPRISE_NOTE
      },
      postHorizonCommitments: {
        expectedRevenuePaise: postHorizonExpectedRevenue.toString(10),
        expectedCostPaise: postHorizonExpectedCost.toString(10)
      },
      retainedHouseholdQtyDisplay: retainedDisp,
      unsoldStoredQtyDisplay: storedDisp,
      traceEventIds
    });
  }

  return results;
}
