import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import {
  haversineDistanceKm,
  MARKET_LOCATION_REGISTRY,
  normalizeCommodityKey,
  resolveAreaCoordinates,
  resolveMarketLocation
} from '../src/market-registry.js';
import {
  buildNearbyMarketsResponse,
  classifyFreshness,
  coerceHistoricalRecord,
  computeMarketCropTrends,
  normalizeArrivalHonesty
} from '../src/market-analytics.js';
import { normalizeRecord } from '../../scraper/src/normalizer.js';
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

describe('Nearby APMC Discovery, Arrival Honesty & Historical Crop Trends', () => {
  it('resolves Karnataka APMC aliases accurately and returns null for unknown/ambiguous markets', () => {
    assert.equal(resolveMarketLocation('Hubli (Amaragol)')?.marketId, 'hubballi');
    assert.equal(resolveMarketLocation('Hanagal')?.marketId, 'hangal');
    assert.equal(resolveMarketLocation('Dharwar')?.marketId, 'dharwad');
    assert.equal(resolveMarketLocation('Shimoga')?.marketId, 'shivamogga');
    assert.equal(resolveMarketLocation('Bailahongal')?.marketId, 'bailhongal');
    assert.equal(resolveMarketLocation('Kalagategi')?.marketId, 'kalaghatgi');
    assert.equal(resolveMarketLocation('Completely Fake Bazaar XYZ'), null);

    const devihosur = resolveAreaCoordinates({ district: 'Haveri', taluk: 'Haveri', village: 'Devihosur' });
    assert.ok(devihosur);
    assert.equal(devihosur!.village, 'Devihosur');
    assert.equal(resolveAreaCoordinates({ district: 'Atlantis' }), null);
  });

  it('distinguishes missing arrival data from true zero arrivals across Agmarknet and KSAMB records', () => {
    // 1. Scraper normalizer keeps null when Agmarknet does not provide arrivals
    const agmarknetNorm = normalizeRecord({
      market: 'Haveri',
      district: 'Haveri',
      commodity: 'Paddy',
      minPrice: 2000,
      modalPrice: 2150,
      maxPrice: 2250,
      arrivals: null,
      arrivalsUnit: null,
      date: '2026-12-30',
      source: 'Agmarknet (data.gov.in)'
    });
    assert.ok(agmarknetNorm);
    assert.equal(agmarknetNorm!.arrivals, null);
    assert.equal(agmarknetNorm!.arrivalsUnit, null);
    assert.equal(agmarknetNorm!.arrivalsAvailable, false);
    assert.ok(agmarknetNorm!.flags.includes('ARRIVALS_NOT_PROVIDED'));

    // 2. True reported zero from KSAMB stays true 0
    const ksambZero = normalizeRecord({
      market: 'Byadgi',
      district: 'Haveri',
      commodity: 'Chilli',
      minPrice: 20000,
      modalPrice: 25000,
      maxPrice: 28000,
      arrivals: 0,
      arrivalsUnit: 'Quintal',
      date: '2026-12-30',
      source: 'Krishi Marata Vahini (KSAMB)'
    });
    assert.ok(ksambZero);
    assert.equal(ksambZero!.arrivals, 0);
    assert.equal(ksambZero!.arrivalsAvailable, true);

    // 3. Legacy stored Agmarknet row with fabricated arrivals: 0 is treated as unavailable
    const legacy = normalizeArrivalHonesty({
      source: 'Agmarknet (data.gov.in)',
      arrivals: 0,
      arrivalsUnit: 'Quintal'
    });
    assert.equal(legacy.arrivalsAvailable, false);
    assert.equal(legacy.arrivals, null);

    // 4. Explicit true zero remains available
    const explicitZero = normalizeArrivalHonesty({
      source: 'Krishi Marata Vahini (KSAMB)',
      arrivals: 0,
      arrivalsUnit: 'Quintal',
      arrivalsAvailable: true
    });
    assert.equal(explicitZero.arrivalsAvailable, true);
    assert.equal(explicitZero.arrivals, 0);
  });

  it('filters nearby APMCs by radius, sorts strictly by Haversine distance, and handles empty results', () => {
    const haveriLat = 14.8;
    const haveriLng = 75.4;

    const dByadgi = haversineDistanceKm(haveriLat, haveriLng, 14.6744, 75.483);
    assert.ok(dByadgi > 10 && dByadgi < 25, `Expected ~16 km to Byadgi, got ${dByadgi}`);

    const within30 = buildNearbyMarketsResponse({
      centerLat: haveriLat,
      centerLng: haveriLng,
      centerLabel: 'Haveri',
      centerMode: 'manual',
      radiusKm: 30,
      registry: MARKET_LOCATION_REGISTRY,
      snapshot: null,
      historicalRecords: [],
      origin: 'none'
    });
    assert.ok(within30.markets.length >= 2);
    assert.equal(within30.markets[0].marketId, 'haveri');
    for (let i = 1; i < within30.markets.length; i++) {
      assert.ok(within30.markets[i].distanceKm >= within30.markets[i - 1].distanceKm);
      assert.ok(within30.markets[i].distanceKm <= 30);
    }

    // Empty radius far from Karnataka
    const emptyRes = buildNearbyMarketsResponse({
      centerLat: 28.6139,
      centerLng: 77.209,
      centerLabel: 'New Delhi',
      centerMode: 'gps',
      radiusKm: 50,
      registry: MARKET_LOCATION_REGISTRY,
      snapshot: null,
      historicalRecords: [],
      origin: 'none'
    });
    assert.equal(emptyRes.count, 0);
    assert.equal(emptyRes.markets.length, 0);
    assert.equal(emptyRes.freshness.status, 'unavailable');
  });

  it('groups historical records by normalized commodityId, computes frequency/price trends, and flags insufficient history', () => {
    const market = resolveMarketLocation('haveri')!;
    assert.equal(normalizeCommodityKey('paddy', 'Paddy (IR-64 / Sona Masoori)').id, 'paddy');
    assert.equal(normalizeCommodityKey(undefined, 'Paddy').id, 'paddy');

    const rawRecords = [
      // Paddy appears once in first half (2026-12-01..10) and 3 times in second half (2026-12-11..20)
      {
        docId: '1',
        date: '2026-12-02',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodityId: 'paddy',
        commodity: 'Paddy (IR-64 / Sona Masoori)',
        modalPrice: 2000,
        minPrice: 1900,
        maxPrice: 2100,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      },
      {
        docId: '2',
        date: '2026-12-12',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodity: 'Paddy',
        modalPrice: 2100,
        minPrice: 2000,
        maxPrice: 2200,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      },
      {
        docId: '3',
        date: '2026-12-15',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodity: 'Paddy',
        modalPrice: 2150,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      },
      {
        docId: '4',
        date: '2026-12-19',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodity: 'Paddy',
        modalPrice: 2200,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      },
      // Maize has only 1 observation -> insufficient history
      {
        docId: '5',
        date: '2026-12-18',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodity: 'Maize',
        modalPrice: 1850,
        arrivals: 0,
        arrivalsUnit: 'Quintal',
        arrivalsAvailable: true,
        source: 'Krishi Marata Vahini (KSAMB)'
      }
    ]
      .map(coerceHistoricalRecord)
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const trends = computeMarketCropTrends({
      market,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      records: rawRecords,
      lastUpdatedAt: '2026-12-20T10:00:00Z',
      origin: 'db_live',
      nowMs: new Date('2026-12-20T12:00:00Z').getTime()
    });

    assert.equal(trends.freshness.status, 'live');
    assert.equal(trends.crops.length, 2);

    const paddy = trends.crops.find(c => c.commodityId === 'paddy')!;
    assert.equal(paddy.observationCount, 4);
    assert.equal(paddy.priceChangeAmount, 200);
    assert.equal(paddy.priceChangePct, 10);
    assert.equal(paddy.priceTrend, 'UP');
    assert.equal(paddy.frequencyTrend, 'MORE_FREQUENT');
    assert.equal(paddy.arrivalsAvailable, false);
    assert.equal(paddy.latestArrivals, null);

    const maize = trends.crops.find(c => c.commodityId === 'maize')!;
    assert.equal(maize.observationCount, 1);
    assert.equal(maize.priceChangeAmount, null);
    assert.equal(maize.priceTrend, 'INSUFFICIENT_HISTORY');
    assert.equal(maize.frequencyTrend, 'INSUFFICIENT_HISTORY');
    assert.equal(maize.arrivalsAvailable, true);
    assert.equal(maize.latestArrivals, 0);

    // Freshness check: stale vs cached vs unavailable
    assert.equal(
      classifyFreshness({
        latestObservationDate: '2026-11-01',
        lastUpdatedAt: '2026-12-30T00:00:00Z',
        origin: 'db_live',
        nowMs: new Date('2026-12-30T12:00:00Z').getTime()
      }).status,
      'stale'
    );
    assert.equal(
      classifyFreshness({
        latestObservationDate: '2026-12-30',
        lastUpdatedAt: '2026-12-30T00:00:00Z',
        origin: 'file_cache',
        nowMs: new Date('2026-12-30T12:00:00Z').getTime()
      }).status,
      'cached'
    );
    assert.equal(
      classifyFreshness({
        latestObservationDate: null,
        lastUpdatedAt: null,
        origin: 'none'
      }).status,
      'unavailable'
    );
  });

  it('serves /api/mandi/locations, /api/mandi/nearby, and /api/mandi/markets/:marketId/trends with validation and empty states', async () => {
    const store = new InMemoryAuthoritativeStore();
    store.mandiPricesData = [
      {
        docId: '2026-12-28_haveri_paddy',
        date: '2026-12-28',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodityId: 'paddy',
        commodity: 'Paddy',
        modalPrice: 2150,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      },
      {
        docId: '2026-12-30_haveri_paddy',
        date: '2026-12-30',
        marketId: 'haveri',
        marketName: 'Haveri APMC',
        district: 'Haveri',
        commodityId: 'paddy',
        commodity: 'Paddy',
        modalPrice: 2210,
        arrivals: null,
        arrivalsAvailable: false,
        source: 'Agmarknet (data.gov.in)'
      }
    ];
    store.mandiLatestData = {
      latest: {
        haveri_paddy: {
          ...store.mandiPricesData[1],
          docId: 'haveri_paddy'
        }
      },
      meta: { lastRunAt: '2026-12-30T12:00:00Z', mode: 'live', source: 'Agmarknet (data.gov.in)' },
      logs: []
    };

    const gw = new FirebaseAdminGateway(store);
    const app = createApp({ firebase: gw });
    const srv = await startTestServer(app);

    try {
      const locs = await fetch(`${srv.baseUrl}/api/mandi/locations`).then(r => r.json());
      assert.ok(Array.isArray(locs.districts) && locs.districts.length >= 5);
      assert.ok(Array.isArray(locs.markets) && locs.markets.length >= 20);

      // Missing query params -> 400
      const badReq = await fetch(`${srv.baseUrl}/api/mandi/nearby`);
      assert.equal(badReq.status, 400);

      // Unknown manual area -> 404
      const unknownArea = await fetch(`${srv.baseUrl}/api/mandi/nearby?district=NoSuchPlace`);
      assert.equal(unknownArea.status, 404);

      // Valid manual area query
      const nearby = await fetch(`${srv.baseUrl}/api/mandi/nearby?district=Haveri&taluk=Haveri&radiusKm=50`).then(r =>
        r.json()
      );
      assert.ok(nearby.markets.some((m: any) => m.marketId === 'haveri'));
      assert.ok(nearby.markets.some((m: any) => m.marketId === 'byadgi'));
      assert.ok(nearby.markets.every((m: any) => m.distanceKm <= 50));

      // Valid trends query
      const trends = await fetch(
        `${srv.baseUrl}/api/mandi/markets/haveri/trends?startDate=2026-12-01&endDate=2026-12-31`
      ).then(r => r.json());
      assert.equal(trends.crops.length, 1);
      assert.equal(trends.crops[0].priceChangeAmount, 60);
      assert.equal(trends.crops[0].arrivalsAvailable, false);

      // Unknown market -> 404
      const unknownMarket = await fetch(`${srv.baseUrl}/api/mandi/markets/unknown_xyz/trends`);
      assert.equal(unknownMarket.status, 404);

      // Invalid startDate -> 400
      const badDate = await fetch(`${srv.baseUrl}/api/mandi/markets/haveri/trends?startDate=not-a-date`);
      assert.equal(badDate.status, 400);
    } finally {
      await srv.close();
    }
  });
});
