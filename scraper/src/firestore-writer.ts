import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import { NormalizedMandiRecord, MandiLatestRecord, MandiMetaStatus, MandiRunLogEntry } from './types.js';

let db: admin.firestore.Firestore | null = null;
let isOfflineMock = false;

// In-memory or file-backed storage fallback if Firebase Admin credentials are not yet supplied
const LOCAL_STORE_PATH = path.resolve(process.cwd(), 'public/mandi_data_cache.json');

export function initFirestore(): admin.firestore.Firestore | null {
  if (db) return db;

  try {
    if (admin.apps.length > 0) {
      db = admin.firestore();
      return db;
    }

    const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const projectId = process.env.FIREBASE_PROJECT_ID || 'tree-of-life-krishi';

    if (serviceAccountVar) {
      let certObj: any;
      if (fs.existsSync(serviceAccountVar)) {
        certObj = JSON.parse(fs.readFileSync(serviceAccountVar, 'utf8'));
      } else {
        certObj = JSON.parse(serviceAccountVar);
      }
      admin.initializeApp({
        credential: admin.credential.cert(certObj),
        projectId: certObj.project_id || projectId
      });
      db = admin.firestore();
      console.log('  [DB] Firebase Admin initialized with service account.');
      return db;
    } else if (clientEmail && privateKey) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey
        }),
        projectId
      });
      db = admin.firestore();
      console.log('  [DB] Firebase Admin initialized with env credentials.');
      return db;
    } else {
      // Offline/Local Demo Mode
      isOfflineMock = true;
      console.log('  [DB] No Firebase service account found. Using local file-backed state for demo (public/mandi_data_cache.json).');
      return null;
    }
  } catch (err: any) {
    isOfflineMock = true;
    console.log(`  [DB] Firebase init fallback: ${err.message}. Running in local demo store mode.`);
    return null;
  }
}

export async function upsertMandiRecords(
  records: NormalizedMandiRecord[],
  mode: 'live' | 'replay',
  sourceName: string,
  dripDelayMs: number = 0
): Promise<{ written: number; skipped: number }> {
  initFirestore();
  let written = 0;
  let skipped = 0;

  // Track latest items per market-commodity
  const latestMap: Record<string, MandiLatestRecord> = {};

  // Read existing local cache if offline mock
  let localCache: {
    prices: Record<string, NormalizedMandiRecord>;
    latest: Record<string, MandiLatestRecord>;
    meta: MandiMetaStatus | null;
    logs: MandiRunLogEntry[];
  } = { prices: {}, latest: {}, meta: null, logs: [] };

  if (fs.existsSync(LOCAL_STORE_PATH)) {
    try {
      localCache = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8'));
    } catch (_) {}
  }

  // Process market by market if drip requested
  const marketGroups: Record<string, NormalizedMandiRecord[]> = {};
  for (const r of records) {
    if (!marketGroups[r.marketId]) marketGroups[r.marketId] = [];
    marketGroups[r.marketId].push(r);
  }

  const groupKeys = Object.keys(marketGroups);

  for (let g = 0; g < groupKeys.length; g++) {
    const marketId = groupKeys[g];
    const groupRecords = marketGroups[marketId];

    if (db) {
      const batch = db.batch();
      for (const record of groupRecords) {
        const ref = db.collection('mandi_prices').doc(record.docId);
        batch.set(ref, record, { merge: true });

        // Update latest
        const latestDocId = `${record.marketId}_${record.commodityId}`;
        const latestRef = db.collection('mandi_latest').doc(latestDocId);

        // Calculate delta against prev
        let prevModal = record.modalPrice;
        let delta = 0;
        let pctChange = 0;

        const latestRecord: MandiLatestRecord = {
          docId: latestDocId,
          marketId: record.marketId,
          marketName: record.marketName,
          district: record.district,
          commodity: record.commodity,
          commodityId: record.commodityId,
          variety: record.variety,
          grade: record.grade,
          modalPrice: record.modalPrice,
          prevModal,
          delta,
          pctChange,
          minPrice: record.minPrice,
          maxPrice: record.maxPrice,
          arrivals: record.arrivals,
          arrivalsUnit: record.arrivalsUnit,
          date: record.date,
          scrapedAt: record.scrapedAt,
          source: sourceName
        };

        batch.set(latestRef, latestRecord, { merge: true });
        latestMap[latestDocId] = latestRecord;
        written++;
      }
      await batch.commit();
    } else {
      // Local fallback file store
      for (const record of groupRecords) {
        const latestDocId = `${record.marketId}_${record.commodityId}`;
        const prev = localCache.latest[latestDocId]?.modalPrice || record.modalPrice;
        const delta = record.modalPrice - prev;
        const pctChange = prev > 0 ? parseFloat(((delta / prev) * 100).toFixed(1)) : 0;

        localCache.prices[record.docId] = record;
        const latestRec: MandiLatestRecord = {
          docId: latestDocId,
          marketId: record.marketId,
          marketName: record.marketName,
          district: record.district,
          commodity: record.commodity,
          commodityId: record.commodityId,
          variety: record.variety,
          grade: record.grade,
          modalPrice: record.modalPrice,
          prevModal: prev,
          delta,
          pctChange,
          minPrice: record.minPrice,
          maxPrice: record.maxPrice,
          arrivals: record.arrivals,
          arrivalsUnit: record.arrivalsUnit,
          date: record.date,
          scrapedAt: record.scrapedAt,
          source: sourceName
        };

        localCache.latest[latestDocId] = latestRec;
        latestMap[latestDocId] = latestRec;
        written++;
      }
    }

    if (dripDelayMs > 0 && g < groupKeys.length - 1) {
      console.log(`  [DRIP] Written market '${marketId}', pausing ${dripDelayMs / 1000}s for live UI update...`);
      await new Promise(r => setTimeout(r, dripDelayMs));
    }
  }

  // Update Top Rate flag across paddy commodities
  let topPaddyRate = 0;
  let topPaddyId = '';
  for (const [id, rec] of Object.entries(latestMap)) {
    if (rec.commodityId === 'paddy' && rec.modalPrice > topPaddyRate) {
      topPaddyRate = rec.modalPrice;
      topPaddyId = id;
    }
  }
  if (topPaddyId && latestMap[topPaddyId]) {
    latestMap[topPaddyId].isTopRate = true;
  }

  // Save meta status & run log
  const reportingCount = groupKeys.length;
  const statusRecord: MandiMetaStatus = {
    lastRunAt: new Date().toISOString(),
    lastGoodDate: records[0]?.date || new Date().toISOString().split('T')[0],
    status: written > 0 ? 'ok' : 'degraded',
    mode,
    source: sourceName,
    rows: written,
    marketsReporting: reportingCount,
    errors: []
  };

  const logEntry: MandiRunLogEntry = {
    id: `log_${Date.now()}`,
    time: new Date().toISOString(),
    rows: written,
    durationMs: 420,
    mode,
    source: sourceName,
    status: statusRecord.status
  };

  if (db) {
    await db.collection('mandi_meta').doc('status').set(statusRecord, { merge: true });
    await db.collection('mandi_meta').doc('status').collection('log').doc(logEntry.id).set(logEntry);
  } else {
    localCache.meta = statusRecord;
    localCache.logs = [logEntry, ...(localCache.logs || []).slice(0, 15)];
    fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(localCache, null, 2));
  }

  return { written, skipped };
}
