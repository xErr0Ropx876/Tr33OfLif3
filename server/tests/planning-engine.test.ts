import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalFarmPlan,
  buildPlanningPeriods
} from '../src/cash-flow-engine.js';
import {
  resolveLocationProvenance,
  resolveRbiKccRuleVersion
} from '../src/reference-data.js';
import { PlanGenerateRequestSchema } from '../src/schemas.js';
import { InMemoryAuthoritativeStore } from '../src/firebase-admin.js';

describe('Canonical 12-Month Farm Planning Engine — BigInt, Completeness, Crop-Cycles & Provenance', () => {
  it('1. Round-trips BigInt decimal strings exceeding Number.MAX_SAFE_INTEGER and Long.MAX_VALUE without JSON.stringify errors or truncation', async () => {
    const hugeAmount = '99999999999999999999'; // > Long.MAX_VALUE (9.22e18) and Number.MAX_SAFE_INTEGER (9e15)
    const openingCash = '10000000000000000000';

    const payload = {
      asOfDate: '2026-11-18',
      horizonMode: 'ROLLING_12M' as const,
      farmProfile: {
        district: 'Haveri',
        taluk: 'Byadagi',
        openingCashBalancePaise: openingCash
      },
      cropCycles: [
        {
          cropCycleId: 'cyc_huge',
          cropName: 'paddy',
          sowingDate: '2026-11-20',
          expectedHarvestStartDate: '2027-03-20',
          expectedHarvestEndDate: '2027-03-25'
        }
      ],
      cropSales: [
        {
          saleId: 'sale_huge',
          cropCycleId: 'cyc_huge',
          saleDate: '2027-03-25',
          cropName: 'paddy',
          unit: 'quintal' as const,
          quantitySold: 1000,
          salePricePerUnitPaise: '220000',
          grossSalesRevenuePaise: hugeAmount,
          buyerName: 'Large FPO',
          paymentType: 'IMMEDIATE_CASH' as const,
          immediateCashReceiptPaise: hugeAmount
        }
      ]
    };

    const parsed = PlanGenerateRequestSchema.parse(payload);
    const plan = buildCanonicalFarmPlan(parsed);
    const jsonRoundTrip = JSON.parse(JSON.stringify(plan));

    assert.equal(jsonRoundTrip.cropCycleProfitability.cycles[0].recognizedGrossSalesPaise, hugeAmount);
    assert.equal(jsonRoundTrip.cashFlowForecast.totalOperatingInflowsPaise, hugeAmount);
    assert.equal(
      jsonRoundTrip.cashFlowForecast.closingCashBalancePaise,
      (BigInt(openingCash) + BigInt(hugeAmount)).toString(10)
    );

    // Zod rejects non-integer, decimal-point, scientific notation, or oversized strings
    assert.throws(() => PlanGenerateRequestSchema.parse({ farmProfile: { district: 'Haveri', openingCashBalancePaise: '12.50' } }));
    assert.throws(() => PlanGenerateRequestSchema.parse({ farmProfile: { district: 'Haveri', openingCashBalancePaise: '1e20' } }));

    // Store persistence verification
    const store = new InMemoryAuthoritativeStore();
    const res = await store.executeIdempotentPlanMutation({
      uid: 'u_big',
      endpoint: '/api/plan/generate',
      idempotencyKey: 'huge_key_1',
      payloadHash: 'hash1',
      mutator: async (_s, v) => ({
        requestState: parsed,
        planResponse: { ...plan, planVersion: v },
        responseBody: { planId: plan.planId, planVersion: v }
      })
    });
    assert.equal(res.planVersion, 1);
    const loaded = await store.getCurrentPlanState('u_big');
    assert.equal(loaded?.latestResponse?.cashFlowForecast.totalOperatingInflowsPaise, hugeAmount);
  });

  it('2. Empty / zero-state starts INSUFFICIENT_DATA with UNAVAILABLE closing cash and never invents baseline income', () => {
    const emptyPlan = buildCanonicalFarmPlan({
      asOfDate: '2026-11-18',
      horizonMode: 'ROLLING_12M',
      farmProfile: { district: 'Haveri' }
    });

    assert.equal(emptyPlan.completeness, 'INSUFFICIENT_DATA');
    assert.equal(emptyPlan.cashFlowForecast.openingCashBalancePaise, null);
    assert.equal(emptyPlan.cashFlowForecast.closingCashBalancePaise, null);
    assert.equal(emptyPlan.cashFlowForecast.liquidityGapStatus, 'UNKNOWN');
    assert.equal(emptyPlan.cashFlowForecast.liquidityGapPaise, null);
    assert.equal(emptyPlan.cashFlowForecast.totalOperatingInflowsPaise, '0');
    assert.equal(emptyPlan.cashFlowForecast.totalOperatingOutflowsPaise, '0');
    assert.equal(emptyPlan.cropCycleProfitability.cycles.length, 0);

    // Partial state when expenditure known but expected selling price missing
    const partialPlan = buildCanonicalFarmPlan({
      asOfDate: '2026-11-18',
      farmProfile: { district: 'Haveri', taluk: 'Haveri' },
      cropCycles: [
        {
          cropCycleId: 'cyc_partial',
          cropName: 'paddy',
          sowingDate: '2026-11-25',
          disposition: {
            cropCycleId: 'cyc_partial',
            cropName: 'paddy',
            unit: 'quintal',
            grossExpectedYield: 24,
            expectedSaleQty: 20,
            expectedUnitPricePaise: null
          }
        }
      ],
      directExpenses: [
        {
          expenseId: 'exp_1',
          cropCycleId: 'cyc_partial',
          category: 'DIRECT_LABOUR',
          description: 'Transplanting',
          expenseDate: '2026-12-01',
          amountPaise: '500000'
        }
      ]
    });
    assert.equal(partialPlan.completeness, 'PARTIAL');
    assert.equal(partialPlan.cashFlowForecast.totalOperatingOutflowsPaise, '500000');
    assert.equal(partialPlan.cropCycleProfitability.cycles[0].completeness, 'PARTIAL');
    assert.equal(partialPlan.cropCycleProfitability.cycles[0].grossMarginBeforeDepreciationPaise, null);
  });

  it('3. Crop-Cycle Profitability isolates overlapping/multi-season cycles, excludes CAPEX/loans/household, and shows separate depreciation', () => {
    const plan = buildCanonicalFarmPlan({
      asOfDate: '2026-11-18',
      horizonMode: 'ROLLING_12M',
      appliedScenarioId: 'scenario_a', // KCC drawdown & repayment MUST contribute ₹0 to crop cycles
      farmProfile: {
        district: 'Haveri',
        taluk: 'Byadagi',
        openingCashBalancePaise: '3000000'
      },
      cropCycles: [
        {
          cropCycleId: 'cyc_paddy',
          cropName: 'paddy',
          sowingDate: '2026-11-20',
          expectedHarvestStartDate: '2027-04-01',
          expectedHarvestEndDate: '2027-04-10'
        },
        {
          cropCycleId: 'cyc_cane',
          cropName: 'sugarcane',
          sowingDate: '2026-12-01',
          expectedHarvestStartDate: '2027-12-15', // Outside [2026-11-18, 2027-11-18)
          expectedHarvestEndDate: '2027-12-30'
        }
      ],
      directExpenses: [
        {
          expenseId: 'e_pad_lab',
          cropCycleId: 'cyc_paddy',
          category: 'DIRECT_LABOUR',
          description: 'Weeding',
          expenseDate: '2026-12-10',
          amountPaise: '400000'
        },
        {
          expenseId: 'e_pad_capex',
          cropCycleId: 'cyc_paddy',
          category: 'CAPITAL_INVESTMENT',
          description: 'Sprayer Motor Purchase',
          expenseDate: '2026-12-12',
          amountPaise: '1800000' // Excluded from crop margin!
        },
        {
          expenseId: 'e_pad_hh',
          cropCycleId: 'cyc_paddy',
          category: 'HOUSEHOLD_WITHDRAWAL',
          description: 'Household school fees',
          expenseDate: '2026-12-15',
          amountPaise: '500000' // Excluded from crop margin!
        },
        {
          expenseId: 'e_pad_loan',
          cropCycleId: 'cyc_paddy',
          category: 'LOAN_REPAYMENT',
          description: 'Old crop loan repayment',
          expenseDate: '2027-01-10',
          amountPaise: '700000' // Excluded from crop margin!
        },
        {
          expenseId: 'e_cane_lab',
          cropCycleId: 'cyc_cane',
          category: 'DIRECT_LABOUR',
          description: 'Cane planting',
          expenseDate: '2026-12-05',
          amountPaise: '900000'
        }
      ],
      equipmentDepreciations: [
        {
          allocationId: 'dep_1',
          assetName: 'Power Tiller',
          cropCycleId: 'cyc_paddy',
          periodDate: '2027-04-05',
          depreciationAmountPaise: '150000'
        }
      ],
      cropSales: [
        {
          saleId: 'sale_paddy_1',
          cropCycleId: 'cyc_paddy',
          saleDate: '2027-04-05',
          cropName: 'paddy',
          unit: 'quintal',
          quantitySold: 20,
          salePricePerUnitPaise: '220000', // ₹44,000 gross
          buyerName: 'Byadagi APMC',
          paymentType: 'DELAYED_RECEIVABLE',
          expectedSettlementDate: '2027-05-01',
          marketingCosts: {
            transportationExpensePaise: '120000',
            marketingCommissionPaise: '80000',
            paymentDate: '2027-04-05'
          }
        }
      ]
    });

    assert.match(plan.cropCycleProfitability.disclaimer, /not a statutory accounting statement/i);

    const paddy = plan.cropCycleProfitability.cycles.find(c => c.cropCycleId === 'cyc_paddy')!;
    const cane = plan.cropCycleProfitability.cycles.find(c => c.cropCycleId === 'cyc_cane')!;

    assert.equal(paddy.recognizedGrossSalesPaise, '4400000');
    assert.equal(paddy.directLabourCostPaise, '400000');
    assert.equal(paddy.itemizedMarketingCostPaise.totalMarketingPaise, '200000');
    // Gross Margin = 4400000 - (400000 + 200000) = 3800000 (CAPEX/Household/Loan = 0!)
    assert.equal(paddy.grossMarginBeforeDepreciationPaise, '3800000');
    assert.equal(paddy.allocatedDepreciationPaise, '150000');
    assert.equal(paddy.netMarginAfterDepreciationPaise, '3650000');
    assert.equal(paddy.excludedItemsDisclosure.capitalExpenditureExcludedPaise, '1800000');
    assert.equal(paddy.excludedItemsDisclosure.householdWithdrawalsExcludedPaise, '500000');
    assert.equal(paddy.excludedItemsDisclosure.loanPrincipalRepaymentsExcludedPaise, '700000');

    // Sugarcane cycle extends past 12-month horizon cleanly instead of looking falsely unprofitable
    assert.equal(cane.cycleStatus, 'EXTENDS_POST_HORIZON');
    assert.equal(cane.directLabourCostPaise, '900000');

    // Accrual seasonal disclosure on Dec 2026 planting period where expenditure exists without harvest revenue
    const decPlantingAccrual = plan.monthlyAccrualActivity.periods.find(
      p => '2026-12-10' >= p.startDate && '2026-12-10' < p.exclusiveEndDate
    )!;
    assert.ok(decPlantingAccrual.seasonalTimingNote?.includes('Crop-Cycle Profitability'));

    // Accrual Revenue recognized in Apr 2027 vs Cash receipt in May 2027 (no double counting!)
    const aprCash = plan.cashFlowForecast.periods.find(p => '2027-04-05' >= p.startDate && '2027-04-05' < p.exclusiveEndDate)!;
    const mayCash = plan.cashFlowForecast.periods.find(p => '2027-05-01' >= p.startDate && '2027-05-01' < p.exclusiveEndDate)!;
    assert.equal(aprCash.immediateSalesReceiptsPaise, '0');
    assert.equal(aprCash.marketingCashOutflowsPaise, '200000');
    assert.equal(mayCash.receivableSettlementReceiptsPaise, '4400000');
  });

  it('4. Covers all 8 Haveri taluks with 12-field provenance, uniform historical KVK 2018-19 status, no calendar auto-attach, and RBI 2027-01-01 KCC boundary', () => {
    const eightTaluks = ['Haveri', 'Byadagi', 'Hirekerur', 'Ranebennur', 'Savanur', 'Shiggaon', 'Rattihalli', 'Hangal'];
    for (const taluk of eightTaluks) {
      const res = resolveLocationProvenance('Haveri', taluk);
      assert.equal(res.zoneResolutionStatus, 'RESOLVED_HISTORICAL_ONLY', `${taluk} should be historical`);
      assert.equal(res.zoneCalendarAutoAttached, false, `${taluk} must never auto-attach calendar`);
      assert.equal(res.records.length, 3, `${taluk} should separate KA, NARP, and ICAR`);
      for (const rec of res.records) {
        assert.equal(rec.verificationStatus, 'HISTORICAL_EVIDENCE_NEEDS_CURRENT_UASD_VALIDATION');
        assert.equal(rec.effectivePeriod, '2018-2019');
        assert.ok(rec.sourceOrganisation && rec.sourceDocument && rec.sourceEdition && rec.publicationDate && rec.verificationDate);
      }
      const kaRec = res.records.find(r => r.classificationSystem === 'KARNATAKA_AGRO_CLIMATIC_ZONE')!;
      assert.equal(kaRec.zoneCode, taluk === 'Hangal' ? 'KA-ACZ-09' : 'KA-ACZ-08');
    }

    const blankTaluk = resolveLocationProvenance('Haveri', '');
    assert.equal(blankTaluk.zoneResolutionStatus, 'UNCERTAIN_NEEDS_TALUK');
    assert.equal(blankTaluk.zoneCalendarAutoAttached, false);

    // RBI 2026-27 Boundary Check (Small Finance Bank & Rural Co-op change on 2027-01-01)
    const pre2027 = resolveRbiKccRuleVersion('SMALL_FINANCE_BANK', '2026-12-31');
    const post2027 = resolveRbiKccRuleVersion('SMALL_FINANCE_BANK', '2027-01-01');
    assert.equal(pre2027.effectivePromptRatePct, 5.5);
    assert.equal(post2027.effectivePromptRatePct, 4.5);
    assert.equal(post2027.collateralFreeLimitPaise, '20000000');

    // Rolling periodizer [startDate, exclusiveEndDate) exact labels
    const rolling = buildPlanningPeriods('2026-11-18', 'ROLLING_12M');
    assert.equal(rolling.periods.length, 12);
    assert.equal(rolling.periods[0].startDate, '2026-11-18');
    assert.equal(rolling.periods[0].exclusiveEndDate, '2026-12-18');
    assert.equal(rolling.periods[0].label, '18 Nov – 17 Dec');
    assert.equal(rolling.exclusiveEndDate, '2027-11-18');
  });
});
