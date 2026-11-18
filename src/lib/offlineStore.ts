export type SyncStatus = 'PENDING_SYNC' | 'SYNCED' | 'SYNC_FAILED';

export interface StoredDiagnosisRecord {
  diagnosisId: string;
  farmerUid: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  idempotencyKey: string;
  isFollowUp?: boolean;
  priorDiagnosisId?: string | null;
  crop: string;
  variety: string;
  payload: any;
}

export interface QueuedImageBlob {
  angle: 'upper' | 'canopy' | 'underside';
  mimeType: string;
  dataBase64: string;
  byteSize: number;
}

export interface PendingScanItem {
  queueId: string;
  idempotencyKey: string;
  queuedAt: string;
  expiresAt: string;
  consentGiven: boolean;
  consentTimestamp: string;
  syncStatus: SyncStatus;
  lastError?: string | null;
  crop: string;
  variety: string;
  varietySource: string;
  district: string;
  acres: number;
  farmerReportedSymptoms?: string;
  priorDiagnosisId?: string | null;
  images: QueuedImageBlob[];
  totalBytes: number;
}

export const OFFLINE_QUEUE_LIMITS = {
  maxItems: 10,
  maxAggregateBytes: 25 * 1024 * 1024, // 25 MB aggregate cap
  retentionMs: 7 * 24 * 60 * 60 * 1000, // 7 days auto-expiry
  staleThresholdMs: 24 * 60 * 60 * 1000 // > 24h requires explicit farmer confirmation before sync
};

export type PlanSyncState =
  | 'LOCAL_DRAFT'
  | 'PENDING_CALCULATION'
  | 'CACHED_FORECAST'
  | 'AUTHORITATIVE_SYNCED'
  | 'SYNC_FAILED';

export interface StoredPlanDraftRecord {
  draftKey: string; // e.g. "active_plan_draft" or uid
  ownerUid: string | null;
  syncState: PlanSyncState;
  planVersion: number | null;
  updatedAt: string;
  requestPayload: any;
  cachedResponse: any | null;
}

export interface PendingPlanOperation {
  clientOperationId: string;
  endpoint: string;
  method: 'POST';
  payload: any;
  createdAt: string;
  syncStatus: SyncStatus;
  lastError?: string | null;
}

export interface OfflineStorageAdapter {
  getAllHistory(): Promise<StoredDiagnosisRecord[]>;
  putHistory(record: StoredDiagnosisRecord): Promise<void>;
  deleteHistory(diagnosisId: string): Promise<void>;
  getAllPending(): Promise<PendingScanItem[]>;
  putPending(item: PendingScanItem): Promise<void>;
  deletePending(queueId: string): Promise<void>;
  getPlanDraft(draftKey: string): Promise<StoredPlanDraftRecord | null>;
  putPlanDraft(draft: StoredPlanDraftRecord): Promise<void>;
  deletePlanDraft(draftKey: string): Promise<void>;
  getAllPendingPlanOps(): Promise<PendingPlanOperation[]>;
  putPendingPlanOp(op: PendingPlanOperation): Promise<void>;
  deletePendingPlanOp(clientOperationId: string): Promise<void>;
}

const DB_NAME = 'tree_of_life_offline_v2';
const DB_VERSION = 2;
const STORE_HISTORY = 'diagnosis_history';
const STORE_PENDING = 'pending_scans';
const STORE_PLAN_DRAFTS = 'plan_drafts';
const STORE_PLAN_OPS = 'plan_ops_queue';

export class MemoryOfflineAdapter implements OfflineStorageAdapter {
  private history = new Map<string, StoredDiagnosisRecord>();
  private pending = new Map<string, PendingScanItem>();
  private planDrafts = new Map<string, StoredPlanDraftRecord>();
  private planOps = new Map<string, PendingPlanOperation>();

  async getAllHistory() {
    return Array.from(this.history.values()).map(x => structuredClone(x));
  }
  async putHistory(record: StoredDiagnosisRecord) {
    this.history.set(record.diagnosisId, structuredClone(record));
  }
  async deleteHistory(diagnosisId: string) {
    this.history.delete(diagnosisId);
  }
  async getAllPending() {
    return Array.from(this.pending.values()).map(x => structuredClone(x));
  }
  async putPending(item: PendingScanItem) {
    this.pending.set(item.queueId, structuredClone(item));
  }
  async deletePending(queueId: string) {
    this.pending.delete(queueId);
  }
  async getPlanDraft(draftKey: string) {
    const found = this.planDrafts.get(draftKey);
    return found ? structuredClone(found) : null;
  }
  async putPlanDraft(draft: StoredPlanDraftRecord) {
    this.planDrafts.set(draft.draftKey, structuredClone(draft));
  }
  async deletePlanDraft(draftKey: string) {
    this.planDrafts.delete(draftKey);
  }
  async getAllPendingPlanOps() {
    return Array.from(this.planOps.values()).map(x => structuredClone(x));
  }
  async putPendingPlanOp(op: PendingPlanOperation) {
    this.planOps.set(op.clientOperationId, structuredClone(op));
  }
  async deletePendingPlanOp(clientOperationId: string) {
    this.planOps.delete(clientOperationId);
  }
}

class IndexedDbOfflineAdapter implements OfflineStorageAdapter {
  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_HISTORY)) {
          db.createObjectStore(STORE_HISTORY, { keyPath: 'diagnosisId' });
        }
        if (!db.objectStoreNames.contains(STORE_PENDING)) {
          db.createObjectStore(STORE_PENDING, { keyPath: 'queueId' });
        }
        if (!db.objectStoreNames.contains(STORE_PLAN_DRAFTS)) {
          db.createObjectStore(STORE_PLAN_DRAFTS, { keyPath: 'draftKey' });
        }
        if (!db.objectStoreNames.contains(STORE_PLAN_OPS)) {
          db.createObjectStore(STORE_PLAN_OPS, { keyPath: 'clientOperationId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async runStore<T>(
    storeName: string,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async getAllHistory() {
    return this.runStore<StoredDiagnosisRecord[]>(STORE_HISTORY, 'readonly', s => s.getAll());
  }
  async putHistory(record: StoredDiagnosisRecord) {
    await this.runStore(STORE_HISTORY, 'readwrite', s => s.put(record));
  }
  async deleteHistory(diagnosisId: string) {
    await this.runStore(STORE_HISTORY, 'readwrite', s => s.delete(diagnosisId));
  }
  async getAllPending() {
    return this.runStore<PendingScanItem[]>(STORE_PENDING, 'readonly', s => s.getAll());
  }
  async putPending(item: PendingScanItem) {
    await this.runStore(STORE_PENDING, 'readwrite', s => s.put(item));
  }
  async deletePending(queueId: string) {
    await this.runStore(STORE_PENDING, 'readwrite', s => s.delete(queueId));
  }
  async getPlanDraft(draftKey: string) {
    const res = await this.runStore<StoredPlanDraftRecord | undefined>(STORE_PLAN_DRAFTS, 'readonly', s =>
      s.get(draftKey)
    );
    return res ?? null;
  }
  async putPlanDraft(draft: StoredPlanDraftRecord) {
    await this.runStore(STORE_PLAN_DRAFTS, 'readwrite', s => s.put(draft));
  }
  async deletePlanDraft(draftKey: string) {
    await this.runStore(STORE_PLAN_DRAFTS, 'readwrite', s => s.delete(draftKey));
  }
  async getAllPendingPlanOps() {
    return this.runStore<PendingPlanOperation[]>(STORE_PLAN_OPS, 'readonly', s => s.getAll());
  }
  async putPendingPlanOp(op: PendingPlanOperation) {
    await this.runStore(STORE_PLAN_OPS, 'readwrite', s => s.put(op));
  }
  async deletePendingPlanOp(clientOperationId: string) {
    await this.runStore(STORE_PLAN_OPS, 'readwrite', s => s.delete(clientOperationId));
  }
}

export function isPendingScanStale(item: PendingScanItem, nowMs = Date.now()): boolean {
  const queuedMs = Date.parse(item.queuedAt);
  if (!Number.isFinite(queuedMs)) return true;
  return nowMs - queuedMs > OFFLINE_QUEUE_LIMITS.staleThresholdMs;
}

export class OfflineQueueService {
  private adapter: OfflineStorageAdapter;

  constructor(adapter?: OfflineStorageAdapter) {
    if (adapter) {
      this.adapter = adapter;
    } else if (typeof indexedDB !== 'undefined') {
      this.adapter = new IndexedDbOfflineAdapter();
    } else {
      this.adapter = new MemoryOfflineAdapter();
    }
  }

  async saveAuthoritativeDiagnosis(payload: any, idempotencyKey = ''): Promise<StoredDiagnosisRecord> {
    const now = new Date().toISOString();
    const record: StoredDiagnosisRecord = {
      diagnosisId: payload.diagnosisId || `local_${Date.now()}`,
      farmerUid: payload.farmerUid || 'local',
      createdAt: payload.createdAt || now,
      updatedAt: now,
      syncStatus: 'SYNCED',
      idempotencyKey: idempotencyKey || payload.diagnosisId || '',
      isFollowUp: Boolean(payload.priorDiagnosisId),
      priorDiagnosisId: payload.priorDiagnosisId || null,
      crop: payload.crop || 'paddy',
      variety: payload.varietyGuess?.name || 'Unknown',
      payload
    };
    await this.adapter.putHistory(record);
    return record;
  }

  async listHistory(): Promise<StoredDiagnosisRecord[]> {
    const items = await this.adapter.getAllHistory();
    return items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async pruneExpiredPending(nowMs = Date.now()): Promise<number> {
    const items = await this.adapter.getAllPending();
    let removed = 0;
    for (const item of items) {
      const exp = Date.parse(item.expiresAt);
      if (!Number.isFinite(exp) || exp <= nowMs) {
        await this.adapter.deletePending(item.queueId);
        removed++;
      }
    }
    return removed;
  }

  async queuePendingScan(params: {
    consentGiven: boolean;
    idempotencyKey: string;
    crop: string;
    variety: string;
    varietySource: string;
    district: string;
    acres: number;
    farmerReportedSymptoms?: string;
    priorDiagnosisId?: string | null;
    images: Array<{ angle: 'upper' | 'canopy' | 'underside'; mimeType: string; dataBase64: string }>;
  }): Promise<PendingScanItem> {
    if (!params.consentGiven) {
      throw new Error('CONSENT_REQUIRED: Explicit farmer consent is required before saving photos offline.');
    }
    if (!params.images.length) {
      throw new Error('NO_IMAGES: At least one image is required to queue offline.');
    }

    await this.pruneExpiredPending();
    const existing = await this.adapter.getAllPending();
    if (existing.length >= OFFLINE_QUEUE_LIMITS.maxItems) {
      throw new Error(`QUEUE_FULL: Maximum ${OFFLINE_QUEUE_LIMITS.maxItems} pending offline scans allowed.`);
    }

    const blobs: QueuedImageBlob[] = params.images.map(img => {
      const clean = img.dataBase64.includes(',') ? img.dataBase64.split(',')[1] : img.dataBase64;
      const byteSize = Math.floor((clean.length * 3) / 4);
      return {
        angle: img.angle,
        mimeType: img.mimeType || 'image/jpeg',
        dataBase64: clean,
        byteSize
      };
    });
    const itemBytes = blobs.reduce((s, b) => s + b.byteSize, 0);
    const currentBytes = existing.reduce((s, i) => s + i.totalBytes, 0);
    if (currentBytes + itemBytes > OFFLINE_QUEUE_LIMITS.maxAggregateBytes) {
      throw new Error('STORAGE_CAP_EXCEEDED: Offline pending photo quota (25 MB) exceeded.');
    }

    const nowMs = Date.now();
    const item: PendingScanItem = {
      queueId: `q_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      idempotencyKey: params.idempotencyKey,
      queuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + OFFLINE_QUEUE_LIMITS.retentionMs).toISOString(),
      consentGiven: true,
      consentTimestamp: new Date(nowMs).toISOString(),
      syncStatus: 'PENDING_SYNC',
      lastError: null,
      crop: params.crop,
      variety: params.variety,
      varietySource: params.varietySource,
      district: params.district,
      acres: params.acres,
      farmerReportedSymptoms: params.farmerReportedSymptoms,
      priorDiagnosisId: params.priorDiagnosisId || null,
      images: blobs,
      totalBytes: itemBytes
    };
    await this.adapter.putPending(item);
    return item;
  }

  async listPendingScans(nowMs = Date.now()): Promise<PendingScanItem[]> {
    await this.pruneExpiredPending(nowMs);
    const items = await this.adapter.getAllPending();
    return items.sort((a, b) => Date.parse(a.queuedAt) - Date.parse(b.queuedAt));
  }

  /**
   * Cancellation immediately purges queued image blobs and metadata.
   */
  async cancelPendingScan(queueId: string): Promise<void> {
    await this.adapter.deletePending(queueId);
  }

  /**
   * Synchronizes queued scans; strictly pauses stale (>24h) items unless allowStaleConfirm === true.
   * Immediately deletes temporary queued image blobs upon successful SYNCED outcome.
   */
  async syncPendingQueue(
    uploader: (item: PendingScanItem) => Promise<any>,
    options: { allowStaleQueueIds?: Set<string>; nowMs?: number } = {}
  ): Promise<{ synced: string[]; skippedStale: string[]; failed: Array<{ queueId: string; error: string }> }> {
    const nowMs = options.nowMs ?? Date.now();
    const items = await this.listPendingScans(nowMs);
    const synced: string[] = [];
    const skippedStale: string[] = [];
    const failed: Array<{ queueId: string; error: string }> = [];

    for (const item of items) {
      if (isPendingScanStale(item, nowMs) && !options.allowStaleQueueIds?.has(item.queueId)) {
        skippedStale.push(item.queueId);
        continue;
      }
      try {
        const result = await uploader(item);
        await this.saveAuthoritativeDiagnosis(result, item.idempotencyKey);
        // Immediate local photo blob cleanup upon authoritative sync
        await this.adapter.deletePending(item.queueId);
        synced.push(item.queueId);
      } catch (err: any) {
        const updated: PendingScanItem = {
          ...item,
          syncStatus: 'SYNC_FAILED',
          lastError: err?.message || 'Upload failed'
        };
        await this.adapter.putPending(updated);
        failed.push({ queueId: item.queueId, error: updated.lastError! });
      }
    }

    return { synced, skippedStale, failed };
  }

  async savePlanDraft(draft: StoredPlanDraftRecord): Promise<void> {
    await this.adapter.putPlanDraft(draft);
  }

  async getPlanDraft(draftKey = 'active_plan_draft'): Promise<StoredPlanDraftRecord | null> {
    return this.adapter.getPlanDraft(draftKey);
  }

  async deletePlanDraft(draftKey = 'active_plan_draft'): Promise<void> {
    await this.adapter.deletePlanDraft(draftKey);
  }

  async enqueuePlanOperation(op: Omit<PendingPlanOperation, 'syncStatus' | 'lastError'>): Promise<PendingPlanOperation> {
    const record: PendingPlanOperation = {
      ...op,
      syncStatus: 'PENDING_SYNC',
      lastError: null
    };
    await this.adapter.putPendingPlanOp(record);
    return record;
  }

  async listPendingPlanOperations(): Promise<PendingPlanOperation[]> {
    const items = await this.adapter.getAllPendingPlanOps();
    return items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  async deletePendingPlanOperation(clientOperationId: string): Promise<void> {
    await this.adapter.deletePendingPlanOp(clientOperationId);
  }

  async flushPlanOperationsQueue(
    executor: (op: PendingPlanOperation) => Promise<any>
  ): Promise<{ synced: string[]; failed: Array<{ clientOperationId: string; error: string }> }> {
    const items = await this.listPendingPlanOperations();
    const synced: string[] = [];
    const failed: Array<{ clientOperationId: string; error: string }> = [];

    for (const op of items) {
      try {
        await executor(op);
        await this.adapter.deletePendingPlanOp(op.clientOperationId);
        synced.push(op.clientOperationId);
      } catch (err: any) {
        const updated: PendingPlanOperation = {
          ...op,
          syncStatus: 'SYNC_FAILED',
          lastError: err?.message || 'Plan operation sync failed'
        };
        await this.adapter.putPendingPlanOp(updated);
        failed.push({ clientOperationId: op.clientOperationId, error: updated.lastError! });
      }
    }
    return { synced, failed };
  }
}

export const offlineStore = new OfflineQueueService();
