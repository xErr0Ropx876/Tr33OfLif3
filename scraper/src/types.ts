export interface RawMandiRow {
  market: string;
  district?: string;
  commodity: string;
  variety?: string;
  grade?: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  /**
   * Arrival quantity reported by the upstream source.
   * `null` means the source does NOT provide arrivals (must never be converted to 0).
   */
  arrivals: number | null;
  arrivalsUnit?: string | null;
  date: string; // DD/MM/YYYY or YYYY-MM-DD
  source?: string;
}

export interface NormalizedMandiRecord {
  docId: string; // date_marketId_commodityId
  date: string; // ISO YYYY-MM-DD
  marketId: string;
  marketName: string;
  district: string;
  commodity: string;
  commodityId: string;
  variety: string;
  grade: string;
  unit: string; // Price unit: ₹/quintal
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivals: number | null;
  arrivalsUnit: string | null;
  arrivalsAvailable: boolean;
  source: string;
  scrapedAt: string;
  flags: string[];
}

export interface MandiLatestRecord {
  docId: string; // marketId_commodityId
  marketId: string;
  marketName: string;
  district: string;
  commodity: string;
  commodityId: string;
  variety: string;
  grade: string;
  unit?: string;
  modalPrice: number;
  prevModal: number;
  delta: number;
  pctChange: number;
  minPrice: number;
  maxPrice: number;
  arrivals: number | null;
  arrivalsUnit: string | null;
  arrivalsAvailable?: boolean;
  date: string;
  scrapedAt: string;
  source: string;
  isTopRate?: boolean;
}

export interface MandiMetaStatus {
  lastRunAt: string;
  lastGoodDate: string;
  status: 'ok' | 'degraded' | 'failed';
  mode: 'live' | 'replay';
  source: string;
  rows: number;
  marketsReporting: number;
  errors: string[];
}

export interface MandiRunLogEntry {
  id: string;
  time: string;
  rows: number;
  durationMs: number;
  mode: 'live' | 'replay';
  source: string;
  status: string;
}
