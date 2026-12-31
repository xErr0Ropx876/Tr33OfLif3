import { connectMongo, MONGO_COLLECTIONS } from '../../server/src/mongo-client.js';
import { resolveDbConfig, sanitizeForPersistence } from '../../server/src/persistence-utils.js';
import type {
  MandiLatestRecord,
  MandiMetaStatus,
  MandiRunLogEntry,
  NormalizedMandiRecord
} from './types.js';

export async function upsertMarketBatchToMongo(
  groupRecords: NormalizedMandiRecord[],
  latestMap: Record<string, MandiLatestRecord>
): Promise<boolean> {
  const cfg = resolveDbConfig();
  if (!cfg.mongoUri || (cfg.mode !== 'mongo' && cfg.mode !== 'dual')) {
    return false;
  }

  try {
    const db = await connectMongo(cfg.mongoUri, cfg.mongoDbName);
    const marketOpsMap = new Map<string, any>();
    const priceOps: any[] = [];
    const latestOps: any[] = [];

    for (const record of groupRecords) {
      if (!marketOpsMap.has(record.marketId)) {
        marketOpsMap.set(record.marketId, {
          updateOne: {
            filter: { _id: record.marketId },
            update: {
              $set: sanitizeForPersistence({
                marketId: record.marketId,
                marketName: record.marketName,
                district: record.district,
                updatedAt: record.scrapedAt || new Date().toISOString()
              })
            },
            upsert: true
          }
        });
      }

      priceOps.push({
        updateOne: {
          filter: { _id: record.docId },
          update: { $set: sanitizeForPersistence(record) },
          upsert: true
        }
      });

      const latestDocId = `${record.marketId}_${record.commodityId}`;
      const latestRec = latestMap[latestDocId];
      if (latestRec) {
        latestOps.push({
          updateOne: {
            filter: { _id: latestDocId },
            update: { $set: sanitizeForPersistence(latestRec) },
            upsert: true
          }
        });
      }
    }

    const tasks: Promise<any>[] = [];
    if (marketOpsMap.size > 0) {
      tasks.push(db.collection<any>(MONGO_COLLECTIONS.mandiMarkets).bulkWrite(Array.from(marketOpsMap.values())));
    }
    if (priceOps.length > 0) {
      tasks.push(db.collection<any>(MONGO_COLLECTIONS.mandiPrices).bulkWrite(priceOps));
    }
    if (latestOps.length > 0) {
      tasks.push(db.collection<any>(MONGO_COLLECTIONS.mandiLatest).bulkWrite(latestOps));
    }
    await Promise.all(tasks);
    return true;
  } catch (err: any) {
    console.warn(`  [MONGODB] Scraper batch sync deferred: ${err.message}`);
    return false;
  }
}

export async function finalizeMandiMetaToMongo(
  latestMap: Record<string, MandiLatestRecord>,
  statusRecord: MandiMetaStatus,
  logEntry: MandiRunLogEntry
): Promise<void> {
  const cfg = resolveDbConfig();
  if (!cfg.mongoUri || (cfg.mode !== 'mongo' && cfg.mode !== 'dual')) {
    return;
  }

  try {
    const db = await connectMongo(cfg.mongoUri, cfg.mongoDbName);
    const topRateEntries = Object.entries(latestMap).filter(([, rec]) => rec.isTopRate);
    if (topRateEntries.length > 0) {
      const ops = topRateEntries.map(([id, rec]) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { isTopRate: Boolean(rec.isTopRate) } },
          upsert: false
        }
      }));
      await db.collection<any>(MONGO_COLLECTIONS.mandiLatest).bulkWrite(ops);
    }

    await Promise.all([
      db
        .collection<any>(MONGO_COLLECTIONS.mandiMeta)
        .updateOne({ _id: 'status' }, { $set: sanitizeForPersistence(statusRecord) }, { upsert: true }),
      db
        .collection<any>(MONGO_COLLECTIONS.mandiMetaLogs)
        .updateOne({ _id: logEntry.id }, { $set: sanitizeForPersistence(logEntry) }, { upsert: true })
    ]);
  } catch (err: any) {
    console.warn(`  [MONGODB] Scraper meta sync deferred: ${err.message}`);
  }
}
