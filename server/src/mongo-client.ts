import { MongoClient, type Db, type ClientSession } from 'mongodb';
import { redactMongoUri, resolveDbConfig } from './persistence-utils.js';

export const MONGO_COLLECTIONS = {
  users: 'users',
  userActivities: 'user_activities',
  userPlans: 'user_plans',
  userAlertStates: 'user_alert_states',
  diagnoses: 'diagnoses',
  diagnosisFollowUps: 'diagnosis_followups',
  planMeta: 'plan_meta',
  planVersions: 'plan_versions',
  planActuals: 'plan_actuals',
  cropCycles: 'crop_cycles',
  inputBatches: 'input_batches',
  harvestedLots: 'harvested_lots',
  planIdempotencyRecords: 'plan_idempotency_records',
  treatmentRegistry: 'treatment_registry',
  referenceMetadata: 'reference_metadata',
  expertCases: 'expert_cases',
  auditLogs: 'audit_logs',
  idempotencyKeys: 'idempotency_keys',
  mandiMarkets: 'mandi_markets',
  mandiPrices: 'mandi_prices',
  mandiLatest: 'mandi_latest',
  mandiMeta: 'mandi_meta',
  mandiMetaLogs: 'mandi_meta_logs',
  alerts: 'alerts',
  apiStats: 'api_stats'
} as const;

let singletonClient: MongoClient | null = null;
let singletonDb: Db | null = null;
let singletonUri = '';
let singletonDbName = '';
let connectPromise: Promise<Db> | null = null;
let indexesEnsured = false;
let transactionsSupported = false;
let shutdownHooksRegistered = false;
let connectedFlag = false;

function detectTransactionsSupport(helloRes: Record<string, any> | null | undefined): boolean {
  if (!helloRes) return false;
  if (typeof helloRes.setName === 'string' && helloRes.setName.length > 0) return true;
  if (helloRes.msg === 'isdbgrid') return true; // mongos router
  if (helloRes.logicalSessionTimeoutMinutes && (helloRes.hosts || helloRes.replicaSet)) return true;
  return false;
}

/**
 * Ensures all MongoDB indexes matching firestore.indexes.json plus unique idempotency & compound query indexes.
 */
export async function ensureMongoIndexes(db: Db): Promise<void> {
  await Promise.all([
    // Users & personal farm data
    db.collection(MONGO_COLLECTIONS.users).createIndex({ email: 1 }, { sparse: true }),
    db.collection(MONGO_COLLECTIONS.userActivities).createIndex({ uid: 1, createdAt: -1 }),
    db.collection(MONGO_COLLECTIONS.userPlans).createIndex({ uid: 1, updatedAt: -1 }),
    db.collection(MONGO_COLLECTIONS.userAlertStates).createIndex({ uid: 1, stateId: 1 }, { unique: true }),
    db.collection(MONGO_COLLECTIONS.diagnoses).createIndex({ farmerUid: 1, createdAt: -1 }),
    db
      .collection(MONGO_COLLECTIONS.diagnosisFollowUps)
      .createIndex({ farmerUid: 1, priorDiagnosisId: 1, createdAt: -1 }),
    db.collection(MONGO_COLLECTIONS.planVersions).createIndex({ uid: 1, planVersion: 1 }, { unique: true }),
    db.collection(MONGO_COLLECTIONS.planVersions).createIndex({ uid: 1, planId: 1 }),
    db.collection(MONGO_COLLECTIONS.planActuals).createIndex({ uid: 1, createdAt: -1 }),
    db.collection(MONGO_COLLECTIONS.cropCycles).createIndex({ uid: 1, cropCycleId: 1 }, { unique: true }),
    db.collection(MONGO_COLLECTIONS.inputBatches).createIndex({ uid: 1, batchLotId: 1 }, { unique: true }),
    db.collection(MONGO_COLLECTIONS.harvestedLots).createIndex({ uid: 1, batchId: 1 }, { unique: true }),
    db
      .collection(MONGO_COLLECTIONS.planIdempotencyRecords)
      .createIndex({ uid: 1, scopedId: 1 }, { unique: true }),

    // Governance, registry & expert portal
    db.collection(MONGO_COLLECTIONS.expertCases).createIndex({ status: 1, submittedAt: -1 }),
    db.collection(MONGO_COLLECTIONS.expertCases).createIndex({ farmerUid: 1, submittedAt: -1 }),
    db.collection(MONGO_COLLECTIONS.auditLogs).createIndex({ timestamp: -1 }),
    db.collection(MONGO_COLLECTIONS.auditLogs).createIndex({ targetCollection: 1, targetId: 1 }),
    db.collection(MONGO_COLLECTIONS.idempotencyKeys).createIndex({ uid: 1, createdAt: -1 }),

    // Scraper & mandi market data (mirrors firestore.indexes.json commodity/date + compound market queries)
    db.collection(MONGO_COLLECTIONS.mandiPrices).createIndex({ commodityId: 1, date: -1 }),
    db.collection(MONGO_COLLECTIONS.mandiPrices).createIndex({ commodity: 1, date: -1 }),
    db.collection(MONGO_COLLECTIONS.mandiPrices).createIndex({ marketId: 1, date: -1 }),
    db.collection(MONGO_COLLECTIONS.mandiLatest).createIndex({ commodityId: 1, marketId: 1 }),
    db.collection(MONGO_COLLECTIONS.mandiMetaLogs).createIndex({ time: -1 }),

    // Alerts & telemetry (mirrors firestore.indexes.json type/createdAt + district filter)
    db.collection(MONGO_COLLECTIONS.alerts).createIndex({ district: 1, type: 1, createdAt: -1 }),
    db.collection(MONGO_COLLECTIONS.alerts).createIndex({ type: 1, createdAt: -1 }),
    db.collection(MONGO_COLLECTIONS.apiStats).createIndex({ timestamp: -1 })
  ]);
  indexesEnsured = true;
}

/**
 * Connects (or returns cached pooled connection) to MongoDB and ensures indexes on initial connect.
 */
export async function connectMongo(uriOverride?: string, dbNameOverride?: string): Promise<Db> {
  const cfg = resolveDbConfig();
  const uri = (uriOverride ?? cfg.mongoUri).trim();
  const dbName = (dbNameOverride ?? cfg.mongoDbName).trim() || 'tree_of_life_krishi';

  if (!uri) {
    throw new Error('MONGODB_URI_NOT_CONFIGURED');
  }

  if (singletonDb && singletonClient && singletonUri === uri && singletonDbName === dbName && connectedFlag) {
    return singletonDb;
  }

  if (connectPromise && singletonUri === uri && singletonDbName === dbName) {
    return connectPromise;
  }

  singletonUri = uri;
  singletonDbName = dbName;

  connectPromise = (async () => {
    try {
      const client = new MongoClient(uri, {
        maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE || 20),
        minPoolSize: 0,
        serverSelectionTimeoutMS: Number(process.env.MONGODB_TIMEOUT_MS || 5000),
        connectTimeoutMS: Number(process.env.MONGODB_TIMEOUT_MS || 5000)
      });

      await client.connect();
      const db = client.db(dbName);
      const pingRes = await db.admin().command({ ping: 1 });
      let helloRes: Record<string, any> | null = null;
      try {
        helloRes = await db.admin().command({ hello: 1 });
      } catch {
        try {
          helloRes = await db.admin().command({ isMaster: 1 });
        } catch {
          helloRes = pingRes;
        }
      }

      singletonClient = client;
      singletonDb = db;
      connectedFlag = true;
      transactionsSupported = detectTransactionsSupport(helloRes);

      client.on('close', () => {
        connectedFlag = false;
      });

      if (!indexesEnsured) {
        await ensureMongoIndexes(db);
      }

      console.log(
        `[MONGODB] Connected to ${redactMongoUri(uri)} (db=${dbName}, transactions=${transactionsSupported ? 'enabled' : 'standalone-fallback'})`
      );
      registerMongoShutdownHooks();
      return db;
    } catch (err: any) {
      connectedFlag = false;
      connectPromise = null;
      const safeErr = String(err?.message || err).replace(/(mongodb(?:\+srv)?:\/\/)([^@/]+)@/gi, '$1***@');
      console.warn(`[MONGODB] Connection unavailable (${redactMongoUri(uri)}): ${safeErr}`);
      throw new Error(safeErr);
    }
  })();

  return connectPromise;
}

export function getMongoClient(): MongoClient | null {
  return singletonClient;
}

export function getMongoDb(): Db | null {
  return connectedFlag ? singletonDb : null;
}

export function isMongoConnected(): boolean {
  return connectedFlag && singletonDb !== null;
}

export function isMongoTransactionSupported(): boolean {
  return transactionsSupported;
}

export async function pingMongo(): Promise<{ connected: boolean; latencyMs?: number; error?: string }> {
  const start = Date.now();
  try {
    const db = getMongoDb();
    if (!db) {
      const cfg = resolveDbConfig();
      if (!cfg.mongoUri) return { connected: false, error: 'MONGODB_URI not configured' };
      return { connected: false, error: 'Not connected' };
    }
    await db.admin().command({ ping: 1 });
    return { connected: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    connectedFlag = false;
    return {
      connected: false,
      error: String(err?.message || err).replace(/(mongodb(?:\+srv)?:\/\/)([^@/]+)@/gi, '$1***@')
    };
  }
}

export async function startMongoSession(): Promise<ClientSession | null> {
  if (!singletonClient || !transactionsSupported) return null;
  return singletonClient.startSession();
}

export async function closeMongo(): Promise<void> {
  const client = singletonClient;
  singletonClient = null;
  singletonDb = null;
  connectPromise = null;
  indexesEnsured = false;
  connectedFlag = false;
  transactionsSupported = false;
  if (client) {
    try {
      await client.close();
      console.log('[MONGODB] Connection pool closed gracefully.');
    } catch {
      // Ignore close errors during process shutdown
    }
  }
}

export function registerMongoShutdownHooks(): void {
  if (shutdownHooksRegistered) return;
  shutdownHooksRegistered = true;

  const handleShutdown = async (signal: string) => {
    if (singletonClient) {
      console.log(`[MONGODB] Received ${signal}; closing connection...`);
      await closeMongo();
    }
  };

  process.once('SIGINT', () => {
    void handleShutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void handleShutdown('SIGTERM');
  });
}
