import axios from 'axios';
import { SourceAdapter } from './interface.js';
import { RawMandiRow } from '../types.js';

export class AgmarknetAdapter implements SourceAdapter {
  name = 'Agmarknet (data.gov.in)';
  private readonly apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey || process.env.DATA_GOV_API_KEY || '';
  }

  async fetch(dateStr?: string): Promise<RawMandiRow[]> {
    if (!this.apiKey) {
      throw new Error('DATA_GOV_API_KEY is not configured for Agmarknet adapter');
    }

    // Target Karnataka districts relevant to Tree of Life
    const districts = ['Haveri', 'Dharwad', 'Davanagere', 'Shimoga', 'Belgaum'];
    const allRows: RawMandiRow[] = [];

    for (const district of districts) {
      try {
        const url = `https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24?api-key=${this.apiKey}&format=json&filters[State]=Karnataka&filters[District]=${encodeURIComponent(district)}&limit=100`;
        const response = await axios.get(url, { timeout: 8000 });

        if (!response.data || !response.data.records) {
          continue;
        }

        const rows: RawMandiRow[] = response.data.records.map((rec: any) => ({
          market: rec.Market || '',
          district: rec.District || district,
          commodity: rec.Commodity || '',
          variety: rec.Variety || '',
          grade: rec.Grade || 'FAQ',
          arrivals: 0, // Not provided by this endpoint
          arrivalsUnit: 'Quintal',
          minPrice: parseFloat(rec.Min_Price) || 0,
          maxPrice: parseFloat(rec.Max_Price) || 0,
          modalPrice: parseFloat(rec.Modal_Price) || 0,
          date: rec.Arrival_Date || dateStr || new Date().toISOString().split('T')[0],
          source: this.name
        }));

        allRows.push(...rows.filter(r => r.market && r.commodity && r.modalPrice > 0));
      } catch (err: any) {
        console.warn(`  [Agmarknet] Failed to fetch ${district}: ${err.message}`);
      }
    }

    if (allRows.length === 0) {
      throw new Error(`Agmarknet returned 0 valid records across all districts`);
    }

    return allRows;
  }
}
