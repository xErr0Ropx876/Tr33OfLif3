import { NormalizedMandiRecord } from './types.js';

// Benchmark medians for anomaly flag detection (1/3x to 3x range)
export const COMMODITY_BENCHMARK_MEDIANS: Record<string, number> = {
  paddy: 2200,
  maize: 2000,
  cotton: 6800,
  ragi: 3300,
  jowar: 3100,
  tur: 8200,
  chilli: 42000,
  arecanut: 48000,
  coconut: 3000,
  tomato: 2400,
  onion: 1900,
  potato: 1700,
  groundnut: 6500
};

export function validateRecord(record: NormalizedMandiRecord): { valid: boolean; record: NormalizedMandiRecord; issues: string[] } {
  const issues: string[] = [];

  // Check 1: Non-zero positive values
  if (record.modalPrice <= 0) {
    return { valid: false, record, issues: ['Modal price must be positive'] };
  }

  // Check 2: min <= modal <= max order invariant
  if (record.minPrice > record.modalPrice) {
    record.minPrice = record.modalPrice;
    record.flags.push('MIN_ADJUSTED_TO_MODAL');
  }
  if (record.maxPrice < record.modalPrice) {
    record.maxPrice = record.modalPrice;
    record.flags.push('MAX_ADJUSTED_TO_MODAL');
  }

  // Check 3: 1/3x to 3x outlier check against regional benchmark
  const median = COMMODITY_BENCHMARK_MEDIANS[record.commodityId] || 2500;
  if (record.modalPrice < median / 3) {
    record.flags.push('EXTREME_LOW_PRICE_FLAG');
    issues.push(`Modal price ₹${record.modalPrice} is unusually low (< 1/3x median ₹${median})`);
  } else if (record.modalPrice > median * 3) {
    record.flags.push('EXTREME_HIGH_PRICE_FLAG');
    issues.push(`Modal price ₹${record.modalPrice} is unusually high (> 3x median ₹${median})`);
  }

  return { valid: true, record, issues };
}
