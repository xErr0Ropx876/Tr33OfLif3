import type { RegistryStoreAdapter } from './treatment-registry.js';
import type {
  ExpertCaseRecord,
  IdempotentMutationResult,
  PersistenceBackendAdapter,
  PlanVersionSummary,
  StoredPlanMeta,
  VerifiedActor
} from './firebase-admin.js';
import type {
  CanonicalFarmPlanRequest,
  CanonicalFarmPlanResponse
} from './planning-types.js';
import type { TreatmentRecord } from './reference-data.js';
import {
  createEmptySyncMetrics,
  redactMongoUri,
  type AlertRecord,
  type ApiStatsSnapshot,
  type DbMode,
  type DbPrimaryRead,
  type MandiPriceQueryFilter,
  type MandiSnapshotPayload,
  type StoreSyncMetrics,
  type UserProfileRecord
} from './persistence-utils.js';

export type FullStoreAdapter = PersistenceBackendAdapter & RegistryStoreAdapter;

function sanitizeSyncError(err: any): string {
  return redactMongoUri(String(err?.message || err || 'Unknown DB error'))
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 300);
}

export interface DualWriteOptions {
  firebaseStore?: FullStoreAdapter | null;
  mongoStore?: FullStoreAdapter | null;
  mode: DbMode;
  primaryRead: DbPrimaryRead;
  dualWriteStrict: boolean;
}

export interface DualWriteSyncHealth {
  mode: DbMode;
  primaryRead: DbPrimaryRead;
  dualWriteStrict: boolean;
  firebase: StoreSyncMetrics;
  mongo: StoreSyncMetrics;
}

export class DualWriteAuthoritativeStore implements PersistenceBackendAdapter, RegistryStoreAdapter {
  public readonly firebaseStore: FullStoreAdapter | null;
  public readonly mongoStore: FullStoreAdapter | null;
  public readonly mode: DbMode;
  public readonly primaryRead: DbPrimaryRead;
  public readonly dualWriteStrict: boolean;

  private firebaseMetrics: StoreSyncMetrics = createEmptySyncMetrics();
  private mongoMetrics: StoreSyncMetrics = createEmptySyncMetrics();

  constructor(options: DualWriteOptions) {
    this.firebaseStore = options.firebaseStore || null;
    this.mongoStore = options.mongoStore || null;
    this.mode = options.mode;
    this.primaryRead = options.primaryRead;
    this.dualWriteStrict = options.dualWriteStrict;

    if (!this.firebaseStore && !this.mongoStore) {
      throw new Error('DUAL_STORE_REQUIRES_AT_LEAST_ONE_BACKEND');
    }
  }

  getSyncHealth(): DualWriteSyncHealth {
    return {
      mode: this.mode,
      primaryRead: this.primaryRead,
      dualWriteStrict: this.dualWriteStrict,
      firebase: { ...this.firebaseMetrics },
      mongo: { ...this.mongoMetrics }
    };
  }

  private recordWriteSuccess(target: 'firebase' | 'mongo'): void {
    const m = target === 'firebase' ? this.firebaseMetrics : this.mongoMetrics;
    m.lastWriteSuccessAt = new Date().toISOString();
    m.writeSuccessCount++;
  }

  private recordWriteFailure(target: 'firebase' | 'mongo', opName: string, err: any): void {
    const m = target === 'firebase' ? this.firebaseMetrics : this.mongoMetrics;
    const safeMsg = sanitizeSyncError(err);
    m.lastWriteFailureAt = new Date().toISOString();
    m.lastError = `[${opName}] ${safeMsg}`;
    m.writeFailureCount++;
    console.warn(`[DUAL-DB] ${target} write failed (${opName}): ${safeMsg}`);
  }

  private getOrderedStores(): Array<{ name: 'firebase' | 'mongo'; store: FullStoreAdapter }> {
    const list: Array<{ name: 'firebase' | 'mongo'; store: FullStoreAdapter }> = [];
    if (this.mode === 'firebase') {
      if (this.firebaseStore) list.push({ name: 'firebase', store: this.firebaseStore });
      return list;
    }
    if (this.mode === 'mongo') {
      if (this.mongoStore) list.push({ name: 'mongo', store: this.mongoStore });
      return list;
    }
    // dual mode: primary first, secondary second
    if (this.primaryRead === 'mongo') {
      if (this.mongoStore) list.push({ name: 'mongo', store: this.mongoStore });
      if (this.firebaseStore) list.push({ name: 'firebase', store: this.firebaseStore });
    } else {
      if (this.firebaseStore) list.push({ name: 'firebase', store: this.firebaseStore });
      if (this.mongoStore) list.push({ name: 'mongo', store: this.mongoStore });
    }
    return list;
  }

  private async runRead<T>(
    opName: string,
    fn: (store: FullStoreAdapter) => Promise<T>,
    shouldFallback: (result: T) => boolean = r => r === null || r === undefined
  ): Promise<T> {
    const ordered = this.getOrderedStores();
    if (ordered.length === 0) {
      throw new Error(`NO_ACTIVE_STORE_FOR_MODE:${this.mode}`);
    }

    const [primary, secondary] = ordered;
    try {
      const result = await fn(primary.store);
      if (!shouldFallback(result) || !secondary) {
        return result;
      }
      // Primary returned null/empty; try secondary as safety net
      try {
        const fallbackResult = await fn(secondary.store);
        if (!shouldFallback(fallbackResult)) {
          const m = secondary.name === 'firebase' ? this.firebaseMetrics : this.mongoMetrics;
          m.readFallbackCount++;
          return fallbackResult;
        }
      } catch (secErr: any) {
        console.warn(`[DUAL-DB] Secondary read fallback (${secondary.name}:${opName}) failed: ${sanitizeSyncError(secErr)}`);
      }
      return result;
    } catch (primaryErr: any) {
      if (!secondary) {
        throw primaryErr;
      }
      console.warn(
        `[DUAL-DB] Primary read (${primary.name}:${opName}) failed, falling back to ${secondary.name}: ${sanitizeSyncError(primaryErr)}`
      );
      const m = secondary.name === 'firebase' ? this.firebaseMetrics : this.mongoMetrics;
      m.readFallbackCount++;
      return fn(secondary.store);
    }
  }

  private async runWrite<T>(opName: string, fn: (store: FullStoreAdapter) => Promise<T>): Promise<T> {
    const ordered = this.getOrderedStores();
    if (ordered.length === 0) {
      throw new Error(`NO_ACTIVE_STORE_FOR_MODE:${this.mode}`);
    }

    const [primary, secondary] = ordered;
    let primaryResult!: T;

    try {
      primaryResult = await fn(primary.store);
      this.recordWriteSuccess(primary.name);
    } catch (err) {
      this.recordWriteFailure(primary.name, opName, err);
      throw err;
    }

    if (secondary) {
      try {
        await fn(secondary.store);
        this.recordWriteSuccess(secondary.name);
      } catch (secErr) {
        this.recordWriteFailure(secondary.name, opName, secErr);
        if (this.dualWriteStrict) {
          throw new Error(
            `DUAL_WRITE_STRICT_FAILURE (${secondary.name}:${opName}): ${sanitizeSyncError(secErr)}`
          );
        }
      }
    }

    return primaryResult;
  }

  // -------------------------------------------------------------
  // Users, Alerts, Mandi & Telemetry
  // -------------------------------------------------------------

  async upsertUserProfile(uid: string, profile: Partial<UserProfileRecord>): Promise<void> {
    await this.runWrite('upsertUserProfile', s => s.upsertUserProfile(uid, profile));
  }

  async getUserProfile(uid: string): Promise<UserProfileRecord | null> {
    return this.runRead('getUserProfile', s => s.getUserProfile(uid));
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    await this.runWrite('saveAlert', s => s.saveAlert(alert));
  }

  async listAlerts(district: string): Promise<AlertRecord[]> {
    return this.runRead(
      'listAlerts',
      s => s.listAlerts(district),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async getMandiLatest(): Promise<MandiSnapshotPayload | null> {
    return this.runRead(
      'getMandiLatest',
      s => s.getMandiLatest(),
      res => !res || !res.latest || Object.keys(res.latest).length === 0
    );
  }

  async listMandiPrices(filter: MandiPriceQueryFilter = {}): Promise<any[]> {
    return this.runRead(
      'listMandiPrices',
      s => s.listMandiPrices(filter),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async recordApiStats(snapshot: ApiStatsSnapshot): Promise<void> {
    await this.runWrite('recordApiStats', s => s.recordApiStats(snapshot));
  }

  // -------------------------------------------------------------
  // Diagnoses & Follow-Ups
  // -------------------------------------------------------------

  async saveDiagnosis(uid: string, record: any): Promise<void> {
    await this.runWrite('saveDiagnosis', s => s.saveDiagnosis(uid, record));
  }

  async getDiagnosis(uid: string, diagnosisId: string): Promise<any | null> {
    return this.runRead('getDiagnosis', s => s.getDiagnosis(uid, diagnosisId));
  }

  async listDiagnoses(uid: string, limitCount = 50): Promise<any[]> {
    return this.runRead(
      'listDiagnoses',
      s => s.listDiagnoses(uid, limitCount),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async saveFollowUp(uid: string, priorDiagnosisId: string, followUp: any): Promise<void> {
    await this.runWrite('saveFollowUp', s => s.saveFollowUp(uid, priorDiagnosisId, followUp));
  }

  async listFollowUps(uid: string, priorDiagnosisId: string): Promise<any[]> {
    return this.runRead(
      'listFollowUps',
      s => s.listFollowUps(uid, priorDiagnosisId),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  // -------------------------------------------------------------
  // Expert Cases & Governance
  // -------------------------------------------------------------

  async saveExpertCase(record: ExpertCaseRecord): Promise<void> {
    await this.runWrite('saveExpertCase', s => s.saveExpertCase(record));
  }

  async getExpertCase(caseId: string): Promise<ExpertCaseRecord | null> {
    return this.runRead('getExpertCase', s => s.getExpertCase(caseId));
  }

  async listExpertCases(actor: VerifiedActor): Promise<ExpertCaseRecord[]> {
    return this.runRead(
      'listExpertCases',
      s => s.listExpertCases(actor),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async updateExpertCaseVerdict(
    caseId: string,
    status: 'verified' | 'rejected',
    verdict: NonNullable<ExpertCaseRecord['verdict']>,
    actor: VerifiedActor
  ): Promise<ExpertCaseRecord> {
    return this.runWrite('updateExpertCaseVerdict', s =>
      s.updateExpertCaseVerdict(caseId, status, verdict, actor)
    );
  }

  async getIdempotentResponse(uid: string, key: string): Promise<any | null> {
    return this.runRead('getIdempotentResponse', s => s.getIdempotentResponse(uid, key));
  }

  async setIdempotentResponse(uid: string, key: string, response: any): Promise<void> {
    await this.runWrite('setIdempotentResponse', s => s.setIdempotentResponse(uid, key, response));
  }

  async writeAuditLog(entry: {
    actorUid: string;
    actorRole: string;
    action: string;
    targetCollection: string;
    targetId: string;
    before: unknown;
    after: unknown;
  }): Promise<void> {
    await this.runWrite('writeAuditLog', s => s.writeAuditLog(entry));
  }

  async deleteUserDiagnoses(uid: string): Promise<number> {
    return this.runWrite('deleteUserDiagnoses', s => s.deleteUserDiagnoses(uid));
  }

  async exportUserData(uid: string): Promise<Record<string, any>> {
    return this.runRead('exportUserData', s => s.exportUserData(uid));
  }

  async deleteAllUserData(uid: string): Promise<Record<string, number>> {
    const ordered = this.getOrderedStores();
    if (ordered.length === 0) {
      throw new Error(`NO_ACTIVE_STORE_FOR_MODE:${this.mode}`);
    }
    const [primary, secondary] = ordered;
    let primaryResult: Record<string, number>;
    try {
      primaryResult = await primary.store.deleteAllUserData(uid);
      this.recordWriteSuccess(primary.name);
    } catch (err) {
      this.recordWriteFailure(primary.name, 'deleteAllUserData', err);
      throw err;
    }

    const merged: Record<string, number> = { ...primaryResult };
    if (secondary) {
      try {
        const secRes = await secondary.store.deleteAllUserData(uid);
        this.recordWriteSuccess(secondary.name);
        for (const [k, v] of Object.entries(secRes)) {
          merged[`${secondary.name}_${k}`] = v;
        }
      } catch (secErr) {
        this.recordWriteFailure(secondary.name, 'deleteAllUserData', secErr);
        if (this.dualWriteStrict) {
          throw new Error(
            `DUAL_WRITE_STRICT_FAILURE (${secondary.name}:deleteAllUserData): ${sanitizeSyncError(secErr)}`
          );
        }
      }
    }
    return merged;
  }

  // -------------------------------------------------------------
  // Canonical 12-Month Farm Plan Transactional Persistence
  // -------------------------------------------------------------

  async getCurrentPlanState(uid: string): Promise<StoredPlanMeta | null> {
    return this.runRead('getCurrentPlanState', s => s.getCurrentPlanState(uid));
  }

  async listPlanHistory(uid: string, limitCount = 20): Promise<PlanVersionSummary[]> {
    return this.runRead(
      'listPlanHistory',
      s => s.listPlanHistory(uid, limitCount),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async getPlanByIdOrVersion(uid: string, planIdOrVersion: string): Promise<CanonicalFarmPlanResponse | null> {
    return this.runRead('getPlanByIdOrVersion', s => s.getPlanByIdOrVersion(uid, planIdOrVersion));
  }

  async executeIdempotentPlanMutation<T extends { planId?: string; planVersion?: number }>(params: {
    uid: string;
    endpoint: string;
    idempotencyKey: string;
    payloadHash: string;
    expectedPlanVersion?: number | null;
    mutator: (
      currentState: StoredPlanMeta | null,
      nextVersion: number
    ) => Promise<{
      requestState: CanonicalFarmPlanRequest;
      planResponse: CanonicalFarmPlanResponse;
      responseBody: T;
      statusCode?: number;
    }>;
  }): Promise<IdempotentMutationResult<T>> {
    const ordered = this.getOrderedStores();
    if (ordered.length === 0) {
      throw new Error(`NO_ACTIVE_STORE_FOR_MODE:${this.mode}`);
    }
    const [primary, secondary] = ordered;

    // Capture exact committed mutator output so the secondary mirrors identical state without re-running side effects
    let captured: {
      requestState: CanonicalFarmPlanRequest;
      planResponse: CanonicalFarmPlanResponse;
      responseBody: T;
      statusCode: number;
    } | null = null;

    let primaryOutcome: IdempotentMutationResult<T>;
    try {
      primaryOutcome = await primary.store.executeIdempotentPlanMutation({
        ...params,
        mutator: async (cur, nextVer) => {
          const out = await params.mutator(cur, nextVer);
          captured = {
            requestState: structuredClone(out.requestState),
            planResponse: structuredClone(out.planResponse),
            responseBody: structuredClone(out.responseBody),
            statusCode: out.statusCode ?? 200
          };
          return out;
        }
      });
      this.recordWriteSuccess(primary.name);
    } catch (err) {
      this.recordWriteFailure(primary.name, 'executeIdempotentPlanMutation', err);
      throw err;
    }

    if (secondary && !primaryOutcome.replayed && captured) {
      try {
        const snap = captured as {
          requestState: CanonicalFarmPlanRequest;
          planResponse: CanonicalFarmPlanResponse;
          responseBody: T;
          statusCode: number;
        };
        const maybeMirror = (secondary.store as any).mirrorCommittedPlanMutation;
        if (typeof maybeMirror === 'function') {
          await maybeMirror.call(secondary.store, {
            uid: params.uid,
            endpoint: params.endpoint,
            idempotencyKey: params.idempotencyKey,
            payloadHash: params.payloadHash,
            statusCode: snap.statusCode,
            planVersion: primaryOutcome.planVersion,
            requestState: snap.requestState,
            planResponse: snap.planResponse,
            responseBody: snap.responseBody
          });
        } else {
          await secondary.store.executeIdempotentPlanMutation({
            uid: params.uid,
            endpoint: params.endpoint,
            idempotencyKey: params.idempotencyKey,
            payloadHash: params.payloadHash,
            mutator: async () => ({
              requestState: snap.requestState,
              planResponse: snap.planResponse,
              responseBody: snap.responseBody,
              statusCode: snap.statusCode
            })
          });
        }
        this.recordWriteSuccess(secondary.name);
      } catch (secErr) {
        this.recordWriteFailure(secondary.name, 'executeIdempotentPlanMutation', secErr);
        if (this.dualWriteStrict) {
          throw new Error(
            `DUAL_WRITE_STRICT_FAILURE (${secondary.name}:executeIdempotentPlanMutation): ${sanitizeSyncError(secErr)}`
          );
        }
      }
    }

    return primaryOutcome;
  }

  // -------------------------------------------------------------
  // RegistryStoreAdapter Methods
  // -------------------------------------------------------------

  async listTreatments(): Promise<TreatmentRecord[]> {
    return this.runRead(
      'listTreatments',
      s => s.listTreatments(),
      res => !Array.isArray(res) || res.length === 0
    );
  }

  async getTreatment(id: string): Promise<TreatmentRecord | null> {
    return this.runRead('getTreatment', s => s.getTreatment(id));
  }

  async upsertTreatment(record: TreatmentRecord): Promise<void> {
    await this.runWrite('upsertTreatment', s => s.upsertTreatment(record));
  }

  async getVersion(): Promise<string> {
    return this.runRead('getVersion', s => s.getVersion());
  }

  async bumpVersion(newVersion: string): Promise<void> {
    await this.runWrite('bumpVersion', s => s.bumpVersion(newVersion));
  }
}
