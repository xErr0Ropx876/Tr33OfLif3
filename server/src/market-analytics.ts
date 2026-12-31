import {
  haversineDistanceKm,
  resolveMarketLocation,
  normalizeCommodityKey,
  type MarketLocationEntry
} from './market-registry.js';
import type { MandiSnapshotPayload } from './persistence-utils.js';

export type DataFreshnessStatus = 'live' | 'cached' | 'stale' | 'unavailable';

export interface FreshnessAssessment {
  status: DataFreshnessStatus;
  lastUpdatedAt: string | null;
  latestObservationDate: string | null;
  ageHours: number | null;
  maxFreshAgeHours: number;
  reason: string;
}

export interface NormalizedHistoricalRecord {
  docId: string;
  date: string;
  marketId: string;
  marketName: string;
  district: string;
  commodityId: string;
  commodity: string;
  commodityKn: string;
  variety: string;
  grade: string;
  priceUnit: string;
  modalPrice: number;
  minPrice: number | null;
  maxPrice: number | null;
  arrivals: number | null;
  arrivalsUnit: string | null;
  arrivalsAvailable: boolean;
  source: string;
  scrapedAt: string | null;
}

export const DAILY_APMC_STALE_HOURS = 48;

/**
 * Normalizes a raw/legacy mandi price record without fabricating missing arrival quantities.
 * Note: Legacy Agmarknet rows stored `arrivals: 0` with source `Agmarknet (data.gov.in)` even
 * though the endpoint does not provide arrival quantities — treat those explicitly as unavailable (`null`).
 */
export function normalizeArrivalHonesty(raw: any): {
  arrivals: number | null;
  arrivalsUnit: string | null;
  arrivalsAvailable: boolean;
} {
  if (raw?.arrivalsAvailable === false) {
    return { arrivals: null, arrivalsUnit: null, arrivalsAvailable: false };
  }

  const src = String(raw?.source || '').toLowerCase();
  const isLegacyAgmarknetZero =
    src.includes('agmarknet') &&
    (raw?.arrivals === 0 || raw?.arrivals === '0' || raw?.arrivals === null || raw?.arrivals === undefined) &&
    raw?.arrivalsAvailable !== true;

  if (isLegacyAgmarknetZero) {
    return { arrivals: null, arrivalsUnit: null, arrivalsAvailable: false };
  }

  if (raw?.arrivals === null || raw?.arrivals === undefined || raw?.arrivals === '') {
    return { arrivals: null, arrivalsUnit: null, arrivalsAvailable: false };
  }

  const num = Number(raw.arrivals);
  if (!Number.isFinite(num) || num < 0) {
    return { arrivals: null, arrivalsUnit: null, arrivalsAvailable: false };
  }

  return {
    arrivals: num,
    arrivalsUnit: raw?.arrivalsUnit ? String(raw.arrivalsUnit) : 'Quintal',
    arrivalsAvailable: true
  };
}

export function coerceHistoricalRecord(raw: any): NormalizedHistoricalRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const modal = Number(raw.modalPrice);
  if (!Number.isFinite(modal) || modal <= 0) return null;

  const marketMatch = resolveMarketLocation(raw.marketId || raw.marketName || '', raw.district);
  const marketId = marketMatch
    ? marketMatch.marketId
    : String(raw.marketId || raw.marketName || 'unknown')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
  const marketName = marketMatch?.marketName || String(raw.marketName || marketId);
  const district = marketMatch?.district || String(raw.district || 'Karnataka');

  const comm = normalizeCommodityKey(raw.commodityId, raw.commodity);
  const dateStr = String(raw.date || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;

  const arrivalInfo = normalizeArrivalHonesty(raw);
  const minPrice = Number.isFinite(Number(raw.minPrice)) && Number(raw.minPrice) > 0 ? Number(raw.minPrice) : null;
  const maxPrice = Number.isFinite(Number(raw.maxPrice)) && Number(raw.maxPrice) > 0 ? Number(raw.maxPrice) : null;

  return {
    docId: String(raw.docId || `${dateStr}_${marketId}_${comm.id}`),
    date: dateStr,
    marketId,
    marketName,
    district,
    commodityId: comm.id,
    commodity: comm.labelEn,
    commodityKn: comm.labelKn,
    variety: String(raw.variety || 'FAQ'),
    grade: String(raw.grade || 'FAQ'),
    priceUnit: String(raw.priceUnit || (raw.unit && String(raw.unit).includes('₹') ? raw.unit : '₹/quintal')),
    modalPrice: modal,
    minPrice,
    maxPrice,
    arrivals: arrivalInfo.arrivals,
    arrivalsUnit: arrivalInfo.arrivalsUnit,
    arrivalsAvailable: arrivalInfo.arrivalsAvailable,
    source: String(raw.source || 'Unknown source'),
    scrapedAt: raw.scrapedAt ? String(raw.scrapedAt) : null
  };
}

export function classifyFreshness(params: {
  latestObservationDate: string | null;
  lastUpdatedAt: string | null;
  origin: 'db_live' | 'file_cache' | 'none';
  metaMode?: string | null;
  nowMs?: number;
}): FreshnessAssessment {
  const nowMs = params.nowMs ?? Date.now();
  if (params.origin === 'none' || (!params.latestObservationDate && !params.lastUpdatedAt)) {
    return {
      status: 'unavailable',
      lastUpdatedAt: null,
      latestObservationDate: null,
      ageHours: null,
      maxFreshAgeHours: DAILY_APMC_STALE_HOURS,
      reason: 'No mandi records available from upstream sources or cache.'
    };
  }

  const refIso = params.latestObservationDate
    ? `${params.latestObservationDate}T12:00:00Z`
    : params.lastUpdatedAt!;
  const refMs = new Date(refIso).getTime();
  const ageHours = Number.isFinite(refMs) ? Math.max(0, Math.round(((nowMs - refMs) / 3600000) * 10) / 10) : null;

  if (ageHours !== null && ageHours > DAILY_APMC_STALE_HOURS) {
    return {
      status: 'stale',
      lastUpdatedAt: params.lastUpdatedAt,
      latestObservationDate: params.latestObservationDate,
      ageHours,
      maxFreshAgeHours: DAILY_APMC_STALE_HOURS,
      reason: `Latest market observation date (${params.latestObservationDate}) is older than ${DAILY_APMC_STALE_HOURS} hours.`
    };
  }

  if (params.origin === 'file_cache' || params.metaMode === 'replay' || params.metaMode === 'snapshot') {
    return {
      status: 'cached',
      lastUpdatedAt: params.lastUpdatedAt,
      latestObservationDate: params.latestObservationDate,
      ageHours,
      maxFreshAgeHours: DAILY_APMC_STALE_HOURS,
      reason: 'Serving cached mandi records (live upstream feed unavailable or replay mode).'
    };
  }

  return {
    status: 'live',
    lastUpdatedAt: params.lastUpdatedAt,
    latestObservationDate: params.latestObservationDate,
    ageHours,
    maxFreshAgeHours: DAILY_APMC_STALE_HOURS,
    reason: 'Recent observations synced from live mandi pipeline.'
  };
}

export interface NearbyMarketResult {
  marketId: string;
  marketName: string;
  marketNameKn: string;
  district: string;
  districtKn: string;
  taluk: string;
  lat: number;
  lng: number;
  distanceKm: number;
  distanceType: 'STRAIGHT_LINE';
  coordinatePrecision: 'APMC_YARD' | 'TOWN_CENTROID';
  coordinateSource: string;
  latestDate: string | null;
  commoditiesReported: number;
  hasData: boolean;
  arrivalsAvailable: boolean;
  source: string | null;
  freshness: DataFreshnessStatus;
  topCommodity: {
    commodityId: string;
    commodity: string;
    commodityKn: string;
    modalPrice: number;
    priceUnit: string;
    date: string;
    arrivals: number | null;
    arrivalsUnit: string | null;
    arrivalsAvailable: boolean;
    source: string;
  } | null;
  commodities: Array<{
    commodityId: string;
    commodity: string;
    commodityKn: string;
    modalPrice: number;
    priceUnit: string;
    date: string;
    arrivals: number | null;
    arrivalsUnit: string | null;
    arrivalsAvailable: boolean;
    source: string;
  }>;
}

export function buildNearbyMarketsResponse(params: {
  centerLat: number;
  centerLng: number;
  centerLabel: string;
  centerMode: 'gps' | 'manual';
  radiusKm: number;
  registry: MarketLocationEntry[];
  snapshot: MandiSnapshotPayload | null;
  historicalRecords: NormalizedHistoricalRecord[];
  origin: 'db_live' | 'file_cache' | 'none';
  nowMs?: number;
}) {
  const {
    centerLat,
    centerLng,
    centerLabel,
    centerMode,
    radiusKm,
    registry,
    snapshot,
    historicalRecords,
    origin,
    nowMs = Date.now()
  } = params;

  // Merge latest snapshot items + historical records into per-market latest commodity maps
  const perMarketComms = new Map<string, Map<string, NormalizedHistoricalRecord>>();
  const unmatchedMarketNames = new Set<string>();

  const registerRecord = (rec: NormalizedHistoricalRecord | null, rawName?: string) => {
    if (!rec) return;
    const loc = resolveMarketLocation(rec.marketId, rec.district) || resolveMarketLocation(rec.marketName, rec.district);
    if (!loc) {
      unmatchedMarketNames.add(rawName || rec.marketName);
      return;
    }
    if (!perMarketComms.has(loc.marketId)) {
      perMarketComms.set(loc.marketId, new Map());
    }
    const map = perMarketComms.get(loc.marketId)!;
    const existing = map.get(rec.commodityId);
    if (!existing || rec.date > existing.date || (rec.date === existing.date && (rec.scrapedAt || '') > (existing.scrapedAt || ''))) {
      map.set(rec.commodityId, { ...rec, marketId: loc.marketId, marketName: loc.marketName, district: loc.district });
    }
  };

  for (const r of historicalRecords) {
    registerRecord(r);
  }
  if (snapshot?.latest) {
    for (const raw of Object.values(snapshot.latest)) {
      registerRecord(coerceHistoricalRecord(raw), raw?.marketName);
    }
  }

  let globalLatestDate: string | null = null;
  const markets: NearbyMarketResult[] = [];

  for (const entry of registry) {
    const distanceKm = haversineDistanceKm(centerLat, centerLng, entry.lat, entry.lng);
    if (distanceKm > radiusKm) continue;

    const commMap = perMarketComms.get(entry.marketId);
    const commList = commMap
      ? Array.from(commMap.values()).sort((a, b) => b.date.localeCompare(a.date) || a.commodity.localeCompare(b.commodity))
      : [];

    const latestDate = commList.length > 0 ? commList[0].date : null;
    if (latestDate && (!globalLatestDate || latestDate > globalLatestDate)) {
      globalLatestDate = latestDate;
    }

    const freshness = classifyFreshness({
      latestObservationDate: latestDate,
      lastUpdatedAt: snapshot?.meta?.lastRunAt || commList[0]?.scrapedAt || null,
      origin: commList.length > 0 ? origin : 'none',
      metaMode: snapshot?.meta?.mode || null,
      nowMs
    });

    const mappedComms = commList.map(c => ({
      commodityId: c.commodityId,
      commodity: c.commodity,
      commodityKn: c.commodityKn,
      modalPrice: c.modalPrice,
      priceUnit: c.priceUnit,
      date: c.date,
      arrivals: c.arrivals,
      arrivalsUnit: c.arrivalsUnit,
      arrivalsAvailable: c.arrivalsAvailable,
      source: c.source
    }));

    markets.push({
      marketId: entry.marketId,
      marketName: entry.marketName,
      marketNameKn: entry.marketNameKn,
      district: entry.district,
      districtKn: entry.districtKn,
      taluk: entry.taluk,
      lat: entry.lat,
      lng: entry.lng,
      distanceKm,
      distanceType: 'STRAIGHT_LINE',
      coordinatePrecision: entry.coordinatePrecision,
      coordinateSource: entry.coordinateSource,
      latestDate,
      commoditiesReported: mappedComms.length,
      hasData: mappedComms.length > 0,
      arrivalsAvailable: mappedComms.some(c => c.arrivalsAvailable),
      source: commList[0]?.source || null,
      freshness: freshness.status,
      topCommodity: mappedComms[0] || null,
      commodities: mappedComms
    });
  }

  markets.sort((a, b) => a.distanceKm - b.distanceKm || a.marketName.localeCompare(b.marketName));

  const overallFreshness = classifyFreshness({
    latestObservationDate: globalLatestDate,
    lastUpdatedAt: snapshot?.meta?.lastRunAt || null,
    origin: markets.some(m => m.hasData) ? origin : 'none',
    metaMode: snapshot?.meta?.mode || null,
    nowMs
  });

  return {
    searchCenter: {
      mode: centerMode,
      label: centerLabel,
      lat: centerLat,
      lng: centerLng,
      radiusKm
    },
    count: markets.length,
    distanceNote: 'Distances are straight-line (Haversine) estimates between selected coordinates and APMC reference locations.',
    freshness: overallFreshness,
    source: snapshot?.meta?.source || markets.find(m => m.source)?.source || 'Unavailable',
    markets,
    unmatchedMarkets: Array.from(unmatchedMarketNames)
  };
}

export interface CropTrendItem {
  commodityId: string;
  commodity: string;
  commodityKn: string;
  priceUnit: string;
  observationCount: number;
  firstDate: string;
  latestDate: string;
  latestModalPrice: number;
  earliestModalPrice: number;
  minModalPrice: number;
  maxModalPrice: number;
  avgModalPrice: number;
  priceChangeAmount: number | null;
  priceChangePct: number | null;
  priceTrend: 'UP' | 'DOWN' | 'FLAT' | 'INSUFFICIENT_HISTORY';
  frequencyTrend: 'MORE_FREQUENT' | 'LESS_FREQUENT' | 'STABLE' | 'INSUFFICIENT_HISTORY';
  frequencyFirstHalf: number;
  frequencySecondHalf: number;
  arrivalsAvailable: boolean;
  latestArrivals: number | null;
  totalReportedArrivals: number | null;
  arrivalsUnit: string | null;
  arrivalsObservationCount: number;
  arrivalsNote: string;
  sources: string[];
  history: Array<{
    date: string;
    modalPrice: number;
    minPrice: number | null;
    maxPrice: number | null;
    arrivals: number | null;
    arrivalsUnit: string | null;
    arrivalsAvailable: boolean;
    source: string;
  }>;
}

export function computeMarketCropTrends(params: {
  market: MarketLocationEntry;
  startDate: string | null;
  endDate: string | null;
  records: NormalizedHistoricalRecord[];
  lastUpdatedAt: string | null;
  origin: 'db_live' | 'file_cache' | 'none';
  metaMode?: string | null;
  nowMs?: number;
}) {
  const { market, startDate, endDate, records, lastUpdatedAt, origin, metaMode, nowMs = Date.now() } = params;

  const filtered = records
    .filter(r => {
      if (startDate && r.date < startDate) return false;
      if (endDate && r.date > endDate) return false;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Deduplicate by (commodityId, date) keeping latest scraped entry
  const dedupMap = new Map<string, NormalizedHistoricalRecord>();
  for (const r of filtered) {
    const k = `${r.commodityId}::${r.date}`;
    const prev = dedupMap.get(k);
    if (!prev || (r.scrapedAt || '') >= (prev.scrapedAt || '')) {
      dedupMap.set(k, r);
    }
  }

  const grouped = new Map<string, NormalizedHistoricalRecord[]>();
  for (const r of dedupMap.values()) {
    if (!grouped.has(r.commodityId)) grouped.set(r.commodityId, []);
    grouped.get(r.commodityId)!.push(r);
  }

  // Determine period midpoint for reporting frequency comparison
  const allDates = Array.from(new Set(Array.from(dedupMap.values()).map(r => r.date))).sort();
  const effectiveStart = startDate || allDates[0] || null;
  const effectiveEnd = endDate || allDates[allDates.length - 1] || null;

  let midDateMs: number | null = null;
  if (effectiveStart && effectiveEnd) {
    const sMs = new Date(`${effectiveStart}T00:00:00Z`).getTime();
    const eMs = new Date(`${effectiveEnd}T23:59:59Z`).getTime();
    if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
      midDateMs = sMs + (eMs - sMs) / 2;
    }
  }

  const crops: CropTrendItem[] = [];
  for (const [, list] of grouped.entries()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const first = list[0];
    const latest = list[list.length - 1];
    const modalPrices = list.map(r => r.modalPrice);
    const minModalPrice = Math.min(...modalPrices);
    const maxModalPrice = Math.max(...modalPrices);
    const avgModalPrice = Math.round(modalPrices.reduce((s, v) => s + v, 0) / modalPrices.length);

    let priceChangeAmount: number | null = null;
    let priceChangePct: number | null = null;
    let priceTrend: CropTrendItem['priceTrend'] = 'INSUFFICIENT_HISTORY';

    if (list.length >= 2) {
      priceChangeAmount = Math.round(latest.modalPrice - first.modalPrice);
      priceChangePct =
        first.modalPrice > 0
          ? Math.round(((latest.modalPrice - first.modalPrice) / first.modalPrice) * 1000) / 10
          : null;
      priceTrend = priceChangeAmount > 0 ? 'UP' : priceChangeAmount < 0 ? 'DOWN' : 'FLAT';
    }

    let firstHalf = 0;
    let secondHalf = 0;
    let frequencyTrend: CropTrendItem['frequencyTrend'] = 'INSUFFICIENT_HISTORY';

    if (list.length >= 2 && midDateMs !== null) {
      for (const r of list) {
        const dMs = new Date(`${r.date}T12:00:00Z`).getTime();
        if (dMs < midDateMs) firstHalf++;
        else secondHalf++;
      }
      frequencyTrend =
        secondHalf > firstHalf
          ? 'MORE_FREQUENT'
          : secondHalf < firstHalf
            ? 'LESS_FREQUENT'
            : 'STABLE';
    }

    const withArrivals = list.filter(r => r.arrivalsAvailable && r.arrivals !== null);
    const arrivalsAvailable = withArrivals.length > 0;
    const latestWithArrival = arrivalsAvailable ? withArrivals[withArrivals.length - 1] : null;
    const totalReportedArrivals = arrivalsAvailable
      ? Math.round(withArrivals.reduce((s, r) => s + (r.arrivals || 0), 0))
      : null;

    crops.push({
      commodityId: latest.commodityId,
      commodity: latest.commodity,
      commodityKn: latest.commodityKn,
      priceUnit: latest.priceUnit,
      observationCount: list.length,
      firstDate: first.date,
      latestDate: latest.date,
      latestModalPrice: latest.modalPrice,
      earliestModalPrice: first.modalPrice,
      minModalPrice,
      maxModalPrice,
      avgModalPrice,
      priceChangeAmount,
      priceChangePct,
      priceTrend,
      frequencyTrend,
      frequencyFirstHalf: firstHalf,
      frequencySecondHalf: secondHalf,
      arrivalsAvailable,
      latestArrivals: latestWithArrival ? latestWithArrival.arrivals : null,
      totalReportedArrivals,
      arrivalsUnit: latestWithArrival ? latestWithArrival.arrivalsUnit : null,
      arrivalsObservationCount: withArrivals.length,
      arrivalsNote: arrivalsAvailable
        ? latestWithArrival!.arrivals === 0
          ? 'Source explicitly reported 0 arrivals on the latest observation date.'
          : `Reported across ${withArrivals.length} of ${list.length} observation(s).`
        : 'No arrival data available from source for this crop in the selected period.',
      sources: Array.from(new Set(list.map(r => r.source))),
      history: list.map(r => ({
        date: r.date,
        modalPrice: r.modalPrice,
        minPrice: r.minPrice,
        maxPrice: r.maxPrice,
        arrivals: r.arrivals,
        arrivalsUnit: r.arrivalsUnit,
        arrivalsAvailable: r.arrivalsAvailable,
        source: r.source
      }))
    });
  }

  crops.sort((a, b) => b.observationCount - a.observationCount || b.latestDate.localeCompare(a.latestDate));

  const latestObservationDate = allDates.length > 0 ? allDates[allDates.length - 1] : null;
  const freshness = classifyFreshness({
    latestObservationDate,
    lastUpdatedAt,
    origin: filtered.length > 0 ? origin : 'none',
    metaMode,
    nowMs
  });

  return {
    market: {
      marketId: market.marketId,
      marketName: market.marketName,
      marketNameKn: market.marketNameKn,
      district: market.district,
      districtKn: market.districtKn,
      taluk: market.taluk,
      lat: market.lat,
      lng: market.lng,
      coordinatePrecision: market.coordinatePrecision,
      coordinateSource: market.coordinateSource
    },
    period: {
      startDate: effectiveStart,
      endDate: effectiveEnd,
      totalObservations: dedupMap.size,
      distinctDates: allDates.length,
      commoditiesCount: crops.length
    },
    freshness,
    hasEnoughHistory: crops.some(c => c.observationCount >= 2),
    methodology: {
      priceChangeMethod:
        'Compares earliest and latest recorded modal price (₹/quintal) within the selected date range when at least 2 observations exist.',
      frequencyMethod:
        'Compares number of distinct reported dates in the second half vs. first half of the selected date range.',
      arrivalsPolicy:
        'Displays arrival quantity only when explicitly provided by the upstream source. Missing values (e.g., Agmarknet endpoint without arrivals) are shown as unavailable rather than 0.',
      forecastNotice:
        'Descriptive historical observations only — not a price or demand forecast.'
    },
    crops
  };
}
