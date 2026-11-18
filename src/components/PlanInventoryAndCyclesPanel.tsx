import React, { useState } from 'react';
import { formatBaseQtyDisplay, formatPaiseInr, rupeesInputToPaiseStr } from '../lib/money';

interface PanelProps {
  plan: any;
  onCommitMutation: (endpoint: string, payload: any) => Promise<any>;
  onOpenTrace: (title: string, traceIds: string[]) => void;
}

export const PlanInventoryAndCyclesPanel: React.FC<PanelProps> = ({
  plan,
  onCommitMutation,
  onOpenTrace
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Stored produce quick sale dialog state
  const [sellingBatch, setSellingBatch] = useState<any | null>(null);
  const [saleQty, setSaleQty] = useState<string>('5');
  const [salePriceInr, setSalePriceInr] = useState<string>('2400');
  const [saleBuyer, setSaleBuyer] = useState<string>('APMC Trader');
  const [salePayType, setSalePayType] = useState<'IMMEDIATE_CASH' | 'DELAYED_RECEABLE'>('IMMEDIATE_CASH');

  // Consume stock shortage prompt
  const [shortagePending, setShortagePending] = useState<any | null>(null);

  // Actuals quick entry state
  const [actualType, setActualType] = useState<string>('DIRECT_LABOUR');
  const [actualAmountInr, setActualAmountInr] = useState<string>('');
  const [actualDate, setActualDate] = useState<string>(new Date().toISOString().slice(0, 10));

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleStoredSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellingBatch) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const pricePaise = rupeesInputToPaiseStr(salePriceInr);
    const qty = Number(saleQty);
    if (!pricePaise || !Number.isFinite(qty) || qty <= 0) {
      setErrorMsg('Enter valid positive quantity and rupee unit price.');
      return;
    }
    try {
      await onCommitMutation('/api/plan/sales', {
        sale: {
          saleId: `sale_stored_${Date.now()}`,
          cropCycleId: sellingBatch.cropCycleId,
          harvestEventId: sellingBatch.harvestEventId,
          fromStoredBatchId: sellingBatch.batchId,
          saleDate: todayIso,
          cropName: sellingBatch.cropName,
          unit: sellingBatch.unit || 'quintal',
          quantitySold: qty,
          salePricePerUnitPaise: pricePaise,
          buyerName: saleBuyer || 'APMC Buyer',
          paymentType: salePayType,
          expectedSettlementDate: salePayType === 'DELAYED_RECEABLE' ? todayIso : null
        }
      });
      setSellingBatch(null);
      setStatusMsg('Stored crop sale recorded authoritatively.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record stored produce sale');
    }
  };

  const handleWriteOffBatch = async (item: any, batch: any) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onCommitMutation('/api/plan/inventory/write-off', {
        writeOff: {
          writeOffId: `wo_${Date.now()}`,
          itemId: item.itemId,
          batchLotId: batch.batchLotId,
          writeOffDate: todayIso,
          reason:
            batch.recallWithdrawalStatus !== 'ACTIVE'
              ? 'RECALLED'
              : batch.physicalCondition === 'DAMAGED'
              ? 'DAMAGED'
              : 'EXPIRED',
          unit: item.baseUnit,
          quantity: Number(batch.availableQuantityBase),
          writeOffValuePaise: '0',
          notes: `Write-off for batch ${batch.batchLotId}`
        }
      });
      setStatusMsg(`Wrote off unsafe/expired batch ${batch.batchLotId}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Write-off failed');
    }
  };

  const handleConsumeSampleBatch = async (item: any, confirmShortage = false) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const firstCycleId = plan?.cropCycleProfitability?.cycles?.[0]?.cropCycleId || null;
    const payload = {
      consumption: {
        consumptionId: `cons_${Date.now()}`,
        itemId: item.itemId,
        cropCycleId: firstCycleId,
        consumptionDate: todayIso,
        unit: item.baseUnit,
        quantity: 1000
      },
      confirmShortage
    };
    try {
      await onCommitMutation('/api/plan/inventory/consume', payload);
      setShortagePending(null);
      setStatusMsg(`Recorded FEFO consumption for ${item.itemName}.`);
    } catch (err: any) {
      if (err?.status === 409 && err?.payload?.error === 'STOCK_SHORTAGE') {
        setShortagePending({ item, message: err.payload.message });
      } else {
        setErrorMsg(err?.message || 'Consumption blocked by FEFO safety check');
      }
    }
  };

  const handleSettleReceivable = async (recv: any) => {
    setErrorMsg(null);
    try {
      await onCommitMutation('/api/plan/receivables/settle', {
        saleId: recv.linkedSaleId,
        settlementId: `rset_${Date.now()}`,
        settlementDate: todayIso,
        amountPaise: recv.outstandingPaise,
        note: 'Settled from Farm Plan'
      });
      setStatusMsg(`Settled buyer receivable ${recv.buyerName}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Receivable settlement failed');
    }
  };

  const handleSettlePayable = async (pay: any) => {
    setErrorMsg(null);
    try {
      await onCommitMutation('/api/plan/payables/settle', {
        purchaseId: pay.linkedPurchaseId,
        settledDate: todayIso,
        amountPaise: pay.outstandingPaise
      });
      setStatusMsg(`Settled supplier payable (${pay.supplier}) as OPERATING_OUTFLOW.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Payable settlement failed');
    }
  };

  const handleRecordActual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const paise = rupeesInputToPaiseStr(actualAmountInr);
    if (!paise) {
      setErrorMsg('Enter a valid rupee amount for actual entry.');
      return;
    }
    try {
      await onCommitMutation('/api/plan/actuals', {
        actual: {
          actualId: `act_${Date.now()}`,
          actualDate,
          type: actualType,
          amountPaise: paise,
          cropCycleId: plan?.cropCycleProfitability?.cycles?.[0]?.cropCycleId || null
        }
      });
      setActualAmountInr('');
      setStatusMsg('Actual entry recorded and variance recalculated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record actual');
    }
  };

  const storedBatches: any[] = plan?.harvestedProduceSummary?.batches || [];
  const invItems: any[] = plan?.inputInventorySummary?.items || [];
  const unsafeAlerts: any[] = plan?.inputInventorySummary?.unsafeBatchAlerts || [];
  const shortages: any[] = plan?.stockShortages || [];
  const receivables: any[] = (plan?.receivablesAndPayablesSummary?.receivables || []).filter(
    (r: any) => r.status !== 'SETTLED'
  );
  const payables: any[] = (plan?.receivablesAndPayablesSummary?.payables || []).filter(
    (p: any) => p.status !== 'SETTLED'
  );
  const postHorizon = plan?.postHorizonCommitments;

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="p-2.5 bg-pastel-mint border-2 border-ink rounded-lg font-mono text-[11px] font-bold text-ink">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-2.5 bg-pastel-pink border-2 border-ink rounded-lg font-mono text-[11px] font-bold text-ink">
          {errorMsg}
        </div>
      )}

      {/* SHORTAGE CONFIRMATION PROMPT */}
      {shortagePending && (
        <div className="p-3 bg-pastel-butter border-2 border-ink rounded-xl font-mono text-xs space-y-2 shadow-sticker">
          <div className="font-bold text-ink">STOCK SHORTAGE WARNING ({shortagePending.item.itemName})</div>
          <p className="text-[11px] text-ink/90">{shortagePending.message}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleConsumeSampleBatch(shortagePending.item, true)}
              className="flex-1 py-2 bg-hot-coral text-cream border border-ink rounded font-bold text-[10px]"
            >
              Confirm Shortfall &amp; Proceed
            </button>
            <button
              type="button"
              onClick={() => setShortagePending(null)}
              className="px-3 py-2 bg-white border border-ink rounded font-bold text-[10px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* STORED HARVESTED PRODUCE PANEL */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-peach border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <span className="font-bold text-ink">HARVESTED_PRODUCE_STORAGE.DAT</span>
          <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold">
            {storedBatches.length} LOTS
          </span>
        </div>
        <div className="p-3 space-y-2 font-mono text-[11px]">
          {storedBatches.length === 0 ? (
            <div className="text-[#555]">No harvested produce lots stored yet.</div>
          ) : (
            storedBatches.map(b => (
              <div key={b.batchId} className="p-2.5 bg-cream border border-ink rounded-lg space-y-1">
                <div className="flex items-center justify-between font-bold text-ink">
                  <span>{b.cropName.toUpperCase()} · {b.storageLocation || 'Farm Store'}</span>
                  <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink rounded text-[9px]">
                    {b.valuationStatus}
                  </span>
                </div>
                <div className="text-[10px] text-[#444]">
                  Stored Remaining: <strong>{formatBaseQtyDisplay(b.remainingStoredQuantityBase, b.baseUnit)}</strong> ·
                  Household Retained: {formatBaseQtyDisplay(b.retainedHouseholdQuantityBase, b.baseUnit)}
                </div>
                <div className="text-[10px] text-[#444]">
                  Valuation:{' '}
                  <strong>
                    {b.valuationStatus === 'VALUED'
                      ? formatPaiseInr(b.storedValuationPaise)
                      : 'UNAVAILABLE (unpriced physical stock)'}
                  </strong>
                  {b.carriedBeyondHorizon && ' · Carries beyond horizon'}
                </div>
                {BigInt(b.remainingStoredQuantityBase || '0') > 0n && (
                  <button
                    type="button"
                    onClick={() => setSellingBatch(b)}
                    className="mt-1 px-2.5 py-1 bg-white border border-ink rounded font-bold text-[10px] hover:bg-pastel-butter"
                  >
                    Sell From Stored Lot →
                  </button>
                )}
              </div>
            ))
          )}

          {sellingBatch && (
            <form onSubmit={handleStoredSaleSubmit} className="p-3 bg-pastel-butter/40 border-2 border-ink rounded-lg space-y-2">
              <div className="font-bold text-ink">SELL STORED {sellingBatch.cropName.toUpperCase()}</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={saleQty}
                  onChange={e => setSaleQty(e.target.value)}
                  placeholder={`Qty (${sellingBatch.unit})`}
                  className="px-2 py-1.5 bg-white border border-ink rounded text-xs"
                />
                <input
                  type="text"
                  value={salePriceInr}
                  onChange={e => setSalePriceInr(e.target.value)}
                  placeholder="Price ₹/unit"
                  className="px-2 py-1.5 bg-white border border-ink rounded text-xs"
                />
              </div>
              <input
                type="text"
                value={saleBuyer}
                onChange={e => setSaleBuyer(e.target.value)}
                placeholder="Buyer / APMC Trader"
                className="w-full px-2 py-1.5 bg-white border border-ink rounded text-xs"
              />
              <select
                value={salePayType}
                onChange={e => setSalePayType(e.target.value as any)}
                className="w-full px-2 py-1.5 bg-white border border-ink rounded text-xs"
              >
                <option value="IMMEDIATE_CASH">Immediate Cash Receipt</option>
                <option value="DELAYED_RECEABLE">Delayed Buyer Receivable</option>
              </select>
              <div className="flex gap-2">
                <button type="submit" className="flex-1 py-1.5 bg-hot-coral text-cream border border-ink rounded font-bold text-[10px]">
                  Record Stored Sale
                </button>
                <button
                  type="button"
                  onClick={() => setSellingBatch(null)}
                  className="px-3 py-1.5 bg-white border border-ink rounded font-bold text-[10px]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* FEFO INPUT INVENTORY & BATCH GOVERNANCE */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <span className="font-bold text-ink">FEFO_INPUT_BATCHES.SYS</span>
          <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold">
            {invItems.length} ITEMS
          </span>
        </div>
        <div className="p-3 space-y-2 font-mono text-[11px]">
          {unsafeAlerts.map((a, idx) => (
            <div key={idx} className="p-2 bg-pastel-pink border border-ink rounded text-[10px] font-bold text-ink">
              BLOCKED BATCH ALERT: {a.reason}
            </div>
          ))}
          {shortages.map((s, idx) => (
            <div key={idx} className="p-2 bg-pastel-butter border border-ink rounded text-[10px] font-bold text-ink">
              STOCK SHORTAGE: {s.message}
            </div>
          ))}
          {invItems.length === 0 ? (
            <div className="text-[#555]">No seeds, fertilizers, or pesticides in stock yet.</div>
          ) : (
            invItems.map(item => (
              <div key={item.itemId} className="p-2.5 bg-cream border border-ink rounded-lg space-y-1.5">
                <div className="flex items-center justify-between font-bold text-ink">
                  <span>{item.itemName} ({item.itemCategory})</span>
                  <span className="text-[10px]">
                    Rem: {formatPaiseInr(item.remainingValuePaise)}
                  </span>
                </div>
                <div className="text-[10px] text-[#444]">
                  Stock: <strong>{formatBaseQtyDisplay(item.remainingQuantityBase, item.baseUnit)}</strong> ·
                  Avg Cost/{item.baseUnit}: ₹{item.movingWeightedAvgUnitCostPerBasePaiseDisplay} ·
                  Conservation: {item.conservationCheckPassed ? 'OK' : 'WARN'}
                </div>
                <div className="space-y-1">
                  {(item.batches || []).map((b: any) => {
                    const isUnsafe =
                      b.physicalCondition === 'EXPIRED' ||
                      b.physicalCondition === 'DAMAGED' ||
                      b.recallWithdrawalStatus !== 'ACTIVE';
                    return (
                      <div
                        key={b.batchLotId}
                        className={`p-1.5 border border-ink rounded flex items-center justify-between text-[10px] ${
                          isUnsafe ? 'bg-pastel-pink/60' : b.physicalCondition === 'NEAR_EXPIRY' ? 'bg-pastel-butter/60' : 'bg-white'
                        }`}
                      >
                        <div>
                          <div className="font-bold">{b.batchLotId} · {b.physicalCondition} {b.recallWithdrawalStatus !== 'ACTIVE' ? `(${b.recallWithdrawalStatus})` : ''}</div>
                          <div>Exp: {b.expiryDate || 'N/A'} · Avail: {formatBaseQtyDisplay(b.availableQuantityBase, b.baseUnit)}</div>
                        </div>
                        {isUnsafe && BigInt(b.availableQuantityBase || '0') > 0n && (
                          <button
                            type="button"
                            onClick={() => handleWriteOffBatch(item, b)}
                            className="px-2 py-1 bg-hot-coral text-cream border border-ink rounded font-bold text-[9px]"
                          >
                            Write Off
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* RECEIVABLES & SUPPLIER PAYABLES */}
      {(receivables.length > 0 || payables.length > 0) && (
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-lavender border-b-2 border-ink flex items-center justify-between font-mono text-xs">
            <span className="font-bold text-ink">RECEIVABLES &amp; PAYABLES</span>
            <span className="text-[10px] font-bold">
              Recv: {formatPaiseInr(plan.receivablesAndPayablesSummary?.openReceivablesPaise)} · Pay:{' '}
              {formatPaiseInr(plan.receivablesAndPayablesSummary?.openPayablesPaise)}
            </span>
          </div>
          <div className="p-3 space-y-2 font-mono text-[10px]">
            {receivables.map(r => (
              <div key={r.receivableId} className="p-2 bg-cream border border-ink rounded flex items-center justify-between">
                <div>
                  <div className="font-bold text-ink">Buyer Receivable: {r.buyerName}</div>
                  <div>Outstanding: {formatPaiseInr(r.outstandingPaise)} · Due: {r.expectedSettlementDate || 'Unset'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSettleReceivable(r)}
                  className="px-2 py-1 bg-pastel-mint border border-ink rounded font-bold text-ink"
                >
                  Settle Receipt
                </button>
              </div>
            ))}
            {payables.map(p => (
              <div key={p.payableId} className="p-2 bg-cream border border-ink rounded flex items-center justify-between">
                <div>
                  <div className="font-bold text-ink">Trade Payable: {p.supplier}</div>
                  <div>Outstanding: {formatPaiseInr(p.outstandingPaise)} · Due: {p.dueDate || 'Unset'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSettlePayable(p)}
                  className="px-2 py-1 bg-pastel-butter border border-ink rounded font-bold text-ink"
                >
                  Pay Supplier
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FEASIBILITY DIAGNOSTICS & POST-HORIZON */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker p-3.5 space-y-2.5 font-mono text-xs">
        <div className="flex items-center justify-between font-bold text-ink">
          <span>FEASIBILITY_CHECKS.SYS</span>
          <span className="px-2 py-0.5 bg-pastel-butter border border-ink rounded text-[10px]">
            {plan?.feasibility?.overall || 'UNKNOWN'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[10px]">
          {(['land', 'water', 'labour', 'calendar', 'capital'] as const).map(key => {
            const item = plan?.feasibility?.[key];
            if (!item) return null;
            return (
              <div key={key} className="p-2 bg-cream border border-ink rounded">
                <div className="flex justify-between font-bold uppercase text-ink">
                  <span>{key}</span>
                  <span>{item.status}</span>
                </div>
                <div className="text-[#555] mt-0.5 leading-tight">{item.details?.[0] || ''}</div>
              </div>
            );
          })}
        </div>
        {postHorizon && (postHorizon.events?.length || 0) > 0 && (
          <div className="p-2.5 bg-pastel-lavender/30 border border-ink rounded text-[10px] space-y-1">
            <div className="flex items-center justify-between font-bold text-ink">
              <span>POST-HORIZON CARRYOVERS ({postHorizon.events.length})</span>
              <button
                type="button"
                onClick={() =>
                  onOpenTrace(
                    'Post-Horizon Commitments',
                    (postHorizon.events || []).map((e: any) => e.ledgerEventId)
                  )
                }
                className="underline font-bold"
              >
                Inspect Events →
              </button>
            </div>
            <div>
              Cash In: {formatPaiseInr(postHorizon.expectedCashInflowsPaise)} · Accrual Cost:{' '}
              {formatPaiseInr(postHorizon.expectedAccrualCostPaise)}
            </div>
          </div>
        )}
      </section>

      {/* ACTUALS & VARIANCE TRACKER */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <span className="font-bold text-ink">ACTUALS_VS_PLAN_VARIANCE</span>
          <span className="text-[10px] font-bold">{plan?.actualsSummary?.recordedCount || 0} LOGGED</span>
        </div>
        <form onSubmit={handleRecordActual} className="p-3 space-y-2 font-mono text-xs">
          <div className="grid grid-cols-3 gap-1.5">
            <select
              value={actualType}
              onChange={e => setActualType(e.target.value)}
              className="col-span-2 px-2 py-1.5 bg-cream border border-ink rounded text-[10px]"
            >
              <option value="DIRECT_LABOUR">Direct Labour Spend</option>
              <option value="BUYER_RECEIPT">Buyer Cash Receipt</option>
              <option value="SUPPLIER_PAYMENT">Supplier Cash Payment</option>
              <option value="CROP_SALE">Actual Crop Sale</option>
              <option value="MILK_OR_LIVESTOCK_RECEIPT">Milk / Livestock Receipt</option>
            </select>
            <input
              type="date"
              value={actualDate}
              onChange={e => setActualDate(e.target.value)}
              className="px-1.5 py-1.5 bg-cream border border-ink rounded text-[10px]"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={actualAmountInr}
              onChange={e => setActualAmountInr(e.target.value)}
              placeholder="Actual amount ₹"
              className="flex-1 px-2.5 py-1.5 bg-cream border border-ink rounded text-xs"
            />
            <button type="submit" className="px-3 py-1.5 bg-hot-coral text-cream border border-ink rounded font-bold text-[10px]">
              Record Actual
            </button>
          </div>
          {(plan?.varianceSummary || []).length > 0 && (
            <div className="space-y-1 pt-1 border-t border-ink/20 text-[10px]">
              {plan.varianceSummary.map((v: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className="font-bold">{v.metric}</span>
                  <span>
                    Plan {formatPaiseInr(v.plannedPaise)} vs Act {formatPaiseInr(v.actualPaise)} (
                    {formatPaiseInr(v.variancePaise, { showPlus: true })})
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </section>
    </div>
  );
};
