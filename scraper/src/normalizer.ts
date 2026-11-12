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
  'groundnut': { id: 'groundnut', canonical: 'Groundnut' }
};

export const MARKET_ALIASES: Record<string, { id: string; canonical: string; district: string }> = {
  'haveri': { id: 'haveri', canonical: 'Haveri APMC', district: 'Haveri' },
  'byadgi': { id: 'byadgi', canonical: 'Byadgi APMC', district: 'Haveri' },
  'ranebennur': { id: 'ranebennur', canonical: 'Ranebennur APMC', district: 'Haveri' },
  'hirekerur': { id: 'hirekerur', canonical: 'Hirekerur APMC', district: 'Haveri' },
  'davanagere': { id: 'davanagere', canonical: 'Davanagere APMC', district: 'Davanagere' },
  'davangere': { id: 'davanagere', canonical: 'Davanagere APMC', district: 'Davanagere' },
  'hubballi': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'hubli': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'hubballi (amaragol)': { id: 'hubballi', canonical: 'Hubballi (Amaragol) APMC', district: 'Dharwad' },
  'shimoga': { id: 'shimoga', canonical: 'Shivamogga APMC', district: 'Shivamogga' },
  'shivamogga': { id: 'shimoga', canonical: 'Shivamogga APMC', district: 'Shivamogga' }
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
      // YYYY-MM-DD
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    } else {
      // DD-MM-YYYY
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

  // If unknown market, derive safe fallback
  if (!matchedMarket) {
    const safeId = cleanMarket.replace(/[^a-z0-9]/g, '_').slice(0, 20);
    matchedMarket = {
      id: safeId,
      canonical: raw.market,
      district: raw.district || 'Karnataka'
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
    // Unsupported or unknown commodity outside the tracked list
    return null;
  }

  const isoDate = normalizeDate(raw.date);
  const docId = `${isoDate}_${matchedMarket.id}_${matchedCommodity.id}`;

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
    arrivals: Math.round(raw.arrivals),
    arrivalsUnit: raw.arrivalsUnit || 'Quintal',
    source: raw.source || 'Karnataka APMC',
    scrapedAt: new Date().toISOString(),
    flags: []
  };
}
