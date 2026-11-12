import fs from 'fs';
import path from 'path';
import {
  SEED_TREATMENTS,
  SEED_VARIETIES,
  SEED_CROP_BUDGETS,
  SEED_MSP,
  SEED_MILL_PAYMENTS,
  SEED_KCC_TERMS
} from '../server/src/reference-data.js';

async function seed() {
  console.log('\n--- SEEDING TREE OF LIFE DEMO ENVIRONMENT ---');

  // 1. Prepare 30 days of Mandi prices
  const cachePath = path.resolve(process.cwd(), 'public/mandi_data_cache.json');
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });

  const prices: Record<string, any> = {};
  const latest: Record<string, any> = {};

  const markets = [
    { id: 'haveri', name: 'Haveri APMC', district: 'Haveri', basePaddy: 2180, arrivals: 420 },
    { id: 'byadgi', name: 'Byadgi APMC', district: 'Haveri', basePaddy: 2210, arrivals: 310, isTop: true },
    { id: 'ranebennur', name: 'Ranebennur APMC', district: 'Haveri', basePaddy: 2150, arrivals: 250 },
    { id: 'davanagere', name: 'Davanagere APMC', district: 'Davanagere', basePaddy: 2190, arrivals: 650 },
    { id: 'hubballi', name: 'Hubballi (Amaragol) APMC', district: 'Dharwad', basePaddy: 2175, arrivals: 480 }
  ];

  // Generate 30 days of historical trend
  for (let d = 30; d >= 0; d--) {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() - d);
    const dateStr = targetDate.toISOString().split('T')[0];

    for (const m of markets) {
      const wobble = (Math.sin(d / 3 + m.basePaddy) * 35);
      const modal = Math.round(m.basePaddy - (d * 1.5) + wobble);
      const docId = `${dateStr}_${m.id}_paddy`;

      const record = {
        docId,
        date: dateStr,
        marketId: m.id,
        marketName: m.name,
        district: m.district,
        commodity: 'Paddy (IR-64 / Sona Masoori)',
        commodityId: 'paddy',
        variety: 'FAQ',
        grade: 'Grade-A',
        minPrice: modal - 120,
        modalPrice: modal,
        maxPrice: modal + 100,
        arrivals: m.arrivals,
        arrivalsUnit: 'Bags (75kg)',
        unit: '₹/quintal',
        source: 'Krishi Marata Vahini (KSAMB)',
        scrapedAt: new Date().toISOString(),
        flags: []
      };

      prices[docId] = record;

      if (d === 0) {
        latest[`${m.id}_paddy`] = {
          ...record,
          docId: `${m.id}_paddy`,
          prevModal: modal - (m.id === 'haveri' ? 40 : 25),
          delta: m.id === 'haveri' ? 40 : 25,
          pctChange: m.id === 'haveri' ? 1.8 : 1.2,
          isTopRate: m.isTop || false
        };
      }
    }
  }

  // 2. Meta status
  const meta = {
    lastRunAt: new Date().toISOString(),
    lastGoodDate: new Date().toISOString().split('T')[0],
    status: 'ok',
    mode: 'live',
    source: 'Krishi Marata Vahini (KSAMB)',
    rows: Object.keys(prices).length,
    marketsReporting: markets.length,
    errors: []
  };

  const logs = [
    {
      id: 'log_seed',
      time: new Date().toISOString(),
      rows: Object.keys(prices).length,
      durationMs: 380,
      mode: 'live',
      source: 'Krishi Marata Vahini (KSAMB)',
      status: 'ok'
    }
  ];

  const payload = {
    prices,
    latest,
    meta,
    logs,
    demoProfile: {
      name: 'Ramesh Gowda',
      village: 'Devihosur',
      taluk: 'Haveri',
      district: 'Haveri',
      acres: 3,
      crops: ['Paddy BPT-5204', 'Sugarcane Co-86032'],
      role: 'farmer'
    }
  };

  fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2));
  console.log(`[SEED OK] Pre-seeded 30-day APMC prices, latest rates, and demo profile to ${cachePath}`);
  console.log(`[SEED OK] Reference data loaded: ${Object.keys(SEED_TREATMENTS).length} treatments, ${SEED_VARIETIES.length} varieties, ${SEED_MSP.length} MSP records.`);
  console.log('--- SEEDING COMPLETE ---\n');
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
