import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addPaiseStrings,
  subPaiseStrings,
  formatPaiseInr,
  rupeesInputToPaiseStr,
  computeBarHeightPercent,
  formatBaseQtyDisplay
} from '../lib/money.js';
import { OfflineQueueService, MemoryOfflineAdapter } from '../lib/offlineStore.js';

describe('Web BigInt Monetary Precision & Offline Plan Operation Queue', () => {
  it('formats and computes arithmetic strictly in BigInt without IEEE-754 or Long truncation', () => {
    const beyondSafeInt = '90071992547409930001'; // > 2^53 and > 2^63
    const added = addPaiseStrings(beyondSafeInt, '50000'); // + ₹500.00
    assert.equal(added, '90071992547409980001');

    const subtracted = subPaiseStrings(added, '50000');
    assert.equal(subtracted, beyondSafeInt);

    // ₹900,719,925,474,099,800.01 -> exact paise .01 preserved without precision loss
    const formatted = formatPaiseInr('90071992547409980001');
    assert.ok(formatted.endsWith('01'));
    assert.ok(formatted.startsWith('₹'));

    // Exact decimal rupee parsing without float multiplication
    assert.equal(rupeesInputToPaiseStr('12400.50'), '1240050');
    assert.equal(rupeesInputToPaiseStr('-50000.05'), '-5000005');
    assert.equal(formatPaiseInr(null), 'UNAVAILABLE');
    assert.equal(formatPaiseInr('-1240000'), '-₹12,400');

    // Huge chart scaling ratio via BigInt
    assert.equal(computeBarHeightPercent('5000000000000000000', 10000000000000000000n), 50);

    // Physical unit display
    assert.equal(formatBaseQtyDisplay('1500000000', 'mg'), '1,500 kg');
  });

  it('persists LOCAL_DRAFT and enqueues idempotent clientOperationId ops offline, flushing cleanly once online', async () => {
    const adapter = new MemoryOfflineAdapter();
    const svc = new OfflineQueueService(adapter);

    await svc.savePlanDraft({
      draftKey: 'active_plan_draft',
      ownerUid: null,
      syncState: 'LOCAL_DRAFT',
      planVersion: null,
      updatedAt: new Date().toISOString(),
      requestPayload: { farmProfile: { district: 'Haveri', taluk: 'Byadagi' }, cropCycles: [] },
      cachedResponse: null
    });

    const draft = await svc.getPlanDraft('active_plan_draft');
    assert.equal(draft?.syncState, 'LOCAL_DRAFT');
    assert.equal(draft?.ownerUid, null);

    const op1 = await svc.enqueuePlanOperation({
      clientOperationId: 'op_uuid_1',
      endpoint: '/api/plan/expenses/upsert',
      method: 'POST',
      payload: { expense: { expenseId: 'e1', amountPaise: '450000' } },
      createdAt: '2026-11-18T10:00:00.000Z'
    });
    const op2 = await svc.enqueuePlanOperation({
      clientOperationId: 'op_uuid_2',
      endpoint: '/api/plan/sales',
      method: 'POST',
      payload: { sale: { saleId: 's1' } },
      createdAt: '2026-11-18T10:01:00.000Z'
    });
    assert.equal(op1.clientOperationId, 'op_uuid_1');
    assert.equal(op2.clientOperationId, 'op_uuid_2');

    const sentKeys: string[] = [];
    const flushRes = await svc.flushPlanOperationsQueue(async op => {
      sentKeys.push(op.clientOperationId);
      return { ok: true };
    });

    assert.deepEqual(sentKeys, ['op_uuid_1', 'op_uuid_2']);
    assert.deepEqual(flushRes.synced, ['op_uuid_1', 'op_uuid_2']);
    assert.equal(flushRes.failed.length, 0);
    assert.equal((await svc.listPendingPlanOperations()).length, 0);
  });
});
