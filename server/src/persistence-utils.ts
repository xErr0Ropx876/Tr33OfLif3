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

export interface AlertRecord {
  id: string;
  district: string;
  type: string;
  severity: string;
  timeAgoEn?: string;
  timeAgoKn?: string;
  titleEn: string;
  titleKn: string;
  bodyEn: string;
  bodyKn: string;
  audioKannadaUrl?: string | null;
  createdAt: string;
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

export function buildDefaultAlerts(district = 'Haveri'): AlertRecord[] {
  const now = new Date().toISOString();
  const normalizedDistrict = district.trim() || 'Haveri';
  return [
    {
      id: 'alert_weather_1',
      district: normalizedDistrict,
      type: 'weather',
      severity: 'urgent',
      timeAgoEn: '15 mins ago',
      timeAgoKn: '15 ನಿಮಿಷಗಳ ಹಿಂದೆ',
      titleEn: `Heavy Pre-Monsoon Showers Expected in ${normalizedDistrict} (42mm rain)`,
      titleKn: 'ಹಾವೇರಿಯಲ್ಲಿ ಭಾರಿ ಮುಂಗಾರು ಪೂರ್ವ ಮಳೆ ನಿರೀಕ್ಷೆ (42 ಮಿ.ಮೀ ಮಳೆ)',
      bodyEn:
        'IMD radar shows convective cloud bands moving over Haveri and Byadgi. Postpone chemical sprays until tomorrow afternoon to avoid rain wash.',
      bodyKn:
        'ಹಾವೇರಿ ಮತ್ತು ಬ್ಯಾಡಗಿ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಭಾರಿ ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆಯಿದೆ. ಔಷಧ ಸಿಂಪಡಣೆಯನ್ನು ನಾಳೆಗೆ ಮುಂದೂಡಿ.',
      audioKannadaUrl: null,
      createdAt: now
    },
    {
      id: 'alert_pest_1',
      district: normalizedDistrict,
      type: 'pest',
      severity: 'warning',
      timeAgoEn: '3 hours ago',
      timeAgoKn: '3 ಗಂಟೆಗಳ ಹಿಂದೆ',
      titleEn: 'Rice Blast Cluster Reported in Byadgi / Hirekerur Paddy Belt',
      titleKn: 'ಬ್ಯಾಡಗಿ / ಹಿರೇಕೆರೂರು ಭತ್ತದ ಬೆಲ್ಟ್‌ನಲ್ಲಿ ಬೆಂಕಿ ರೋಗದ ಹರಡುವಿಕೆ',
      bodyEn:
        'UAS agronomists report humid microclimates accelerating blast sporulation on susceptible BPT-5204 nursery beds.',
      bodyKn: 'ಬಿಪಿಟಿ-5204 ಸಸಿಮಡಿಗಳಲ್ಲಿ ಬೆಂಕಿ ರೋಗ ಹರಡುವ ಸಾಧ್ಯತೆ ಹೆಚ್ಚಿದೆ. ಬೆಳೆ ಪರೀಕ್ಷಿಸಿ.',
      audioKannadaUrl: null,
      createdAt: now
    }
  ];
}
