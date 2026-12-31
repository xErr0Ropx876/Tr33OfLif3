export type DbMode = 'firebase' | 'mongo' | 'dual';
export type DbPrimaryRead = 'firebase' | 'mongo';

export interface DbConfig {
  mode: DbMode;
  primaryRead: DbPrimaryRead;
  dualWriteStrict: boolean;
  mongoUri: string;
  mongoDbName: string;
}

export function resolveDbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  const rawMode = String(env.DB_MODE || 'dual').trim().toLowerCase();
  const mode: DbMode =
    rawMode === 'firebase' || rawMode === 'mongo' || rawMode === 'dual' ? rawMode : 'dual';

  const rawPrimary = String(env.DB_PRIMARY_READ || 'firebase').trim().toLowerCase();
  const primaryRead: DbPrimaryRead = rawPrimary === 'mongo' ? 'mongo' : 'firebase';

  const dualWriteStrict = String(env.DB_DUAL_WRITE_STRICT || 'false').trim().toLowerCase() === 'true';
  const mongoUri = String(env.MONGODB_URI || '').trim();
  const mongoDbName = String(env.MONGODB_DB_NAME || 'tree_of_life_krishi').trim() || 'tree_of_life_krishi';

  return { mode, primaryRead, dualWriteStrict, mongoUri, mongoDbName };
}

/**
 * Redacts credentials inside MongoDB connection strings before logging or exposing errors.
 */
export function redactMongoUri(uri: string): string {
  if (!uri) return '';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^@/]+)@/i, '$1***@');
}

/**
 * Strips raw base64 image blobs and forbids raw BigInt values before JSON / Firestore / MongoDB persistence.
 */
export function sanitizeForPersistence(obj: any): any {
  if (typeof obj === 'bigint') {
    throw new Error('RAW_BIGINT_FORBIDDEN_IN_SERIALIZATION: convert to decimal string before persistence');
  }
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeForPersistence);
  if (obj instanceof Date) return obj.toISOString();
  if (typeof obj !== 'object') return obj;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'dataBase64' || k === 'rawImageBase64' || k === 'buffer') continue;
    if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 512) continue;
    if (v !== undefined) {
      out[k] = sanitizeForPersistence(v);
    }
  }
  return out;
}

export interface UserProfileRecord {
  uid: string;
  email?: string;
  role: string;
  permissions: string[];
  name?: string;
  village?: string;
  taluk?: string;
  district?: string;
  acres?: number;
  crops?: string[];
  authSource?: string;
  createdAt?: string;
  updatedAt?: string;
  lastSeenAt?: string;
}

export type AlertType = 'weather' | 'price' | 'disease' | 'cash' | 'insurance' | 'follow_up';
export type AlertSeverity = 'info' | 'warning' | 'urgent' | 'critical';
export type AlertFreshness = 'live' | 'cached' | 'stale' | 'unavailable';
export type AlertSourceType = 'weather_api' | 'apmc_mandi' | 'user_record' | 'unavailable';

export interface AlertRecord {
  id: string;
  district: string;
  type: AlertType | string;
  severity: AlertSeverity | string;
  timeAgoEn?: string;
  timeAgoKn?: string;
  titleEn: string;
  titleKn: string;
  bodyEn: string;
  bodyKn: string;
  audioKannadaUrl?: string | null;
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string | null;
  source?: string;
  sourceType?: AlertSourceType;
  sourceRecordRefs?: string[];
  affectedArea?: string;
  timeWindowStart?: string | null;
  timeWindowEnd?: string | null;
  freshness?: AlertFreshness;
  marketId?: string | null;
  marketName?: string | null;
  commodityId?: string | null;
  commodity?: string | null;
  eventKey?: string;
  resetCondition?: string | null;
  actionType?: 'weather' | 'market' | 'scan' | 'plan' | 'alerts' | 'none';
  actionTarget?: string | null;
  metrics?: Record<string, any> | null;
  scope?: 'regional' | 'user';
  ownerUid?: string | null;
  isRead?: boolean;
}

export interface MandiSnapshotPayload {
  prices?: Record<string, any>;
  latest: Record<string, any>;
  meta: any;
  logs: any[];
  markets?: Record<string, any>;
}

export interface MandiPriceQueryFilter {
  marketId?: string;
  commodityId?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export interface ApiStatsSnapshot {
  id?: string;
  timestamp: string;
  geminiCallsToday: number;
  cacheHitRatePct: number;
  averageLatencyMs: number;
  liveModel: string;
  planningModel: string;
  visionModel: string;
  fallbackModel: string;
  lastErrors: Array<{ time: string; endpoint: string; message: string }>;
  dbHealth?: DbHealthReport;
}

export interface StoreSyncMetrics {
  lastWriteSuccessAt: string | null;
  lastWriteFailureAt: string | null;
  lastError: string | null;
  writeSuccessCount: number;
  writeFailureCount: number;
  readFallbackCount: number;
}

export interface DbHealthReport {
  mode: DbMode;
  primaryRead: DbPrimaryRead;
  dualWriteStrict: boolean;
  firebase: {
    configured: boolean;
    connected: boolean;
    metrics?: StoreSyncMetrics;
  };
  mongo: {
    configured: boolean;
    connected: boolean;
    dbName: string;
    transactionsSupported?: boolean;
    metrics?: StoreSyncMetrics;
  };
}

export function createEmptySyncMetrics(): StoreSyncMetrics {
  return {
    lastWriteSuccessAt: null,
    lastWriteFailureAt: null,
    lastError: null,
    writeSuccessCount: 0,
    writeFailureCount: 0,
    readFallbackCount: 0
  };
}
