import fs from 'fs';
import path from 'path';
import { KarnatakaMarketingBoardAdapter } from './adapters/karnataka-board.js';

async function capture() {
  console.log('Capturing live KSAMB response to /scraper/fixtures/...');
  const adapter = new KarnatakaMarketingBoardAdapter();
  try {
    const rows = await adapter.fetch();
    const payload = {
      capturedAt: new Date().toISOString(),
      source: adapter.name,
      state: 'Karnataka',
      records: rows
    };
    const targetFile = path.resolve(process.cwd(), `scraper/fixtures/capture-${Date.now()}.json`);
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, JSON.stringify(payload, null, 2));
    console.log(`Saved ${rows.length} rows to ${targetFile}`);
  } catch (err: any) {
    console.error(`Capture failed: ${err.message}`);
  }
}

capture();
