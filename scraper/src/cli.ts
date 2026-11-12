#!/usr/bin/env node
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
  .name('tree-of-life-scraper')
  .description('Karnataka APMC Mandi Realtime Scraper & Ingest CLI')
  .option('-m, --markets <list>', 'Comma-separated target market ids', 'haveri,byadgi,ranebennur,davanagere,hubballi')
  .option('-c, --commodities <list>', 'Comma-separated commodity ids', 'paddy,maize,cotton,chilli')
  .option('--drip <interval>', 'Drip write delay between markets (e.g. 2s or 500ms)', '0s')
  .option('--replay <fixturePath>', 'Replay real capture fixture instead of live network')
  .parse(process.argv);

const options = program.opts();

function timestamp(): string {
  const d = new Date();
  return `\x1b[90m[${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}]\x1b[0m`;
}

async function run() {
  const startTime = Date.now();
  console.log(`\n\x1b[1m\x1b[36m============================================================\x1b[0m`);
  console.log(`\x1b[1m\x1b[32m  TREE OF LIFE // KARNATAKA APMC MANDI INGEST PIPELINE\x1b[0m`);
  console.log(`\x1b[1m\x1b[36m============================================================\x1b[0m`);

  const targetMarkets = options.markets.split(',').map((s: string) => s.trim().toLowerCase());
  const targetCommodities = options.commodities.split(',').map((s: string) => s.trim().toLowerCase());

  let dripMs = 0;
  if (options.drip) {
    if (options.drip.endsWith('s')) {
      dripMs = parseFloat(options.drip.replace('s', '')) * 1000;
    } else if (options.drip.endsWith('ms')) {
      dripMs = parseFloat(options.drip.replace('ms', ''));
    }
  }

  let rawRows: RawMandiRow[] = [];
  let sourceName = 'Krishi Marata Vahini (KSAMB)';
  let mode: 'live' | 'replay' = 'live';

  // 1. REPLAY OR LIVE FETCH
  if (options.replay) {
    mode = 'replay';
    const fixturePath = path.resolve(process.cwd(), options.replay);
    console.log(`${timestamp()} \x1b[33mREPLAY MODE:\x1b[0m Loading fixture from ${fixturePath}`);
    if (!fs.existsSync(fixturePath)) {
      console.error(`\x1b[31mError: Fixture file not found: ${fixturePath}\x1b[0m`);
      process.exit(1);
    }
    const data = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    rawRows = data.records || [];
    sourceName = `${data.source || 'Fixture'} (captured ${data.capturedAt || 'recently'})`;
    console.log(`${timestamp()} \x1b[33mREPLAY MODE:\x1b[0m source captured at ${data.capturedAt || 'N/A'}, loaded ${rawRows.length} rows.`);
  } else {
    // Attempt Primary Adapter
    const fetchStart = Date.now();
    try {
      console.log(`${timestamp()} \x1b[34m[FETCH]\x1b[0m Connecting to primary source: \x1b[1m${sourceName}\x1b[0m...`);
      const primary = new KarnatakaMarketingBoardAdapter();
      rawRows = await primary.fetch();
      console.log(`${timestamp()} \x1b[32m[FETCH OK]\x1b[0m Received ${rawRows.length} raw records from KSAMB (${Date.now() - fetchStart}ms).`);
    } catch (primaryErr: any) {
      console.warn(`${timestamp()} \x1b[33m[WARN]\x1b[0m Primary adapter failed: ${primaryErr.message}. Trying Agmarknet fallback...`);
      try {
        const fallback = new AgmarknetAdapter();
        sourceName = 'Agmarknet (data.gov.in)';
        rawRows = await fallback.fetch();
        console.log(`${timestamp()} \x1b[32m[FETCH OK]\x1b[0m Received ${rawRows.length} records from Agmarknet.`);
      } catch (fallbackErr: any) {
        console.warn(`${timestamp()} \x1b[33m[FALLBACK]\x1b[0m Live sources unavailable. Auto-engaging REPLAY fixture fallback.`);
        mode = 'replay';
        const defaultFixture = path.resolve(process.cwd(), 'scraper/fixtures/sample-karnataka-mandi.json');
        if (fs.existsSync(defaultFixture)) {
          const data = JSON.parse(fs.readFileSync(defaultFixture, 'utf8'));
          rawRows = data.records || [];
          sourceName = `Replay Fixture (${data.source})`;
          console.log(`${timestamp()} \x1b[33mREPLAY MODE:\x1b[0m Loaded ${rawRows.length} rows from ${defaultFixture}`);
        } else {
          console.error(`\x1b[31m[CRITICAL]\x1b[0m No live sources and fixture not found.`);
          process.exit(1);
        }
      }
    }
  }

  // 2. PARSE & NORMALIZE STAGE
  const normStart = Date.now();
  const normalized: NormalizedMandiRecord[] = [];
  for (const raw of rawRows) {
    const norm = normalizeRecord(raw);
    if (!norm) continue;

    // Filter by target markets and commodities if specified
    const marketMatches = targetMarkets.length === 0 || targetMarkets.some((m: string) => norm.marketId.includes(m));
    const commodityMatches = targetCommodities.length === 0 || targetCommodities.some((c: string) => norm.commodityId.includes(c));

    if (marketMatches && commodityMatches) {
      normalized.push(norm);
    }
  }
  const normDuration = Date.now() - normStart;

  // 3. VALIDATE STAGE
  const valStart = Date.now();
  let flaggedCount = 0;
  const validated: NormalizedMandiRecord[] = [];
  for (const rec of normalized) {
    const { valid, record, issues } = validateRecord(rec);
    if (valid) {
      if (issues.length > 0) flaggedCount++;
      validated.push(record);
    }
  }
  const valDuration = Date.now() - valStart;

  // 4. UPSERT STAGE (with optional drip)
  const upsertStart = Date.now();
  const { written, skipped } = await upsertMandiRecords(validated, mode, sourceName, dripMs);
  const upsertDuration = Date.now() - upsertStart;

  const totalDuration = Date.now() - startTime;

  // Single-line execution summary requested
  console.log(
    `\n${timestamp()} \x1b[1m\x1b[32m[PIPELINE COMPLETE]\x1b[0m source="${sourceName}" mode=\x1b[1m${mode.toUpperCase()}\x1b[0m -> ` +
    `PARSE ${rawRows.length} rows (${normDuration}ms) -> ` +
    `NORMALIZE ${normalized.length} rows -> ` +
    `VALIDATE (${flaggedCount} flagged, ${valDuration}ms) -> ` +
    `UPSERT written ${written} / skipped ${skipped} (${upsertDuration}ms) -> ` +
    `UPDATE mandi_latest -> \x1b[1m\x1b[32mSTATUS ok\x1b[0m (total: ${totalDuration}ms)`
  );

  // 5. OUTPUT 5-ROW ASCII TABLE OF NEWEST PRICES
  console.log(`\n\x1b[1m--- LATEST MANDI SPOT RATES SUMMARY ---\x1b[0m`);
  console.log(`+----------------------+--------------------+--------+--------+--------+------------------+`);
  console.log(`| Market               | Commodity          | Min    | Modal  | Max    | Arrivals         |`);
  console.log(`+----------------------+--------------------+--------+--------+--------+------------------+`);

  const preview = validated.slice(0, 5);
  for (const r of preview) {
    const m = r.marketName.padEnd(20).slice(0, 20);
    const c = r.commodity.padEnd(18).slice(0, 18);
    const min = `₹${r.minPrice}`.padStart(6);
    const mod = `₹${r.modalPrice}`.padStart(6);
    const max = `₹${r.maxPrice}`.padStart(6);
    const arr = `${r.arrivals} ${r.arrivalsUnit}`.padEnd(16).slice(0, 16);
    console.log(`| ${m} | ${c} | ${min} | ${mod} | ${max} | ${arr} |`);
  }
  console.log(`+----------------------+--------------------+--------+--------+--------+------------------+\n`);
}

run().catch(err => {
  console.error(`\x1b[31m[FATAL] Scraper run failed: ${err.message}\x1b[0m`);
  process.exit(1);
});
