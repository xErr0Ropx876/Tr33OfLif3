import {
  parseBigIntStrict,
  type BatchConsumptionAllocation,
  type DecimalPaiseString,
  type InputBatchRecord,
  type InputConsumptionRecord,
  type InputPurchaseRecord,
  type InventoryBaseUnit,
  type InventoryItemSummary,
  type InventoryUnit,
  type InventoryWriteOffRecord,
  type StockShortageWarning,
  type SupplierPayableRecord
} from './planning-types.js';

export function getUnitDimension(unit: InventoryUnit): 'MASS' | 'VOLUME' | 'COUNT' {
  switch (unit) {
    case 'mg':
    case 'g':
    case 'kg':
    case 'quintal':
    case 'ton':
      return 'MASS';
    case 'ml':
    case 'l':
      return 'VOLUME';
    case 'count':
      return 'COUNT';
  }
}

export function getCanonicalBaseUnit(unit: InventoryUnit): InventoryBaseUnit {
  const dim = getUnitDimension(unit);
  if (dim === 'MASS') return 'mg';
  if (dim === 'VOLUME') return 'ml';
  return 'count';
}

export function getMassOrVolMultiplierToBase(unit: InventoryUnit): bigint {
  switch (unit) {
    case 'mg':
      return 1n;
    case 'g':
      return 1_000n;
    case 'kg':
      return 1_000_000n;
    case 'quintal':
      return 100_000_000n;
    case 'ton':
      return 1_000_000_000n;
    case 'ml':
      return 1n;
    case 'l':
      return 1_000n;
    case 'count':
      return 1n;
  }
}

/**
 * Converts a finite positive quantity into canonical integer base units (mg, ml, count) using BigInt.
 * Rejects cross-dimension conversion (e.g., kg <-> l) unless densityVerified === true with densityGramsPerMl > 0.
 */
export function convertQuantityToBaseBigInt(params: {
  quantity: number;
  fromUnit: InventoryUnit;
  targetBaseUnit: InventoryBaseUnit;
  densityGramsPerMl?: number | null;
  densityVerified?: boolean;
}): bigint {
  const { quantity, fromUnit, targetBaseUnit, densityGramsPerMl, densityVerified } = params;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error(`INVALID_QUANTITY: '${quantity}' must be a positive finite number`);
  }

  const fromBase = getCanonicalBaseUnit(fromUnit);
  const scaleFactor = 1_000_000n;
  const scaledMicroQty = BigInt(Math.round(quantity * Number(scaleFactor)));
  const unitMult = getMassOrVolMultiplierToBase(fromUnit);
  const nativeBaseQty = (scaledMicroQty * unitMult) / scaleFactor;

  if (fromBase === targetBaseUnit) {
    return nativeBaseQty > 0n ? nativeBaseQty : 1n;
  }

  if (fromBase === 'count' || targetBaseUnit === 'count') {
    throw new Error(`INCOMPATIBLE_INVENTORY_UNITS: cannot convert '${fromUnit}' to '${targetBaseUnit}'`);
  }

  if (!densityVerified || !densityGramsPerMl || !Number.isFinite(densityGramsPerMl) || densityGramsPerMl <= 0) {
    throw new Error(
      `DENSITY_REQUIRED_FOR_MASS_VOLUME_CONVERSION: cannot convert '${fromUnit}' to '${targetBaseUnit}' without verified densityGramsPerMl`
    );
  }

  // 1 ml * densityGramsPerMl = densityGramsPerMl grams = (densityGramsPerMl * 1000) mg
  const mgPerMlScaled = BigInt(Math.round(densityGramsPerMl * 1000 * 1000)); // * 1000 scale for precision
  if (fromBase === 'mg') {
    // nativeBaseQty is mg -> ml = (mg * 1000) / mgPerMlScaled
    const ml = (nativeBaseQty * 1000n) / mgPerMlScaled;
    return ml > 0n ? ml : 1n;
  }
  // nativeBaseQty is ml -> mg = (ml * mgPerMlScaled) / 1000
  const mg = (nativeBaseQty * mgPerMlScaled) / 1000n;
  return mg > 0n ? mg : 1n;
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = Date.parse(`${earlierIso}T00:00:00Z`);
  const b = Date.parse(`${laterIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function evaluateBatchPhysicalCondition(
  batch: {
    expiryDate: string | null;
    recallWithdrawalStatus: 'ACTIVE' | 'RECALLED' | 'WITHDRAWN';
    physicalCondition: 'USABLE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'DAMAGED' | 'WRITTEN_OFF';
  },
  asOfDate: string,
  nearExpiryThresholdDays = 30
): 'USABLE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'DAMAGED' | 'WRITTEN_OFF' {
  if (batch.physicalCondition === 'DAMAGED' || batch.physicalCondition === 'WRITTEN_OFF') {
    return batch.physicalCondition;
  }
  if (batch.expiryDate) {
    const diff = daysBetweenIso(asOfDate, batch.expiryDate);
    if (diff < 0) return 'EXPIRED';
    if (diff <= nearExpiryThresholdDays) return 'NEAR_EXPIRY';
  }
  return 'USABLE';
}

export function isBatchEligibleForConsumption(
  batch: InputBatchRecord,
  consumptionDate: string
): { eligible: boolean; blockReason?: string } {
  if (batch.recallWithdrawalStatus === 'RECALLED' || batch.recallWithdrawalStatus === 'WITHDRAWN') {
    return { eligible: false, blockReason: `Batch '${batch.batchLotId}' is ${batch.recallWithdrawalStatus}` };
  }
  if (batch.physicalCondition === 'DAMAGED' || batch.physicalCondition === 'WRITTEN_OFF') {
    return { eligible: false, blockReason: `Batch '${batch.batchLotId}' is marked ${batch.physicalCondition}` };
  }
  if (batch.expiryDate && batch.expiryDate < consumptionDate) {
    return {
      eligible: false,
      blockReason: `Batch '${batch.batchLotId}' expired on ${batch.expiryDate} (before ${consumptionDate})`
    };
  }
  if (parseBigIntStrict(batch.availableQuantityBase, 'availableQuantityBase') <= 0n) {
    return { eligible: false, blockReason: `Batch '${batch.batchLotId}' has zero remaining balance` };
  }
  return { eligible: true };
}

export interface InventoryEngineResult {
  items: InventoryItemSummary[];
  allocations: BatchConsumptionAllocation[];
  writeOffs: InventoryWriteOffRecord[];
  payables: SupplierPayableRecord[];
  stockShortages: StockShortageWarning[];
  unsafeBatchAlerts: Array<{ itemId: string; batchLotId: string; reason: string; treatmentId?: string | null }>;
  allConservationChecksPassed: boolean;
}

interface TimelineOp {
  date: string;
  orderWeight: number; // 0 = opening, 1 = purchase, 2 = consumption, 3 = write-off
  kind: 'OPENING' | 'PURCHASE' | 'CONSUME' | 'WRITE_OFF';
  payload: any;
}

export function computeInventoryAndPayables(params: {
  asOfDate: string;
  nearExpiryThresholdDays?: number;
  strictUnsafeBatchReject?: boolean;
  strictShortageReject?: boolean;
  openingInventoryLots: InputPurchaseRecord[];
  inputPurchases: InputPurchaseRecord[];
  inputConsumptions: InputConsumptionRecord[];
  inventoryWriteOffs: InventoryWriteOffRecord[];
}): InventoryEngineResult {
  const nearExpiryDays = params.nearExpiryThresholdDays ?? 30;

  // Group metadata by itemId to determine each item's canonical baseUnit
  const itemMeta = new Map<
    string,
    {
      itemName: string;
      itemCategory: InputPurchaseRecord['itemCategory'];
      baseUnit: InventoryBaseUnit;
    }
  >();

  for (const lot of [...params.openingInventoryLots, ...params.inputPurchases]) {
    const baseUnit = getCanonicalBaseUnit(lot.unit);
    const existing = itemMeta.get(lot.itemId);
    if (!existing) {
      itemMeta.set(lot.itemId, {
        itemName: lot.itemName,
        itemCategory: lot.itemCategory,
        baseUnit
      });
    } else if (existing.baseUnit !== baseUnit && (!lot.densityVerified || !lot.densityGramsPerMl)) {
      throw new Error(
        `INCOMPATIBLE_INVENTORY_UNITS: item '${lot.itemId}' mixes ${existing.baseUnit} and ${lot.unit} without verified density`
      );
    }
  }

  // Payables created by purchases
  const payables: SupplierPayableRecord[] = [];
  for (const p of params.inputPurchases) {
    const total = parseBigIntStrict(p.totalCostPaise, 'totalCostPaise');
    if (p.paymentType === 'CREDIT' || p.paymentType === 'PARTIAL') {
      const down = p.downPaymentPaise ? parseBigIntStrict(p.downPaymentPaise, 'downPaymentPaise') : 0n;
      if (down > total) {
        throw new Error(`INVALID_PURCHASE_DOWN_PAYMENT: downPayment exceeds totalCost on '${p.purchaseId}'`);
      }
      const initialPayable = total - down;
      const settled = p.settledAmountPaise ? parseBigIntStrict(p.settledAmountPaise, 'settledAmountPaise') : 0n;
      if (settled > initialPayable) {
        throw new Error(`OVER_SETTLED_PAYABLE: settledAmount exceeds payable on '${p.purchaseId}'`);
      }
      const outstanding = initialPayable - settled;
      payables.push({
        payableId: `pay_${p.purchaseId}`,
        linkedPurchaseId: p.purchaseId,
        itemId: p.itemId,
        supplier: p.supplier,
        purchaseDate: p.purchaseDate,
        dueDate: p.dueDate || null,
        initialAmountPaise: initialPayable.toString(10),
        settledAmountPaise: settled.toString(10),
        outstandingPaise: outstanding.toString(10),
        status: outstanding === 0n ? 'SETTLED' : settled > 0n ? 'PARTIAL' : 'OPEN'
      });
    }
  }

  // Per-item chronological execution
  const itemIds = new Set<string>([
    ...params.openingInventoryLots.map(x => x.itemId),
    ...params.inputPurchases.map(x => x.itemId),
    ...params.inputConsumptions.map(x => x.itemId),
    ...params.inventoryWriteOffs.map(x => x.itemId)
  ]);

  const itemSummaries: InventoryItemSummary[] = [];
  const allAllocations: BatchConsumptionAllocation[] = [];
  const allWriteOffs: InventoryWriteOffRecord[] = [];
  const allShortages: StockShortageWarning[] = [];
  const unsafeBatchAlerts: Array<{ itemId: string; batchLotId: string; reason: string; treatmentId?: string | null }> = [];
  let allConservationChecksPassed = true;

  for (const itemId of itemIds) {
    const meta = itemMeta.get(itemId);
    const ops: TimelineOp[] = [];

    for (const o of params.openingInventoryLots.filter(x => x.itemId === itemId)) {
      ops.push({ date: o.purchaseDate, orderWeight: 0, kind: 'OPENING', payload: o });
    }
    for (const p of params.inputPurchases.filter(x => x.itemId === itemId)) {
      ops.push({ date: p.purchaseDate, orderWeight: 1, kind: 'PURCHASE', payload: p });
    }
    for (const c of params.inputConsumptions.filter(x => x.itemId === itemId)) {
      ops.push({ date: c.consumptionDate, orderWeight: 2, kind: 'CONSUME', payload: c });
    }
    for (const w of params.inventoryWriteOffs.filter(x => x.itemId === itemId)) {
      ops.push({ date: w.writeOffDate, orderWeight: 3, kind: 'WRITE_OFF', payload: w });
    }

    ops.sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.orderWeight - b.orderWeight));

    const inferredMeta =
      meta ||
      ({
        itemName: itemId,
        itemCategory: 'OTHER',
        baseUnit: getCanonicalBaseUnit(
          (params.inputConsumptions.find(x => x.itemId === itemId)?.unit || 'kg') as InventoryUnit
        )
      } as const);

    let runningQtyBase = 0n;
    let runningValPaise = 0n;
    let openingQtyBase = 0n;
    let openingValPaise = 0n;
    let purchasedQtyBase = 0n;
    let purchasedValPaise = 0n;
    let consumedQtyBase = 0n;
    let consumedValPaise = 0n;
    let writtenOffQtyBase = 0n;
    let writtenOffValPaise = 0n;

    interface InternalBatch {
      rec: InputBatchRecord;
      avail: bigint;
      orig: bigint;
    }
    const batches: InternalBatch[] = [];
    const itemAllocations: BatchConsumptionAllocation[] = [];
    const itemWriteOffs: InventoryWriteOffRecord[] = [];

    for (const op of ops) {
      if (op.kind === 'OPENING' || op.kind === 'PURCHASE') {
        const p = op.payload as InputPurchaseRecord;
        const qtyBase = convertQuantityToBaseBigInt({
          quantity: p.quantity,
          fromUnit: p.unit,
          targetBaseUnit: inferredMeta.baseUnit,
          densityGramsPerMl: p.densityGramsPerMl,
          densityVerified: p.densityVerified
        });
        const costPaise = parseBigIntStrict(p.totalCostPaise, 'totalCostPaise');

        runningQtyBase += qtyBase;
        runningValPaise += costPaise;
        if (op.kind === 'OPENING') {
          openingQtyBase += qtyBase;
          openingValPaise += costPaise;
        } else {
          purchasedQtyBase += qtyBase;
          purchasedValPaise += costPaise;
        }

        const initialCond = evaluateBatchPhysicalCondition(
          {
            expiryDate: p.expiryDate || null,
            recallWithdrawalStatus: p.recallWithdrawalStatus || 'ACTIVE',
            physicalCondition: p.physicalCondition === 'DAMAGED' ? 'DAMAGED' : 'USABLE'
          },
          params.asOfDate,
          nearExpiryDays
        );

        batches.push({
          orig: qtyBase,
          avail: qtyBase,
          rec: {
            itemId: p.itemId,
            itemName: p.itemName,
            itemCategory: p.itemCategory,
            batchLotId: p.batchLotId,
            purchaseDate: p.purchaseDate,
            expiryDate: p.expiryDate || null,
            baseUnit: inferredMeta.baseUnit,
            originalQuantityBase: qtyBase.toString(10),
            availableQuantityBase: qtyBase.toString(10),
            supplier: p.supplier,
            verificationStatus: p.verificationStatus || 'VERIFIED',
            recallWithdrawalStatus: p.recallWithdrawalStatus || 'ACTIVE',
            physicalCondition: initialCond,
            storageCondition: p.storageCondition || null,
            treatmentId: p.treatmentId || null
          }
        });
      } else if (op.kind === 'CONSUME') {
        const c = op.payload as InputConsumptionRecord;
        const reqQtyBase = convertQuantityToBaseBigInt({
          quantity: c.quantity,
          fromUnit: c.unit,
          targetBaseUnit: inferredMeta.baseUnit,
          densityGramsPerMl: c.densityGramsPerMl,
          densityVerified: c.densityVerified
        });

        // If user explicitly targeted an unsafe batch (expired/recalled/damaged), enforce hard block
        if (c.requestedBatchLotId) {
          const targeted = batches.find(b => b.rec.batchLotId === c.requestedBatchLotId);
          if (targeted) {
            const check = isBatchEligibleForConsumption({ ...targeted.rec, availableQuantityBase: targeted.avail.toString(10) }, c.consumptionDate);
            if (!check.eligible) {
              throw new Error(`UNSAFE_BATCH_PROHIBITED: ${check.blockReason}`);
            }
          }
        }

        // Eligible batches for FEFO on consumptionDate
        const eligibleBatches = batches.filter(b => {
          if (c.requestedBatchLotId && b.rec.batchLotId !== c.requestedBatchLotId) return false;
          const check = isBatchEligibleForConsumption(
            { ...b.rec, availableQuantityBase: b.avail.toString(10) },
            c.consumptionDate
          );
          return check.eligible;
        });

        // Sort strictly by FEFO: earliest expiryDate first, then purchaseDate ascending, then batchLotId
        eligibleBatches.sort((a, b) => {
          const expA = a.rec.expiryDate;
          const expB = b.rec.expiryDate;
          if (expA && expB) {
            if (expA !== expB) return expA.localeCompare(expB);
          } else if (expA && !expB) {
            return -1;
          } else if (!expA && expB) {
            return 1;
          }
          if (a.rec.purchaseDate !== b.rec.purchaseDate) {
            return a.rec.purchaseDate.localeCompare(b.rec.purchaseDate);
          }
          return a.rec.batchLotId.localeCompare(b.rec.batchLotId);
        });

        const totalEligibleAvail = eligibleBatches.reduce((sum, b) => sum + b.avail, 0n);

        if (totalEligibleAvail < reqQtyBase) {
          // Determine whether shortfall is due to unsafe expired/recalled stock when explicitly blocking
          const expiredOrRecalledOnly = batches.some(
            b =>
              b.avail > 0n &&
              !isBatchEligibleForConsumption({ ...b.rec, availableQuantityBase: b.avail.toString(10) }, c.consumptionDate)
                .eligible
          );
          if (params.strictUnsafeBatchReject && expiredOrRecalledOnly && totalEligibleAvail === 0n) {
            throw new Error(
              `UNSAFE_BATCH_PROHIBITED: All remaining lots for '${itemId}' are expired, recalled, or damaged as of ${c.consumptionDate}.`
            );
          }

          const shortfall = reqQtyBase - totalEligibleAvail;
          allShortages.push({
            itemId,
            itemName: inferredMeta.itemName,
            cropCycleId: c.cropCycleId || null,
            requiredDate: c.consumptionDate,
            baseUnit: inferredMeta.baseUnit,
            requiredQuantityBase: reqQtyBase.toString(10),
            availableQuantityBase: totalEligibleAvail.toString(10),
            shortfallQuantityBase: shortfall.toString(10),
            message: `Stock shortage for ${inferredMeta.itemName}: required ${reqQtyBase.toString(10)} ${inferredMeta.baseUnit}, eligible FEFO stock is ${totalEligibleAvail.toString(10)} ${inferredMeta.baseUnit}.`
          });
          if (params.strictShortageReject) {
            throw new Error(
              `STOCK_SHORTAGE: insufficient usable FEFO stock for '${itemId}' on ${c.consumptionDate} (shortfall=${shortfall.toString(10)} ${inferredMeta.baseUnit})`
            );
          }
        }

        const actualConsumeBase = reqQtyBase <= totalEligibleAvail ? reqQtyBase : totalEligibleAvail;
        if (actualConsumeBase === 0n || runningQtyBase === 0n) {
          continue;
        }

        // BigInt Moving Weighted-Average Valuation with exact depletion remainder rule
        let totalConsCostPaise: bigint;
        if (actualConsumeBase === runningQtyBase) {
          totalConsCostPaise = runningValPaise;
        } else {
          totalConsCostPaise = (runningValPaise * actualConsumeBase) / runningQtyBase;
        }

        runningQtyBase -= actualConsumeBase;
        runningValPaise -= totalConsCostPaise;
        consumedQtyBase += actualConsumeBase;
        consumedValPaise += totalConsCostPaise;

        // Deduct physically across FEFO lots and distribute totalConsCostPaise cleanly with exact sum
        let leftToDeduct = actualConsumeBase;
        let costAllocatedSoFar = 0n;
        const picked: Array<{ batch: InternalBatch; qty: bigint }> = [];

        for (const b of eligibleBatches) {
          if (leftToDeduct === 0n) break;
          const take = b.avail <= leftToDeduct ? b.avail : leftToDeduct;
          b.avail -= take;
          b.rec.availableQuantityBase = b.avail.toString(10);
          leftToDeduct -= take;
          picked.push({ batch: b, qty: take });
        }

        picked.forEach((pItem, idx) => {
          const allocCost =
            idx === picked.length - 1
              ? totalConsCostPaise - costAllocatedSoFar
              : (totalConsCostPaise * pItem.qty) / actualConsumeBase;
          costAllocatedSoFar += allocCost;
          const alloc: BatchConsumptionAllocation = {
            consumptionId: c.consumptionId,
            itemId,
            batchLotId: pItem.batch.rec.batchLotId,
            expiryDate: pItem.batch.rec.expiryDate,
            quantityBase: pItem.qty.toString(10),
            allocatedCostPaise: allocCost.toString(10),
            cropCycleId: c.cropCycleId || null,
            consumptionDate: c.consumptionDate
          };
          itemAllocations.push(alloc);
          allAllocations.push(alloc);
        });
      } else if (op.kind === 'WRITE_OFF') {
        const w = op.payload as InventoryWriteOffRecord;
        const targetBatch = batches.find(b => b.rec.batchLotId === w.batchLotId);
        if (!targetBatch || targetBatch.avail === 0n) {
          continue;
        }
        const reqWoBase = convertQuantityToBaseBigInt({
          quantity: w.quantity,
          fromUnit: w.unit,
          targetBaseUnit: inferredMeta.baseUnit
        });
        const actualWoBase = reqWoBase <= targetBatch.avail ? reqWoBase : targetBatch.avail;
        if (actualWoBase === 0n || runningQtyBase === 0n) continue;

        let woCostPaise: bigint;
        if (actualWoBase === runningQtyBase) {
          woCostPaise = runningValPaise;
        } else {
          woCostPaise = (runningValPaise * actualWoBase) / runningQtyBase;
        }

        runningQtyBase -= actualWoBase;
        runningValPaise -= woCostPaise;
        writtenOffQtyBase += actualWoBase;
        writtenOffValPaise += woCostPaise;

        targetBatch.avail -= actualWoBase;
        targetBatch.rec.availableQuantityBase = targetBatch.avail.toString(10);
        if (targetBatch.avail === 0n) {
          targetBatch.rec.physicalCondition = 'WRITTEN_OFF';
        }
        const recordedWo: InventoryWriteOffRecord = {
          ...w,
          writeOffValuePaise: woCostPaise.toString(10)
        };
        itemWriteOffs.push(recordedWo);
        allWriteOffs.push(recordedWo);
      }
    }

    // Re-evaluate batch physical states & warnings as of asOfDate
    let nearExpiryBatchCount = 0;
    let expiredBatchCount = 0;
    let recalledBatchCount = 0;

    for (const b of batches) {
      b.rec.physicalCondition = evaluateBatchPhysicalCondition(b.rec, params.asOfDate, nearExpiryDays);
      if (b.avail > 0n) {
        if (b.rec.recallWithdrawalStatus !== 'ACTIVE') {
          recalledBatchCount++;
          unsafeBatchAlerts.push({
            itemId,
            batchLotId: b.rec.batchLotId,
            reason: `Batch ${b.rec.batchLotId} is ${b.rec.recallWithdrawalStatus} — blocked from consumption and Rx use.`,
            treatmentId: b.rec.treatmentId
          });
        } else if (b.rec.physicalCondition === 'EXPIRED') {
          expiredBatchCount++;
          unsafeBatchAlerts.push({
            itemId,
            batchLotId: b.rec.batchLotId,
            reason: `Batch ${b.rec.batchLotId} expired on ${b.rec.expiryDate} — write off explicitly; blocked from consumption and Rx use.`,
            treatmentId: b.rec.treatmentId
          });
        } else if (b.rec.physicalCondition === 'DAMAGED') {
          unsafeBatchAlerts.push({
            itemId,
            batchLotId: b.rec.batchLotId,
            reason: `Batch ${b.rec.batchLotId} is marked DAMAGED — requires explicit write-off.`,
            treatmentId: b.rec.treatmentId
          });
        } else if (b.rec.physicalCondition === 'NEAR_EXPIRY') {
          nearExpiryBatchCount++;
          unsafeBatchAlerts.push({
            itemId,
            batchLotId: b.rec.batchLotId,
            reason: `Near-expiry alert: batch ${b.rec.batchLotId} expires on ${b.rec.expiryDate}. Prioritize via FEFO.`,
            treatmentId: b.rec.treatmentId
          });
        }
      }
    }

    const qtyConserved = openingQtyBase + purchasedQtyBase === consumedQtyBase + writtenOffQtyBase + runningQtyBase;
    const valConserved = openingValPaise + purchasedValPaise === consumedValPaise + writtenOffValPaise + runningValPaise;
    const conserved = qtyConserved && valConserved;
    if (!conserved) allConservationChecksPassed = false;

    const unitCostDisplay =
      runningQtyBase > 0n
        ? `${(runningValPaise * 1000n) / runningQtyBase} milli-paise/${inferredMeta.baseUnit}`
        : '0 (DEPLETED)';

    itemSummaries.push({
      itemId,
      itemName: inferredMeta.itemName,
      itemCategory: inferredMeta.itemCategory,
      baseUnit: inferredMeta.baseUnit,
      openingQuantityBase: openingQtyBase.toString(10),
      openingValuePaise: openingValPaise.toString(10),
      purchasedQuantityBase: purchasedQtyBase.toString(10),
      purchasedValuePaise: purchasedValPaise.toString(10),
      consumedQuantityBase: consumedQtyBase.toString(10),
      cumulativeConsumptionValuePaise: consumedValPaise.toString(10),
      writtenOffQuantityBase: writtenOffQtyBase.toString(10),
      writtenOffValuePaise: writtenOffValPaise.toString(10),
      remainingQuantityBase: runningQtyBase.toString(10),
      remainingValuePaise: runningValPaise.toString(10),
      movingWeightedAvgUnitCostPerBasePaiseDisplay: unitCostDisplay,
      conservationCheckPassed: conserved,
      nearExpiryBatchCount,
      expiredBatchCount,
      recalledBatchCount,
      batches: batches.map(b => b.rec),
      allocations: itemAllocations,
      writeOffs: itemWriteOffs
    });
  }

  return {
    items: itemSummaries,
    allocations: allAllocations,
    writeOffs: allWriteOffs,
    payables,
    stockShortages: allShortages,
    unsafeBatchAlerts,
    allConservationChecksPassed
  };
}

/**
 * Safety guard used by Leaf Diagnosis Rx handoff: blocks linking or suggesting inventory lots
 * for a treatmentId if the farmer's lot for that treatmentId is expired, recalled, or damaged.
 */
export function checkTreatmentInventorySafety(
  inventory: InventoryEngineResult,
  treatmentId: string,
  onDate: string
): { safe: boolean; reason: string | null; matchingBatchLotId: string | null } {
  const matchingBatches = inventory.items.flatMap(i =>
    i.batches.filter(b => b.treatmentId === treatmentId || b.itemId === treatmentId)
  );
  if (matchingBatches.length === 0) {
    return { safe: true, reason: null, matchingBatchLotId: null };
  }
  const eligible = matchingBatches.find(b => isBatchEligibleForConsumption(b, onDate).eligible);
  if (eligible) {
    return { safe: true, reason: null, matchingBatchLotId: eligible.batchLotId };
  }
  const firstUnsafe = matchingBatches[0];
  const check = isBatchEligibleForConsumption(firstUnsafe, onDate);
  return {
    safe: false,
    reason: `RX_BATCH_UNSAFE: ${check.blockReason || 'Batch unavailable'}`,
    matchingBatchLotId: firstUnsafe.batchLotId
  };
}
