#!/usr/bin/env node
/**
 * Tree of Life — Scheduled Mandi Price Scraper
 * 
 * Runs the APMC mandi scraper on a configurable interval to keep
 * crop prices fresh in public/mandi_data_cache.json.
 * 
 * Usage:
 *   npx tsx scraper/src/scheduled-scraper.ts [--interval 15m]
 * 
 * Options:
 *   --interval  Scrape interval (e.g. 5m, 15m, 1h, 30s). Default: 15m
 *   --markets   Comma-separated market ids. Default: all tracked markets
 *   --commodities Comma-separated commodity ids. Default: all tracked
 */
import { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { KarnatakaMarketingBoardAdapter } from './adapters/karnataka-board.js';
import { AgmarknetAdapter } from './adapters/agmarknet.js';
import { normalizeRecord } from './normalizer.js';
import { validateRecord } from './validator.js';
import { upsertMandiRecords } from './firestore-writer.js';
import { RawMandiRow, NormalizedMandiRecord } from './types.js';

dotenv.config();

const program = new Command();

program
  .name('tree-of-life-scheduled-scraper')
  .description('Periodic APMC Mandi price scraper for live price updates')
  .option('-i, --interval <duration>', 'Scrape interval (e.g. 30s, 5m, 15m, 1h)', '15m')
  .option('-m, --markets <list>', 'Comma-separated target market ids', 'haveri,byadgi,ranebennur,davanagere,hubballi')
  .option('-c, --commodities <list>', 'Comma-separated commodity ids', 'paddy,maize,cotton,chilli')
  .parse(process.argv);

const options = program.opts();

function parseInterval(str: string): number {
  const match = str.match(/^(\d+(?:\.\d+)?)\s*(s|m|h|ms)?$/i);
  if (!match) return 15 * 60 * 1000; // default 15m
  const val = parseFloat(match[1]);
  const unit = (match[2] || 'm').toLowerCase();
  switch (unit) {
    case 'ms': return val;
    case 's': return val * 1000;
    case 'm': return val * 60 * 1000;
    case 'h': return val * 3600 * 1000;
    default: return val * 60 * 1000;
  }
}

function timestamp(): string {
  const d = new Date();
  return `\x1b[90m[${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}]\x1b[0m`;
}

let runCount = 0;

async function scrapeOnce(): Promise<void> {
  runCount++;
  const startTime = Date.now();
  const targetMarkets = options.markets.split(',').map((s: string) => s.trim().toLowerCase());
  const targetCommodities = options.commodities.split(',').map((s: string) => s.trim().toLowerCase());

  let rawRows: RawMandiRow[] = [];
  let sourceName = 'Krishi Marata Vahini (KSAMB)';
  let mode: 'live' | 'replay' = 'live';

  // 1. Try live sources
  try {
    console.log(`${timestamp()} \x1b[34m[RUN #${runCount}]\x1b[0m Fetching from \x1b[1m${sourceName}\x1b[0m...`);
    const primary = new KarnatakaMarketingBoardAdapter();
    rawRows = await primary.fetch();
    console.log(`${timestamp()} \x1b[32m[LIVE OK]\x1b[0m ${rawRows.length} records from KSAMB (${Date.now() - startTime}ms)`);
  } catch (primaryErr: any) {
    console.warn(`${timestamp()} \x1b[33m[WARN]\x1b[0m Primary failed: ${primaryErr.message}. Trying Agmarknet...`);
    try {
      const fallback = new AgmarknetAdapter();
      sourceName = 'Agmarknet (data.gov.in)';
      rawRows = await fallback.fetch();
      console.log(`${timestamp()} \x1b[32m[LIVE OK]\x1b[0m ${rawRows.length} records from Agmarknet`);
    } catch (fallbackErr: any) {
      console.warn(`${timestamp()} \x1b[33m[FALLBACK]\x1b[0m Live unavailable. Using replay fixture.`);
      mode = 'replay';
      const fixturePath = path.resolve(process.cwd(), 'scraper/fixtures/sample-karnataka-mandi.json');
      if (fs.existsSync(fixturePath)) {
        const data = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
        rawRows = data.records || [];
        sourceName = `Replay Fixture (${data.source})`;
      } else {
        console.error(`${timestamp()} \x1b[31m[SKIP]\x1b[0m No data sources available. Will retry next interval.`);
        return;
      }
    }
  }

  // 2. Normalize
  const normalized: NormalizedMandiRecord[] = [];
  for (const raw of rawRows) {
    const norm = normalizeRecord(raw);
    if (!norm) continue;
    const marketMatch = targetMarkets.length === 0 || targetMarkets.some(m => norm.marketId.includes(m));
    const commodityMatch = targetCommodities.length === 0 || targetCommodities.some(c => norm.commodityId.includes(c));
    if (marketMatch && commodityMatch) {
      normalized.push(norm);
    }
  }

  // 3. Validate
  let flagged = 0;
  const validated: NormalizedMandiRecord[] = [];
  for (const rec of normalized) {
    const { valid, record, issues } = validateRecord(rec);
    if (valid) {
      if (issues.length > 0) flagged++;
      validated.push(record);
    }
  }

  // 4. Upsert
  const { written, skipped } = await upsertMandiRecords(validated, mode, sourceName, 0);
  const duration = Date.now() - startTime;

  // Summary line
  console.log(
    `${timestamp()} \x1b[1m\x1b[32m[DONE]\x1b[0m run=#${runCount} mode=${mode.toUpperCase()} ` +
    `rows=${rawRows.length} → norm=${normalized.length} → written=${written} skipped=${skipped} ` +
    `(${duration}ms)`
  );

  // Mini price table (top 3)
  const top3 = validated.slice(0, 3);
  if (top3.length > 0) {
    for (const r of top3) {
      console.log(`  ${r.marketName.padEnd(22)} ${r.commodity.padEnd(16)} ₹${r.modalPrice}/qtl`);
    }
  }
}

async function main() {
  const intervalMs = parseInterval(options.interval);
  const intervalLabel = options.interval;

  console.log(`\n\x1b[1m\x1b[36m════════════════════════════════════════════════════\x1b[0m`);
  console.log(`\x1b[1m\x1b[32m  TREE OF LIFE // SCHEDULED MANDI PRICE SCRAPER\x1b[0m`);
  console.log(`\x1b[1m\x1b[36m════════════════════════════════════════════════════\x1b[0m`);
  console.log(`  Interval:    ${intervalLabel} (${intervalMs}ms)`);
  console.log(`  Markets:     ${options.markets}`);
  console.log(`  Commodities: ${options.commodities}`);
  console.log(`  Press Ctrl+C to stop.\n`);

  // Run immediately on start
  await scrapeOnce();

  // Then run on interval
  setInterval(async () => {
    try {
      await scrapeOnce();
    } catch (err: any) {
      console.error(`${timestamp()} \x1b[31m[ERROR]\x1b[0m Scrape failed: ${err.message}. Will retry next interval.`);
    }
  }, intervalMs);
}

main().catch(err => {
  console.error(`\x1b[31m[FATAL]\x1b[0m Scheduled scraper failed to start: ${err.message}`);
  process.exit(1);
});
