import {
  parseBigIntStrict,
  type BuyerReceivableRecord,
  type CropSaleTransactionInput,
  type HarvestEventInput,
  type HarvestedProduceBatchState,
  type NonNegativePaiseString
} from './planning-types.js';

type HarvestUnit = HarvestEventInput['unit'];

export function getHarvestBaseUnit(unit: HarvestUnit): 'mg' | 'count' {
  return unit === 'count' ? 'count' : 'mg';
}

export function getHarvestMultiplierToBase(unit: HarvestUnit): bigint {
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
    case 'count':
      return 1n;
  }
}

export function convertHarvestQtyToBaseBigInt(quantity: number, unit: HarvestUnit): bigint {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(`INVALID_HARVEST_QUANTITY: '${quantity}'`);
  }
  const scale = 1_000_000n;
  const micro = BigInt(Math.round(quantity * Number(scale)));
  return (micro * getHarvestMultiplierToBase(unit)) / scale;
}

export function computeSaleRevenuePaiseBigInt(
  quantitySold: number,
  unit: HarvestUnit,
  salePricePerUnitPaise: NonNegativePaiseString
): bigint {
  const unitPrice = parseBigIntStrict(salePricePerUnitPaise, 'salePricePerUnitPaise');
  const scale = 1_000_000n;
  const microQty = BigInt(Math.round(quantitySold * Number(scale)));
  return (microQty * unitPrice) / scale;
}

export interface HarvestAndSalesResult {
  batches: HarvestedProduceBatchState[];
  postHorizonStoredProduceCarryover: HarvestedProduceBatchState[];
  receivables: BuyerReceivableRecord[];
  processedSales: Array<{
    sale: CropSaleTransactionInput;
    grossSalesRevenuePaise: NonNegativePaiseString;
    immediateCashReceiptPaise: NonNegativePaiseString;
    marketingCosts: {
      transportationPaise: NonNegativePaiseString;
      commissionPaise: NonNegativePaiseString;
      packagingPaise: NonNegativePaiseString;
      otherSellingCostsPaise: NonNegativePaiseString;
      totalMarketingPaise: NonNegativePaiseString;
      paymentDate: string;
    };
  }>;
  totalValuedStoredPaise: NonNegativePaiseString;
  anyValuationUnavailable: boolean;
}

export function computeHarvestAndSalesState(params: {
  harvestEvents: HarvestEventInput[];
  cropSales: CropSaleTransactionInput[];
  horizonExclusiveEndDate: string;
}): HarvestAndSalesResult {
  const batchById = new Map<
    string,
    {
      state: HarvestedProduceBatchState;
      remaining: bigint;
      subsequentSold: bigint;
      estimatedUnitPricePaise: bigint | null;
      unit: HarvestUnit;
    }
  >();

  // 1. Initialize Harvested Produce Batches (distinct from agricultural inputs!)
  for (const h of params.harvestEvents) {
    const baseUnit = getHarvestBaseUnit(h.unit);
    const harvestedBase = convertHarvestQtyToBaseBigInt(h.harvestedQuantity, h.unit);
    const soldImmBase = convertHarvestQtyToBaseBigInt(h.soldImmediatelyQuantity, h.unit);
    const storedBase = convertHarvestQtyToBaseBigInt(h.transferredToStorageQuantity, h.unit);
    const retainedBase = convertHarvestQtyToBaseBigInt(h.retainedHouseholdQuantity, h.unit);
    const harvestLossBase = convertHarvestQtyToBaseBigInt(h.harvestLossQuantity || 0, h.unit);
    const storageLossesBase = convertHarvestQtyToBaseBigInt(h.storageLossesQuantity || 0, h.unit);

    const accountedSum = soldImmBase + storedBase + retainedBase + harvestLossBase;
    if (accountedSum > harvestedBase) {
      throw new Error(
        `HARVEST_DISPOSITION_EXCEEDS_YIELD: '${h.harvestEventId}' disposition (${accountedSum}) exceeds harvested (${harvestedBase})`
      );
    }
    if (storageLossesBase > storedBase) {
      throw new Error(
        `STORAGE_LOSS_EXCEEDS_STORED: '${h.harvestEventId}' storageLosses exceeds transferredToStorage`
      );
    }

    const batchId = `hbatch_${h.harvestEventId}`;
    const remaining = storedBase - storageLossesBase;
    const estPrice = h.estimatedStoredUnitPricePaise
      ? parseBigIntStrict(h.estimatedStoredUnitPricePaise, 'estimatedStoredUnitPricePaise')
      : null;

    const unitMult = getHarvestMultiplierToBase(h.unit);
    const initialVal = estPrice !== null ? (remaining * estPrice) / unitMult : null;

    batchById.set(batchId, {
      unit: h.unit,
      remaining,
      subsequentSold: 0n,
      estimatedUnitPricePaise: estPrice,
      state: {
        batchId,
        harvestEventId: h.harvestEventId,
        cropCycleId: h.cropCycleId,
        cropName: h.cropName,
        harvestDate: h.harvestDate,
        unit: h.unit,
        baseUnit,
        harvestedQuantityBase: harvestedBase.toString(10),
        soldImmediatelyQuantityBase: soldImmBase.toString(10),
        retainedHouseholdQuantityBase: retainedBase.toString(10),
        harvestLossQuantityBase: harvestLossBase.toString(10),
        transferredToStorageQuantityBase: storedBase.toString(10),
        storageLocation: h.storageLocation || null,
        storageDate: h.storageDate || h.harvestDate,
        qualityGrade: h.qualityGrade || null,
        moistureObservations: h.moistureObservations || null,
        storageLossesBase: storageLossesBase.toString(10),
        subsequentSoldQuantityBase: '0',
        remainingStoredQuantityBase: remaining.toString(10),
        valuationStatus: estPrice !== null ? 'VALUED' : 'UNAVAILABLE',
        storedValuationPaise: initialVal !== null ? initialVal.toString(10) : null,
        subsequentSaleIds: [],
        carriedBeyondHorizon: remaining > 0n && h.harvestDate < params.horizonExclusiveEndDate
      }
    });
  }

  // 2. Process Sales Chronologically (deduct stored batches & enforce non-negative stock & single revenue recognition)
  const sortedSales = [...params.cropSales].sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  const seenSaleIds = new Set<string>();
  const processedSales: HarvestAndSalesResult['processedSales'] = [];
  const receivables: BuyerReceivableRecord[] = [];

  for (const s of sortedSales) {
    if (seenSaleIds.has(s.saleId)) {
      throw new Error(`DUPLICATE_SALE_ID: '${s.saleId}' appears multiple times`);
    }
    seenSaleIds.add(s.saleId);

    const qtySoldBase = convertHarvestQtyToBaseBigInt(s.quantitySold, s.unit);

    if (s.fromStoredBatchId) {
      const batchEntry = batchById.get(s.fromStoredBatchId);
      if (!batchEntry) {
        throw new Error(`STORED_BATCH_NOT_FOUND: '${s.fromStoredBatchId}' for sale '${s.saleId}'`);
      }
      if (getHarvestBaseUnit(s.unit) !== batchEntry.state.baseUnit) {
        throw new Error(
          `INCOMPATIBLE_HARVEST_UNITS: sale '${s.saleId}' uses '${s.unit}' incompatible with batch '${s.fromStoredBatchId}' (${batchEntry.state.unit})`
        );
      }
      if (qtySoldBase > batchEntry.remaining) {
        throw new Error(
          `INSUFFICIENT_HARVESTED_STOCK: sale '${s.saleId}' requests ${qtySoldBase} ${batchEntry.state.baseUnit}, remaining stored is ${batchEntry.remaining}`
        );
      }
      batchEntry.remaining -= qtySoldBase;
      batchEntry.subsequentSold += qtySoldBase;
      batchEntry.state.subsequentSoldQuantityBase = batchEntry.subsequentSold.toString(10);
      batchEntry.state.remainingStoredQuantityBase = batchEntry.remaining.toString(10);
      batchEntry.state.subsequentSaleIds.push(s.saleId);
      batchEntry.state.carriedBeyondHorizon = batchEntry.remaining > 0n;

      if (batchEntry.estimatedUnitPricePaise !== null) {
        const mult = getHarvestMultiplierToBase(batchEntry.unit);
        batchEntry.state.storedValuationPaise = ((batchEntry.remaining * batchEntry.estimatedUnitPricePaise) / mult).toString(10);
      }
    }

    const computedGross = computeSaleRevenuePaiseBigInt(s.quantitySold, s.unit, s.salePricePerUnitPaise);
    const grossPaise = s.grossSalesRevenuePaise
      ? parseBigIntStrict(s.grossSalesRevenuePaise, 'grossSalesRevenuePaise')
      : computedGross;

    let immediatePaise = 0n;
    if (s.paymentType === 'IMMEDIATE_CASH') {
      immediatePaise = s.immediateCashReceiptPaise
        ? parseBigIntStrict(s.immediateCashReceiptPaise, 'immediateCashReceiptPaise')
        : grossPaise;
    } else if (s.paymentType === 'PARTIAL') {
      immediatePaise = s.immediateCashReceiptPaise
        ? parseBigIntStrict(s.immediateCashReceiptPaise, 'immediateCashReceiptPaise')
        : 0n;
    }

    if (immediatePaise > grossPaise) {
      throw new Error(`OVER_RECEIPT_ON_SALE: immediateCashReceipt exceeds gross revenue on '${s.saleId}'`);
    }

    const initialReceivable = grossPaise - immediatePaise;
    let settledViaTranches = 0n;
    const settlementIds: string[] = [];
    const seenSettlementIds = new Set<string>();

    for (const tr of s.settlementTranches || []) {
      if (seenSettlementIds.has(tr.settlementId)) {
        throw new Error(`DUPLICATE_SETTLEMENT_ID: '${tr.settlementId}' on sale '${s.saleId}'`);
      }
      seenSettlementIds.add(tr.settlementId);
      const trAmt = parseBigIntStrict(tr.amountPaise, 'trancheAmountPaise');
      if (settledViaTranches + trAmt > initialReceivable) {
        throw new Error(
          `RECEIVABLE_OVER_SETTLEMENT: tranche '${tr.settlementId}' on '${s.saleId}' exceeds outstanding buyer receivable`
        );
      }
      settledViaTranches += trAmt;
      settlementIds.push(tr.settlementId);
    }

    if (initialReceivable > 0n) {
      const outstanding = initialReceivable - settledViaTranches;
      receivables.push({
        receivableId: `recv_${s.saleId}`,
        linkedSaleId: s.saleId,
        cropCycleId: s.cropCycleId,
        buyerName: s.buyerName,
        saleDate: s.saleDate,
        expectedSettlementDate: s.expectedSettlementDate || null,
        initialAmountPaise: initialReceivable.toString(10),
        settledAmountPaise: settledViaTranches.toString(10),
        outstandingPaise: outstanding.toString(10),
        status: outstanding === 0n ? 'SETTLED' : settledViaTranches > 0n ? 'PARTIAL' : 'OPEN',
        settlementIds
      });
    }

    const transp = parseBigIntStrict(s.marketingCosts?.transportationExpensePaise || '0', 'transportationExpensePaise');
    const comm = parseBigIntStrict(s.marketingCosts?.marketingCommissionPaise || '0', 'marketingCommissionPaise');
    const pack = parseBigIntStrict(s.marketingCosts?.packagingExpensePaise || '0', 'packagingExpensePaise');
    const other = parseBigIntStrict(s.marketingCosts?.otherSellingCostsPaise || '0', 'otherSellingCostsPaise');
    const totalMkt = transp + comm + pack + other;

    processedSales.push({
      sale: s,
      grossSalesRevenuePaise: grossPaise.toString(10),
      immediateCashReceiptPaise: immediatePaise.toString(10),
      marketingCosts: {
        transportationPaise: transp.toString(10),
        commissionPaise: comm.toString(10),
        packagingPaise: pack.toString(10),
        otherSellingCostsPaise: other.toString(10),
        totalMarketingPaise: totalMkt.toString(10),
        paymentDate: s.marketingCosts?.paymentDate || s.saleDate
      }
    });
  }

  const batches = Array.from(batchById.values()).map(b => b.state);
  const carryover = batches.filter(b => parseBigIntStrict(b.remainingStoredQuantityBase) > 0n);

  let totalValuedStored = 0n;
  let anyUnavailable = false;
  for (const b of carryover) {
    if (b.valuationStatus === 'VALUED' && b.storedValuationPaise !== null) {
      totalValuedStored += parseBigIntStrict(b.storedValuationPaise);
    } else {
      anyUnavailable = true;
    }
  }

  return {
    batches,
    postHorizonStoredProduceCarryover: carryover,
    receivables,
    processedSales,
    totalValuedStoredPaise: totalValuedStored.toString(10),
    anyValuationUnavailable: anyUnavailable
  };
}
