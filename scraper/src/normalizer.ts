import { RawMandiRow, NormalizedMandiRecord } from './types.js';

export const COMMODITY_MAP: Record<string, { id: string; canonical: string }> = {
  'paddy': { id: 'paddy', canonical: 'Paddy' },
  'paddy(dhan)(common)': { id: 'paddy', canonical: 'Paddy' },
  'paddy(dhan)': { id: 'paddy', canonical: 'Paddy' },
  'rice': { id: 'paddy', canonical: 'Paddy' },
  'maize': { id: 'maize', canonical: 'Maize' },
  'cotton': { id: 'cotton', canonical: 'Cotton' },
  'ragi': { id: 'ragi', canonical: 'Ragi (Finger Millet)' },
  'jowar': { id: 'jowar', canonical: 'Jowar (Sorghum)' },
  'tur': { id: 'tur', canonical: 'Tur (Red Gram)' },
  'arhar': { id: 'tur', canonical: 'Tur (Red Gram)' },
  'chilli': { id: 'chilli', canonical: 'Chilli (Byadgi)' },
  'chilli red': { id: 'chilli', canonical: 'Chilli (Byadgi)' },
  'byadgi chilli': { id: 'chilli', canonical: 'Chilli (Byadgi)' },
  'arecanut': { id: 'arecanut', canonical: 'Arecanut' },
  'coconut': { id: 'coconut', canonical: 'Coconut' },
  'copra': { id: 'coconut', canonical: 'Copra' },
  'tomato': { id: 'tomato', canonical: 'Tomato' },
  'onion': { id: 'onion', canonical: 'Onion' },
  'potato': { id: 'potato', canonical: 'Potato' },
  'groundnut': { id: 'groundnut', canonical: 'Groundnut' },
  'soyabean': { id: 'soybean', canonical: 'Soybean' },
  'soybean': { id: 'soybean', canonical: 'Soybean' },
  'sugarcane': { id: 'sugarcane', canonical: 'Sugarcane' }
};

export const MARKET_ALIASES: Record<string, { id: string; canonical: string; district: string }> = {
  'haveri': { id: 'haveri', canonical: 'Haveri APMC', district: 'Haveri' },
  'byadgi': { id: 'byadgi', canonical: 'Byadgi APMC', district: 'Haveri' },
  'byadagi': { id: 'byadgi', canonical: 'Byadgi APMC', district: 'Haveri' },
  'ranebennur': { id: 'ranebennur', canonical: 'Ranebennur APMC', district: 'Haveri' },
  'hirekerur': { id: 'hirekerur', canonical: 'Hirekerur APMC', district: 'Haveri' },
  'hangal': { id: 'hangal', canonical: 'Hangal APMC', district: 'Haveri' },
  'hanagal': { id: 'hangal', canonical: 'Hangal APMC', district: 'Haveri' },
  'savanur': { id: 'savanur', canonical: 'Savanur APMC', district: 'Haveri' },
  'shiggaon': { id: 'shiggaon', canonical: 'Shiggaon APMC', district: 'Haveri' },
  'rattihalli': { id: 'rattihalli', canonical: 'Rattihalli APMC', district: 'Haveri' },
  'davanagere': { id: 'davanagere', canonical: 'Davanagere APMC', district: 'Davanagere' },
  'davangere': { id: 'davanagere', canonical: 'Davanagere APMC', district: 'Davanagere' },
  'harihar': { id: 'harihar', canonical: 'Harihar APMC', district: 'Davanagere' },
  'hubballi': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'hubli': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'hubli (amaragol)': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'hubballi (amaragol)': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'dharwad': { id: 'dharwad', canonical: 'Dharwad APMC', district: 'Dharwad' },
  'dharwar': { id: 'dharwad', canonical: 'Dharwad APMC', district: 'Dharwad' },
  'annigeri': { id: 'annigeri', canonical: 'Annigeri APMC', district: 'Dharwad' },
  'kundagol': { id: 'kundagol', canonical: 'Kundagol APMC', district: 'Dharwad' },
  'kalaghatgi': { id: 'kalaghatgi', canonical: 'Kalaghatgi APMC', district: 'Dharwad' },
  'kalagategi': { id: 'kalaghatgi', canonical: 'Kalaghatgi APMC', district: 'Dharwad' },
  'shimoga': { id: 'shivamogga', canonical: 'Shivamogga APMC', district: 'Shivamogga' },
  'shivamogga': { id: 'shivamogga', canonical: 'Shivamogga APMC', district: 'Shivamogga' },
  'shikaripura': { id: 'shikaripura', canonical: 'Shikaripura APMC', district: 'Shivamogga' },
  'bhadravathi': { id: 'bhadravathi', canonical: 'Bhadravathi APMC', district: 'Shivamogga' },
  'belagavi': { id: 'belagavi', canonical: 'Belagavi APMC', district: 'Belagavi' },
  'belgaum': { id: 'belagavi', canonical: 'Belagavi APMC', district: 'Belagavi' },
  'athani': { id: 'athani', canonical: 'Athani APMC', district: 'Belagavi' },
  'ramdurg': { id: 'ramdurg', canonical: 'Ramdurg APMC', district: 'Belagavi' },
  'ramdurga': { id: 'ramdurg', canonical: 'Ramdurg APMC', district: 'Belagavi' },
  'kudchi': { id: 'kudchi', canonical: 'Kudchi APMC', district: 'Belagavi' },
  'bailhongal': { id: 'bailhongal', canonical: 'Bailhongal APMC', district: 'Belagavi' },
  'bailahongal': { id: 'bailhongal', canonical: 'Bailhongal APMC', district: 'Belagavi' },
  'nippani': { id: 'nippani', canonical: 'Nippani APMC', district: 'Belagavi' },
  'gokak': { id: 'gokak', canonical: 'Gokak APMC', district: 'Belagavi' }
};

export function normalizeDate(dateStr: string): string {
  if (!dateStr) return new Date().toISOString().split('T')[0];

  // If already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr;
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY
  const parts = dateStr.split(/[/.-]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    } else {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }

  return new Date().toISOString().split('T')[0];
}

export function normalizeRecord(raw: RawMandiRow): NormalizedMandiRecord | null {
  const cleanMarket = raw.market.trim().toLowerCase();
  let matchedMarket = MARKET_ALIASES[cleanMarket];
  if (!matchedMarket) {
    for (const [alias, meta] of Object.entries(MARKET_ALIASES)) {
      if (cleanMarket.includes(alias)) {
        matchedMarket = meta;
        break;
      }
    }
  }

  // If unknown market, derive safe fallback id without inventing coordinates
  if (!matchedMarket) {
    const safeId = cleanMarket.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
    matchedMarket = {
      id: safeId || 'unknown_market',
      canonical: raw.market.trim(),
      district: raw.district?.trim() || 'Karnataka'
    };
  }

  const cleanCommodity = raw.commodity.trim().toLowerCase();
  let matchedCommodity = COMMODITY_MAP[cleanCommodity];
  if (!matchedCommodity) {
    for (const [alias, meta] of Object.entries(COMMODITY_MAP)) {
      if (cleanCommodity.includes(alias)) {
        matchedCommodity = meta;
        break;
      }
    }
  }

  if (!matchedCommodity) {
    return null;
  }

  const isoDate = normalizeDate(raw.date);
  const docId = `${isoDate}_${matchedMarket.id}_${matchedCommodity.id}`;

  const hasValidArrivals =
    raw.arrivals !== null &&
    raw.arrivals !== undefined &&
    Number.isFinite(raw.arrivals) &&
    raw.arrivals >= 0;

  return {
    docId,
    date: isoDate,
    marketId: matchedMarket.id,
    marketName: matchedMarket.canonical,
    district: matchedMarket.district,
    commodity: matchedCommodity.canonical,
    commodityId: matchedCommodity.id,
    variety: raw.variety || 'FAQ',
    grade: raw.grade || 'FAQ',
    unit: '₹/quintal',
    minPrice: Math.round(raw.minPrice),
    maxPrice: Math.round(raw.maxPrice),
    modalPrice: Math.round(raw.modalPrice),
    arrivals: hasValidArrivals ? Math.round(raw.arrivals!) : null,
    arrivalsUnit: hasValidArrivals ? raw.arrivalsUnit || 'Quintal' : null,
    arrivalsAvailable: hasValidArrivals,
    source: raw.source || 'Karnataka APMC',
    scrapedAt: new Date().toISOString(),
    flags: hasValidArrivals ? [] : ['ARRIVALS_NOT_PROVIDED']
  };
}
