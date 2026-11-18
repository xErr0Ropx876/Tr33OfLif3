import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import {
  computeInventoryAndPayables,
  convertQuantityToBaseBigInt
} from '../src/inventory-engine.js';
import { computeHarvestAndSalesState } from '../src/harvest-inventory-engine.js';
import { buildCanonicalFarmPlan } from '../src/cash-flow-engine.js';
import { FirebaseAdminGateway, InMemoryAuthoritativeStore } from '../src/firebase-admin.js';
import { createApp } from '../src/server.js';

async function startTestServer(app: any): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>(r => server.close(() => r()))
      });
    });
  });
}

describe('FEFO Input Batch Governance, BigInt Moving Weighted-Avg Valuation & Harvested Produce Lifecycle', () => {
  it('1. Passes all BigInt Moving Weighted-Average & FEFO tests (varying prices, partial depletion remainder=0n, replenishment, units, supplier credit, write-offs)', () => {
    const res = computeInventoryAndPayables({
      asOfDate: '2026-12-01',
      openingInventoryLots: [
        {
          purchaseId: 'open_1',
          itemId: 'urea',
          itemName: 'Neem Urea',
          itemCategory: 'FERTILIZER',
          batchLotId: 'LOT-OPEN',
          purchaseDate: '2026-11-01',
          expiryDate: '2026-12-20', // Near expiry & earliest (FEFO picks this FIRST!)
          unit: 'kg',
          quantity: 10,
          totalCostPaise: '1000', // ₹10 -> ₹1/kg
          supplier: 'Opening Stock',
          paymentType: 'CASH'
        }
      ],
      inputPurchases: [
        {
          purchaseId: 'pur_2',
          itemId: 'urea',
          itemName: 'Neem Urea',
          itemCategory: 'FERTILIZER',
          batchLotId: 'LOT-LATER',
          purchaseDate: '2026-11-15',
          expiryDate: '2027-06-01',
          unit: 'kg',
          quantity: 20,
          totalCostPaise: '4100', // Total pool = 30 kg @ 5100p (170p/kg)
          supplier: 'PACS',
          paymentType: 'PARTIAL',
          downPaymentPaise: '1100',
          dueDate: '2026-12-30'
        }
      ],
      inputConsumptions: [
        {
          consumptionId: 'cons_1',
          itemId: 'urea',
          cropCycleId: 'cyc_1',
          consumptionDate: '2026-11-20',
          unit: 'kg',
          quantity: 11 // Takes 10kg from LOT-OPEN (FEFO!) + 1kg from LOT-LATER
        },
        {
          consumptionId: 'cons_2_deplete',
          itemId: 'urea',
          cropCycleId: 'cyc_1',
          consumptionDate: '2026-11-25',
          unit: 'g', // Unit conversion test: 19,000 g === 19 kg -> Full depletion!
          quantity: 19000
        }
      ],
      inventoryWriteOffs: []
    });

    const summary = res.items.find(i => i.itemId === 'urea')!;
    assert.equal(summary.conservationCheckPassed, true);
    assert.equal(summary.remainingQuantityBase, '0');
    assert.equal(summary.remainingValuePaise, '0'); // Exact depletion remainder rule!
    assert.equal(summary.cumulativeConsumptionValuePaise, '5100');

    // FEFO allocation check on cons_1: must pick LOT-OPEN first
    const cons1Allocs = summary.allocations.filter(a => a.consumptionId === 'cons_1');
    assert.equal(cons1Allocs[0].batchLotId, 'LOT-OPEN');
    assert.equal(cons1Allocs[1].batchLotId, 'LOT-LATER');

    // Payable created cleanly
    assert.equal(res.payables[0].outstandingPaise, '3000');

    // Post-depletion replenishment test
    const replenished = computeInventoryAndPayables({
      asOfDate: '2026-12-10',
      openingInventoryLots: [],
      inputPurchases: [
        {
          purchaseId: 'p1',
          itemId: 'dap',
          itemName: 'DAP',
          itemCategory: 'FERTILIZER',
          batchLotId: 'L1',
          purchaseDate: '2026-11-10',
          unit: 'kg',
          quantity: 10,
          totalCostPaise: '2500',
          supplier: 'S1',
          paymentType: 'CASH'
        },
        {
          purchaseId: 'p2',
          itemId: 'dap',
          itemName: 'DAP',
          itemCategory: 'FERTILIZER',
          batchLotId: 'L2',
          purchaseDate: '2026-12-01',
          unit: 'kg',
          quantity: 5,
          totalCostPaise: '1500',
          supplier: 'S2',
          paymentType: 'CASH'
        }
      ],
      inputConsumptions: [
        { consumptionId: 'c1', itemId: 'dap', cropCycleId: 'c', consumptionDate: '2026-11-20', unit: 'kg', quantity: 10 },
        { consumptionId: 'c2', itemId: 'dap', cropCycleId: 'c', consumptionDate: '2026-12-05', unit: 'kg', quantity: 3 }
      ],
      inventoryWriteOffs: []
    });
    const dapSum = replenished.items[0];
    assert.equal(dapSum.conservationCheckPassed, true);
    assert.equal(dapSum.cumulativeConsumptionValuePaise, '3400'); // 2500 + (3/5)*1500 = 3400
    assert.equal(dapSum.remainingValuePaise, '600');

    // Incompatible unit mass <-> volume rejected unless verified density
    assert.throws(
      () => convertQuantityToBaseBigInt({ quantity: 2, fromUnit: 'l', targetBaseUnit: 'mg' }),
      /DENSITY_REQUIRED_FOR_MASS_VOLUME_CONVERSION/
    );
    const withDensity = convertQuantityToBaseBigInt({
      quantity: 2,
      fromUnit: 'l',
      targetBaseUnit: 'mg',
      densityGramsPerMl: 1.2,
      densityVerified: true
    });
    assert.equal(withDensity, 2_400_000n);
  });

  it('2. Blocks expired & recalled batches, processes explicit write-offs cleanly, and classifies supplier payable settlement as OPERATING_OUTFLOW', () => {
    assert.throws(
      () =>
        computeInventoryAndPayables({
          asOfDate: '2026-12-01',
          strictUnsafeBatchReject: true,
          openingInventoryLots: [],
          inputPurchases: [
            {
              purchaseId: 'p_exp',
              itemId: 'spray_x',
              itemName: 'Tricyclazole',
              itemCategory: 'PESTICIDE',
              batchLotId: 'LOT-EXPIRED',
              purchaseDate: '2026-10-01',
              expiryDate: '2026-11-15',
              unit: 'g',
              quantity: 500,
              totalCostPaise: '60000',
              supplier: 'AgriMart',
              paymentType: 'CREDIT',
              dueDate: '2026-12-20'
            }
          ],
          inputConsumptions: [
            {
              consumptionId: 'c_bad',
              itemId: 'spray_x',
              cropCycleId: 'cyc_1',
              consumptionDate: '2026-11-25', // After 2026-11-15 expiry!
              unit: 'g',
              quantity: 120
            }
          ],
          inventoryWriteOffs: []
        }),
      /UNSAFE_BATCH_PROHIBITED/
    );

    // Explicit write-off preserves conservation without corrupting crop input consumption!
    const woRes = computeInventoryAndPayables({
      asOfDate: '2026-12-01',
      openingInventoryLots: [],
      inputPurchases: [
        {
          purchaseId: 'p_rec',
          itemId: 'spray_y',
          itemName: 'Bio Spray',
          itemCategory: 'PESTICIDE',
          batchLotId: 'LOT-REC',
          purchaseDate: '2026-11-01',
          expiryDate: '2027-05-01',
          recallWithdrawalStatus: 'RECALLED',
          unit: 'ml',
          quantity: 1000,
          totalCostPaise: '50000',
          supplier: 'BioCorp',
          paymentType: 'CASH'
        }
      ],
      inputConsumptions: [],
      inventoryWriteOffs: [
        {
          writeOffId: 'wo_1',
          itemId: 'spray_y',
          batchLotId: 'LOT-REC',
          writeOffDate: '2026-11-20',
          reason: 'RECALLED',
          unit: 'ml',
          quantity: 1000,
          writeOffValuePaise: '0'
        }
      ]
    });
    assert.equal(woRes.items[0].conservationCheckPassed, true);
    assert.equal(woRes.items[0].writtenOffValuePaise, '50000');
    assert.equal(woRes.items[0].remainingValuePaise, '0');
    assert.equal(woRes.items[0].cumulativeConsumptionValuePaise, '0');

    // Supplier payable settlement is strictly OPERATING_OUTFLOW / SUPPLIER_PAYABLE_SETTLEMENT
    const plan = buildCanonicalFarmPlan({
      asOfDate: '2026-11-18',
      farmProfile: { district: 'Haveri', taluk: 'Byadagi', openingCashBalancePaise: '1000000' },
      inputPurchases: [
        {
          purchaseId: 'p_cred',
          itemId: 'seed_1',
          itemName: 'BPT Seed',
          itemCategory: 'SEED',
          batchLotId: 'L_S1',
          purchaseDate: '2026-11-20',
          unit: 'kg',
          quantity: 30,
          totalCostPaise: '150000',
          supplier: 'Seed Kendra',
          paymentType: 'CREDIT',
          dueDate: '2027-01-10',
          settledDate: '2027-01-10',
          settledAmountPaise: '150000'
        }
      ]
    });
    const settlementEv = plan.ledgerTraceIndex.events.find(e => e.subtype === 'SUPPLIER_PAYABLE_SETTLEMENT')!;
    assert.equal(settlementEv.cashFlowCategory, 'OPERATING_OUTFLOW');
    assert.equal(settlementEv.amountPaise, '150000');
    assert.equal(plan.cashFlowForecast.totalFinancingCashFlowPaise, '0');
  });

  it('3. Harvested Produce Storage tracks immediate/stored/retained separately, posts zero revenue until stored sale, prevents negative stock, and carries post-horizon', () => {
    const res = computeHarvestAndSalesState({
      horizonExclusiveEndDate: '2027-11-18',
      harvestEvents: [
        {
          harvestEventId: 'harv_paddy_1',
          cropCycleId: 'cyc_pad',
          cropName: 'paddy',
          harvestDate: '2027-03-10',
          unit: 'quintal',
          harvestedQuantity: 50,
          soldImmediatelyQuantity: 10,
          transferredToStorageQuantity: 30,
          retainedHouseholdQuantity: 8,
          harvestLossQuantity: 2,
          storageLocation: 'Home Godown Bay 2',
          qualityGrade: 'Grade A',
          moistureObservations: '13.5%',
          storageLossesQuantity: 1,
          estimatedStoredUnitPricePaise: null // Unpriced -> UNAVAILABLE!
        }
      ],
      cropSales: [
        {
          saleId: 'sale_imm',
          cropCycleId: 'cyc_pad',
          harvestEventId: 'harv_paddy_1',
          saleDate: '2027-03-10',
          cropName: 'paddy',
          unit: 'quintal',
          quantitySold: 10,
          salePricePerUnitPaise: '220000',
          buyerName: 'APMC Trader 1',
          paymentType: 'IMMEDIATE_CASH'
        },
        {
          saleId: 'sale_later_stored',
          cropCycleId: 'cyc_pad',
          harvestEventId: 'harv_paddy_1',
          fromStoredBatchId: 'hbatch_harv_paddy_1',
          saleDate: '2027-06-15',
          cropName: 'paddy',
          unit: 'quintal',
          quantitySold: 15, // Remaining stored was 29 qtl -> leaves 14 qtl
          salePricePerUnitPaise: '240000',
          buyerName: 'Mill Co-op',
          paymentType: 'DELAYED_RECEIVABLE',
          expectedSettlementDate: '2027-07-05'
        }
      ]
    });

    const batch = res.batches[0];
    assert.equal(batch.valuationStatus, 'UNAVAILABLE');
    assert.equal(batch.storedValuationPaise, null);
    // Remaining = (30 stored - 1 storageLoss - 15 subsequent sold) = 14 qtl = 1400000000 mg
    assert.equal(batch.remainingStoredQuantityBase, '1400000000');
    assert.equal(batch.carriedBeyondHorizon, true);
    assert.deepEqual(batch.subsequentSaleIds, ['sale_later_stored']);

    // Overselling remaining stored produce must throw INSUFFICIENT_HARVESTED_STOCK
    assert.throws(
      () =>
        computeHarvestAndSalesState({
          horizonExclusiveEndDate: '2027-11-18',
          harvestEvents: [
            {
              harvestEventId: 'h_small',
              cropCycleId: 'c1',
              cropName: 'paddy',
              harvestDate: '2027-01-01',
              unit: 'quintal',
              harvestedQuantity: 10,
              soldImmediatelyQuantity: 0,
              transferredToStorageQuantity: 10,
              retainedHouseholdQuantity: 0
            }
          ],
          cropSales: [
            {
              saleId: 's_too_much',
              cropCycleId: 'c1',
              fromStoredBatchId: 'hbatch_h_small',
              saleDate: '2027-02-01',
              cropName: 'paddy',
              unit: 'quintal',
              quantitySold: 12,
              salePricePerUnitPaise: '220000',
              buyerName: 'Buyer',
              paymentType: 'IMMEDIATE_CASH'
            }
          ]
        }),
      /INSUFFICIENT_HARVESTED_STOCK/
    );
  });

  it('4. Enforces Idempotency-Key retries, payload-mismatch rejection (409), concurrent deduplication, Rx unsafe-batch block (422), and fail-closed 503 on mid-tx failure', async () => {
    const store = new InMemoryAuthoritativeStore();
    const gw = new FirebaseAdminGateway(store);
    gw.setTokenVerifier(async () => ({ uid: 'farmer_idem_1', role: 'farmer' }) as any);

    const app = createApp({ firebase: gw });
    const srv = await startTestServer(app);

    try {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ok_tok'
      };

      // 1. Missing Idempotency-Key rejected 400
      const noKey = await fetch(`${srv.baseUrl}/api/plan/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ farmProfile: { district: 'Haveri', taluk: 'Byadagi' } })
      });
      assert.equal(noKey.status, 400);

      // 2. Retryable generate with Idempotency-Key + Concurrent identical call
      const genBody = JSON.stringify({
        asOfDate: '2026-11-18',
        farmProfile: { district: 'Haveri', taluk: 'Byadagi', openingCashBalancePaise: '2000000' }
      });
      const [rA, rB] = await Promise.all([
        fetch(`${srv.baseUrl}/api/plan/generate`, {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': 'op-gen-1' },
          body: genBody
        }),
        fetch(`${srv.baseUrl}/api/plan/generate`, {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': 'op-gen-1' },
          body: genBody
        })
      ]);
      assert.equal(rA.status, 200);
      assert.equal(rB.status, 200);
      const dA = (await rA.json()) as any;
      const dB = (await rB.json()) as any;
      assert.equal(dA.planVersion, 1);
      assert.equal(dB.planVersion, 1);
      assert.ok(dA.idempotentReplay || dB.idempotentReplay);

      // 3. Reusing same Idempotency-Key with different payload -> 409
      const mismatch = await fetch(`${srv.baseUrl}/api/plan/generate`, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': 'op-gen-1' },
        body: JSON.stringify({
          asOfDate: '2026-11-18',
          farmProfile: { district: 'Haveri', taluk: 'Hangal', openingCashBalancePaise: '9999999' }
        })
      });
      assert.equal(mismatch.status, 409);

      // 4. Purchase an expired chemical lot & verify Leaf Diagnosis Rx linking rejects 422 UNSAFE_BATCH_PROHIBITED
      const purRes = await fetch(`${srv.baseUrl}/api/plan/inventory/purchase`, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': 'op-pur-exp-1' },
        body: JSON.stringify({
          purchase: {
            purchaseId: 'pur_rx_exp',
            itemId: 'tricyclazole_75_wp',
            itemName: 'Tricyclazole 75% WP',
            itemCategory: 'PESTICIDE',
            batchLotId: 'LOT-RX-EXP',
            purchaseDate: '2026-10-01',
            expiryDate: '2026-11-10',
            unit: 'g',
            quantity: 500,
            totalCostPaise: '60000',
            supplier: 'AgriMart',
            paymentType: 'CASH',
            treatmentId: 'tricyclazole_75_wp'
          }
        })
      });
      assert.equal(purRes.status, 200);

      const rxBlock = await fetch(`${srv.baseUrl}/api/plan/expenses/upsert`, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': 'op-rx-link-1' },
        body: JSON.stringify({
          expense: {
            expenseId: 'exp_rx_1',
            category: 'TREATMENT_RX',
            description: 'Tricyclazole spray',
            expenseDate: '2026-11-20',
            amountPaise: '60000',
            treatmentId: 'tricyclazole_75_wp',
            batchLotId: 'LOT-RX-EXP'
          }
        })
      });
      assert.equal(rxBlock.status, 422);

      // 5. Simulated mid-transaction DB failure -> fail-closed 503 with zero partial state bump, then retry succeeds!
      store.failNextWrite = true;
      const scenPayload = JSON.stringify({ scenarioId: 'scenario_a' });
      const failResp = await fetch(`${srv.baseUrl}/api/plan/scenarios/apply`, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': 'op-scen-retry-1' },
        body: scenPayload
      });
      assert.equal(failResp.status, 503);
      assert.equal((await store.getCurrentPlanState('farmer_idem_1'))?.latestVersion, 2); // No version leak!

      const retryResp = await fetch(`${srv.baseUrl}/api/plan/scenarios/apply`, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': 'op-scen-retry-1' },
        body: scenPayload
      });
      assert.equal(retryResp.status, 200);
      const retryData = (await retryResp.json()) as any;
      assert.equal(retryData.planVersion, 3);
      assert.equal(retryData.plan.appliedScenarioId, 'scenario_a');
    } finally {
      await srv.close();
    }
  });
});
