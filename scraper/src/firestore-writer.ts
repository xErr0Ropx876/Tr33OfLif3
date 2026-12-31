import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { NormalizedMandiRecord, MandiLatestRecord, MandiMetaStatus, MandiRunLogEntry } from './types.js';
import { upsertMarketBatchToMongo, finalizeMandiMetaToMongo } from './mongo-writer.js';
import { resolveDbConfig } from '../../server/src/persistence-utils.js';

let db: any = null;
let isOfflineMock = false;

// In-memory or file-backed storage fallback if Firebase Admin credentials are not yet supplied
const LOCAL_STORE_PATH = path.resolve(process.cwd(), 'public/mandi_data_cache.json');
const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';

function getDbInstance(app: admin.app.App) {
  return FIRESTORE_DATABASE_ID ? getFirestore(app, FIRESTORE_DATABASE_ID) : getFirestore(app);
}

export function initFirestore(): any {
  const cfg = resolveDbConfig();
  if (cfg.mode === 'mongo') {
    return null;
  }
  if (db) return db;

  try {
    if (admin.apps.length > 0) {
      db = getDbInstance(admin.apps[0]!);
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
      const app = admin.initializeApp({
        credential: admin.credential.cert(certObj),
        projectId: certObj.project_id || projectId
      });
      db = getDbInstance(app);
      console.log(
        `  [DB] Firebase Admin initialized with service account (database: ${FIRESTORE_DATABASE_ID || '(default)'}).`
      );
      return db;
    } else if (clientEmail && privateKey) {
      const app = admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey
        }),
        projectId
      });
      db = getDbInstance(app);
      console.log(
        `  [DB] Firebase Admin initialized with env credentials (database: ${FIRESTORE_DATABASE_ID || '(default)'}).`
      );
      return db;
    } else {
      isOfflineMock = true;
      console.log(
        '  [DB] No Firebase service account found. Using local file-backed state for demo (public/mandi_data_cache.json).'
      );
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
  const cfg = resolveDbConfig();
  const useFirestore = cfg.mode === 'firebase' || cfg.mode === 'dual';
  const useMongo = (cfg.mode === 'mongo' || cfg.mode === 'dual') && Boolean(cfg.mongoUri);

  if (useFirestore) {
    initFirestore();
  }

  let written = 0;
  let skipped = 0;
  const startTime = Date.now();

  // Track latest items per market-commodity
  const latestMap: Record<string, MandiLatestRecord> = {};

  // Read existing local cache for prevModal deltas and fallback resilience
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

  // Group market by market to preserve drip-delay UI updates
  const marketGroups: Record<string, NormalizedMandiRecord[]> = {};
  for (const r of records) {
    if (!marketGroups[r.marketId]) marketGroups[r.marketId] = [];
    marketGroups[r.marketId].push(r);
  }

  const groupKeys = Object.keys(marketGroups);

  for (let g = 0; g < groupKeys.length; g++) {
    const marketId = groupKeys[g];
    const groupRecords = marketGroups[marketId];

    // Always update local cache for Express server fallback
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
        unit: record.unit || '₹/quintal',
        modalPrice: record.modalPrice,
        prevModal: prev,
        delta,
        pctChange,
        minPrice: record.minPrice,
        maxPrice: record.maxPrice,
        arrivals: record.arrivalsAvailable ? record.arrivals : null,
        arrivalsUnit: record.arrivalsAvailable ? record.arrivalsUnit : null,
        arrivalsAvailable: record.arrivalsAvailable,
        date: record.date,
        scrapedAt: record.scrapedAt,
        source: sourceName
      };

      localCache.latest[latestDocId] = latestRec;
      latestMap[latestDocId] = latestRec;
      written++;
    }

    // Sync to Cloud Firestore if enabled & available
    if (useFirestore && db) {
      try {
        const batch = db.batch();
        const first = groupRecords[0];
        if (first) {
          batch.set(
            db.collection('mandi_markets').doc(first.marketId),
            {
              marketId: first.marketId,
              marketName: first.marketName,
              district: first.district,
              updatedAt: first.scrapedAt || new Date().toISOString()
            },
            { merge: true }
          );
        }
        for (const record of groupRecords) {
          batch.set(db.collection('mandi_prices').doc(record.docId), record, { merge: true });

          const latestDocId = `${record.marketId}_${record.commodityId}`;
          const latestRec = latestMap[latestDocId];
          if (latestRec) {
            batch.set(db.collection('mandi_latest').doc(latestDocId), latestRec, { merge: true });
          }
        }
        await batch.commit();
      } catch (err: any) {
        console.warn(`  [DB] Firestore sync deferred: ${err.message}`);
      }
    }

    // Sync to MongoDB if enabled & configured
    if (useMongo) {
      await upsertMarketBatchToMongo(groupRecords, latestMap);
    }

    if (dripDelayMs > 0 && g < groupKeys.length - 1) {
      console.log(`  [DRIP] Written market '${marketId}', pausing ${dripDelayMs / 1000}s for live UI update...`);
      await new Promise(r => setTimeout(r, dripDelayMs));
    }
  }

  // Flag highest Paddy rate across synced markets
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
    localCache.latest[topPaddyId].isTopRate = true;
  }

  // Save meta status & run log
  const statusRecord: MandiMetaStatus = {
    lastRunAt: new Date().toISOString(),
    lastGoodDate: records[0]?.date || new Date().toISOString().split('T')[0],
    status: written > 0 ? 'ok' : 'degraded',
    mode,
    source: sourceName,
    rows: written,
    marketsReporting: groupKeys.length,
    errors: []
  };

  const logEntry: MandiRunLogEntry = {
    id: `log_${Date.now()}`,
    time: new Date().toISOString(),
    rows: written,
    durationMs: Date.now() - startTime,
    mode,
    source: sourceName,
    status: statusRecord.status
  };

  localCache.meta = statusRecord;
  localCache.logs = [logEntry, ...(localCache.logs || []).slice(0, 15)];
  fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(localCache, null, 2));

  if (useFirestore && db) {
    try {
      if (topPaddyId) {
        await db.collection('mandi_latest').doc(topPaddyId).set({ isTopRate: true }, { merge: true });
      }
      await db.collection('mandi_meta').doc('status').set(statusRecord, { merge: true });
      await db.collection('mandi_meta').doc('status').collection('log').doc(logEntry.id).set(logEntry);
    } catch (_: any) {}
  }

  if (useMongo) {
    await finalizeMandiMetaToMongo(latestMap, statusRecord, logEntry);
  }

  return { written, skipped };
}
