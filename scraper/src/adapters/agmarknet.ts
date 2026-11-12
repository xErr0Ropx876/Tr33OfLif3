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

    try {
      const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${this.apiKey}&format=json&filters[state]=Karnataka&limit=100`;
      const response = await axios.get(url, { timeout: 6000 });

      if (!response.data || !response.data.records) {
        throw new Error('Agmarknet response missing records array');
      }

      const rows: RawMandiRow[] = response.data.records.map((rec: any) => ({
        market: rec.market || rec.market_name || '',
        district: rec.district || '',
        commodity: rec.commodity || '',
        variety: rec.variety || '',
        grade: rec.grade || 'FAQ',
        arrivals: parseFloat(rec.arrivals) || 0,
        arrivalsUnit: 'Quintal',
        minPrice: parseFloat(rec.min_price) || 0,
        maxPrice: parseFloat(rec.max_price) || 0,
        modalPrice: parseFloat(rec.modal_price) || 0,
        date: rec.arrival_date || dateStr || new Date().toISOString().split('T')[0],
        source: this.name
      }));

      return rows.filter(r => r.market && r.commodity && r.modalPrice > 0);
    } catch (err: any) {
      throw new Error(`Agmarknet data.gov.in query failed: ${err.message}`);
    }
  }
}
