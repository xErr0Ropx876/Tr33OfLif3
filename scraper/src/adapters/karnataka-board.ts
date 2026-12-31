import axios from 'axios';
import * as cheerio from 'cheerio';
import { SourceAdapter } from './interface.js';
import { RawMandiRow } from '../types.js';

function parseArrivalQuantity(rawText: string): number | null {
  const cleaned = rawText.replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '--' || /^n\/?a$/i.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export class KarnatakaMarketingBoardAdapter implements SourceAdapter {
  name = 'Krishi Marata Vahini (KSAMB)';
  private readonly baseUrl = 'https://krishimaratavahini.kar.nic.in/';
  private readonly userAgent = 'TreeOfLife-KrishiOS/1.0 (+https://tree-of-life-krishi.app; agronomy-research)';

  async fetch(dateStr?: string): Promise<RawMandiRow[]> {
    // Format target date or default to today
    const now = new Date();
    const d = dateStr || `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    try {
      // KSAMB Daily Commodity arrival & price report endpoint
      const response = await axios.get(`${this.baseUrl}MainPage/DailyArrivalPriceReport.aspx`, {
        timeout: 5000,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml'
        }
      });

      const $ = cheerio.load(response.data);
      const rows: RawMandiRow[] = [];

      // Parse table rows
      $('table.table-bordered tr, table#grdDailyReport tr').each((i, el) => {
        if (i === 0) return; // skip header
        const cols = $(el).find('td');
        if (cols.length >= 7) {
          const market = $(cols[0]).text().trim();
          const commodity = $(cols[1]).text().trim();
          const variety = $(cols[2]).text().trim();
          const arrivals = parseArrivalQuantity($(cols[3]).text());
          const minPrice = parseFloat($(cols[4]).text().replace(/,/g, '').trim()) || 0;
          const maxPrice = parseFloat($(cols[5]).text().replace(/,/g, '').trim()) || 0;
          const modalPrice = parseFloat($(cols[6]).text().replace(/,/g, '').trim()) || 0;

          if (market && commodity && modalPrice > 0) {
            rows.push({
              market,
              commodity,
              variety,
              arrivals,
              arrivalsUnit: arrivals !== null ? 'Quintal' : null,
              minPrice,
              maxPrice,
              modalPrice,
              date: d,
              source: this.name
            });
          }
        }
      });

      return rows;
    } catch (err: any) {
      // If live page is unreachable (common in restricted container or offline demo), throw to trigger fallback
      throw new Error(`KSAMB live portal query failed: ${err.message}`);
    }
  }
}
