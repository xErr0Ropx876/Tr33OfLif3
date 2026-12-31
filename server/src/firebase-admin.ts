import 'dotenv/config';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import type { RegistryStoreAdapter } from './treatment-registry.js';
import {
  SEED_TREATMENTS,
  UNVERIFIED_CANDIDATE_TREATMENTS,
  REFERENCE_BOOTSTRAP_VERSION,
  type TreatmentRecord
} from './reference-data.js';
import type {
  CanonicalFarmPlanRequest,
  CanonicalFarmPlanResponse
} from './planning-types.js';
import { buildScopedIdempotencyDocId } from './idempotency.js';
import {
  resolveDbConfig,
  sanitizeForPersistence,
  type AlertRecord,
  type ApiStatsSnapshot,
  type DbHealthReport,
  type MandiPriceQueryFilter,
  type MandiSnapshotPayload,
  type UserProfileRecord
} from './persistence-utils.js';
import { MongoAuthoritativeStore } from './mongo-store.js';
import { DualWriteAuthoritativeStore } from './dual-store.js';
import { isMongoConnected, isMongoTransactionSupported } from './mongo-client.js';

export type RbacPermission = 'FARMER' | 'EXPERT_REVIEW' | 'TREATMENT_APPROVER' | 'ADMIN';

export interface VerifiedActor {
  uid: string;
  email?: string;
  role: string;
  permissions: Set<RbacPermission>;
  authSource: 'firebase_id_token' | 'dev_demo_fallback';
  appCheckVerified: boolean;
}

export interface ExpertCaseRecord {
  id: string;
  diagnosisId?: string;
  farmerUid: string;
  farmerName?: string;
  village?: string;
  taluk?: string;
  district: string;
  crop: string;
  variety: string;
  acres: number;
  preliminaryDiagnosis: string;
  confidence: number;
  status: 'pending' | 'verified' | 'rejected';
  urgency: 'high' | 'medium' | 'routine';
  submittedAt: string;
  leafAngles: string[];
  imageHashes: string[];
  proposedRx: string;
  consentGiven: boolean;
  evaluationConsent: boolean;
  verdict: {
    action: 'CONFIRM' | 'CORRECT' | 'REJECT';
    verdictDiseaseName?: string;
    recommendedTreatmentIds: string[];
    notes: string;
    reviewerUid: string;
    verifiedAt: string;
  } | null;
}

export interface StoredPlanMeta {
  activePlanId: string | null;
  latestVersion: number;
  requestState: CanonicalFarmPlanRequest | null;
  latestResponse: CanonicalFarmPlanResponse | null;
  updatedAt: string;
}

export interface PlanVersionSummary {
  planId: string;
  planVersion: number;
  generatedAt: string;
  completeness: string;
  appliedScenarioId: string | null;
  horizonMode: string;
  forecastMode: string;
}

export interface IdempotentMutationResult<T> {
  replayed: boolean;
  statusCode: number;
  responseBody: T;
  planVersion: number;
}

export interface PersistenceBackendAdapter {
  saveDiagnosis(uid: string, record: any): Promise<void>;
  getDiagnosis(uid: string, diagnosisId: string): Promise<any | null>;
  listDiagnoses(uid: string, limitCount?: number): Promise<any[]>;
  saveFollowUp(uid: string, priorDiagnosisId: string, followUp: any): Promise<void>;
  listFollowUps(uid: string, priorDiagnosisId: string): Promise<any[]>;
  saveExpertCase(record: ExpertCaseRecord): Promise<void>;
  getExpertCase(caseId: string): Promise<ExpertCaseRecord | null>;
  listExpertCases(actor: VerifiedActor): Promise<ExpertCaseRecord[]>;
  updateExpertCaseVerdict(
    caseId: string,
    status: 'verified' | 'rejected',
    verdict: NonNullable<ExpertCaseRecord['verdict']>,
    actor: VerifiedActor
  ): Promise<ExpertCaseRecord>;
  getIdempotentResponse(uid: string, key: string): Promise<any | null>;
  setIdempotentResponse(uid: string, key: string, response: any): Promise<void>;
  writeAuditLog(entry: {
    actorUid: string;
    actorRole: string;
    action: string;
    targetCollection: string;
    targetId: string;
    before: unknown;
    after: unknown;
  }): Promise<void>;
  deleteUserDiagnoses(uid: string): Promise<number>;

  // Extended Domain Persistence (Users, Alerts, Mandi, Telemetry, Full Export/Delete)
  upsertUserProfile(uid: string, profile: Partial<UserProfileRecord>): Promise<void>;
  getUserProfile(uid: string): Promise<UserProfileRecord | null>;
  saveAlert(alert: AlertRecord): Promise<void>;
  listAlerts(district: string): Promise<AlertRecord[]>;
  getMandiLatest(): Promise<MandiSnapshotPayload | null>;
  listMandiPrices(filter?: MandiPriceQueryFilter): Promise<any[]>;
  recordApiStats(snapshot: ApiStatsSnapshot): Promise<void>;
  exportUserData(uid: string): Promise<Record<string, any>>;
  deleteAllUserData(uid: string): Promise<Record<string, number>>;

  // Canonical 12-Month Farm Plan Transactional Persistence
  getCurrentPlanState(uid: string): Promise<StoredPlanMeta | null>;
  listPlanHistory(uid: string, limitCount?: number): Promise<PlanVersionSummary[]>;
  getPlanByIdOrVersion(uid: string, planIdOrVersion: string): Promise<CanonicalFarmPlanResponse | null>;
  executeIdempotentPlanMutation<T extends { planId?: string; planVersion?: number }>(params: {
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
  }): Promise<IdempotentMutationResult<T>>;
}

const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';

function initFirebaseAdminApp(): admin.app.App | null {
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || 'treeoflife-e1838';
  try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      let parsed: any;
      if (fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT)) {
        parsed = JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT, 'utf8'));
      } else {
        parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      }
      return admin.initializeApp({
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id || projectId
      });
    }
    if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      return admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
        }),
        projectId
      });
    }
    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return admin.initializeApp({ projectId });
    }
    return admin.initializeApp({ projectId });
  } catch (err: any) {
    console.warn(`[FIREBASE ADMIN] Deferred live admin connection (${err.message}); using guarded local store.`);
    return null;
  }
}

export function isProductionMode(): boolean {
  return process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_AUTH !== 'true';
}

export function buildPermissionsFromClaims(claims: Record<string, any>): Set<RbacPermission> {
  const perms = new Set<RbacPermission>(['FARMER']);
  const role = String(claims?.role || '').toLowerCase();
  const list: string[] = Array.isArray(claims?.permissions) ? claims.permissions.map(String) : [];

  if (role === 'expert' || list.includes('EXPERT_REVIEW')) {
    perms.add('EXPERT_REVIEW');
  }
  if (list.includes('TREATMENT_APPROVER') || role === 'treatment_approver' || role === 'admin') {
    perms.add('TREATMENT_APPROVER');
  }
  if (role === 'admin' || list.includes('ADMIN')) {
    perms.add('ADMIN');
    perms.add('TREATMENT_APPROVER');
    perms.add('EXPERT_REVIEW');
  }
  return perms;
}

/**
 * Strips raw base64 blobs & forbids BigInt instances defensively before JSON/Firestore/MongoDB serialization.
 */
export const sanitizeForFirestorePersistence = sanitizeForPersistence;
export { sanitizeForPersistence };

export class InMemoryAuthoritativeStore implements PersistenceBackendAdapter, RegistryStoreAdapter {
  public users = new Map<string, UserProfileRecord>();
  public activities = new Map<string, any[]>();
  public plans = new Map<string, any[]>();
  public alertStates = new Map<string, any[]>();
  public alerts = new Map<string, AlertRecord>();
  public mandiLatestData: MandiSnapshotPayload | null = null;
  public mandiPricesData: any[] = [];
  public apiStats: ApiStatsSnapshot[] = [];
  public treatments = new Map<string, TreatmentRecord>(
    Object.entries({ ...SEED_TREATMENTS, ...UNVERIFIED_CANDIDATE_TREATMENTS }).map(([k, v]) => [k, structuredClone(v)])
  );
  public referenceVersion = REFERENCE_BOOTSTRAP_VERSION;
  public diagnoses = new Map<string, Map<string, any>>();
  public followUps = new Map<string, any[]>();
  public expertCases = new Map<string, ExpertCaseRecord>();
  public idempotency = new Map<string, any>();
  public planMeta = new Map<string, StoredPlanMeta>();
  public planVersions = new Map<string, Map<number, CanonicalFarmPlanResponse>>();
  public planIdempotency = new Map<
    string,
    { payloadHash: string; statusCode: number; responseBody: any; createdPlanVersion: number }
  >();
  public auditLogs: any[] = [];
  private uidLocks = new Map<string, Promise<void>>();
  public failNextWrite = false; // Deterministic fault-injection hook for automated partial-write tests

  private async withUidLock<R>(uid: string, fn: () => Promise<R>): Promise<R> {
    const prev = this.uidLocks.get(uid) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>(r => {
      release = r;
    });
    this.uidLocks.set(uid, gate);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async getCurrentPlanState(uid: string): Promise<StoredPlanMeta | null> {
    const meta = this.planMeta.get(uid);
    return meta ? structuredClone(meta) : null;
  }

  async listPlanHistory(uid: string, limitCount = 20): Promise<PlanVersionSummary[]> {
    const versions = this.planVersions.get(uid);
    if (!versions) return [];
    return Array.from(versions.values())
      .sort((a, b) => b.planVersion - a.planVersion)
      .slice(0, limitCount)
      .map(v => ({
        planId: v.planId,
        planVersion: v.planVersion,
        generatedAt: v.generatedAt,
        completeness: v.completeness,
        appliedScenarioId: v.appliedScenarioId,
        horizonMode: v.horizonMode,
        forecastMode: v.forecastMode
      }));
  }

  async getPlanByIdOrVersion(uid: string, planIdOrVersion: string): Promise<CanonicalFarmPlanResponse | null> {
    const versions = this.planVersions.get(uid);
    if (!versions) return null;
    const asNum = Number(planIdOrVersion);
    if (Number.isInteger(asNum) && versions.has(asNum)) {
      return structuredClone(versions.get(asNum)!);
    }
    for (const v of versions.values()) {
      if (v.planId === planIdOrVersion) return structuredClone(v);
    }
    return null;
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
    return this.withUidLock(params.uid, async () => {
      const scopedId = `${params.uid}:${buildScopedIdempotencyDocId(
        params.uid,
        params.endpoint,
        params.idempotencyKey
      )}`;
      const existingIdem = this.planIdempotency.get(scopedId);
      if (existingIdem) {
        if (existingIdem.payloadHash !== params.payloadHash) {
          throw new Error(
            'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH: Idempotency-Key was reused with a different request payload.'
          );
        }
        return {
          replayed: true,
          statusCode: existingIdem.statusCode,
          responseBody: structuredClone(existingIdem.responseBody),
          planVersion: existingIdem.createdPlanVersion
        };
      }

      const currentMeta = this.planMeta.get(params.uid) || null;
      const currentVersion = currentMeta?.latestVersion ?? 0;

      if (
        params.expectedPlanVersion !== undefined &&
        params.expectedPlanVersion !== null &&
        params.expectedPlanVersion !== currentVersion
      ) {
        throw new Error(
          `VERSION_CONFLICT: expectedPlanVersion=${params.expectedPlanVersion}, latestVersion=${currentVersion}`
        );
      }

      const nextVersion = currentVersion + 1;
      const { requestState, planResponse, responseBody, statusCode = 200 } = await params.mutator(
        currentMeta ? structuredClone(currentMeta) : null,
        nextVersion
      );

      if (this.failNextWrite) {
        this.failNextWrite = false;
        throw new Error('SIMULATED_TRANSACTION_FAILURE: aborted before commit');
      }

      const cleanReq = sanitizeForFirestorePersistence(structuredClone(requestState));
      const cleanPlan = sanitizeForFirestorePersistence(
        structuredClone({ ...planResponse, persistenceStatus: 'AUTHORITATIVE_SYNCED' as const })
      );
      const cleanResp = sanitizeForFirestorePersistence(structuredClone(responseBody));

      if (!this.planVersions.has(params.uid)) this.planVersions.set(params.uid, new Map());
      this.planVersions.get(params.uid)!.set(nextVersion, cleanPlan);

      this.planMeta.set(params.uid, {
        activePlanId: cleanPlan.planId,
        latestVersion: nextVersion,
        requestState: cleanReq,
        latestResponse: cleanPlan,
        updatedAt: new Date().toISOString()
      });

      this.planIdempotency.set(scopedId, {
        payloadHash: params.payloadHash,
        statusCode,
        responseBody: cleanResp,
        createdPlanVersion: nextVersion
      });

      return {
        replayed: false,
        statusCode,
        responseBody: cleanResp,
        planVersion: nextVersion
      };
    });
  }

  async saveDiagnosis(uid: string, record: any): Promise<void> {
    if (!this.diagnoses.has(uid)) this.diagnoses.set(uid, new Map());
    this.diagnoses.get(uid)!.set(record.diagnosisId, structuredClone(sanitizeForFirestorePersistence(record)));
  }

  async getDiagnosis(uid: string, diagnosisId: string): Promise<any | null> {
    const rec = this.diagnoses.get(uid)?.get(diagnosisId);
    return rec ? structuredClone(rec) : null;
  }

  async listDiagnoses(uid: string, limitCount = 50): Promise<any[]> {
    const map = this.diagnoses.get(uid);
    if (!map) return [];
    return Array.from(map.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limitCount)
      .map(d => structuredClone(d));
  }

  async saveFollowUp(uid: string, priorDiagnosisId: string, followUp: any): Promise<void> {
    const key = `${uid}:${priorDiagnosisId}`;
    if (!this.followUps.has(key)) this.followUps.set(key, []);
    this.followUps.get(key)!.unshift(structuredClone(sanitizeForFirestorePersistence(followUp)));
  }

  async listFollowUps(uid: string, priorDiagnosisId: string): Promise<any[]> {
    return structuredClone(this.followUps.get(`${uid}:${priorDiagnosisId}`) || []);
  }

  async saveExpertCase(record: ExpertCaseRecord): Promise<void> {
    this.expertCases.set(record.id, structuredClone(record));
  }

  async getExpertCase(caseId: string): Promise<ExpertCaseRecord | null> {
    const found = this.expertCases.get(caseId);
    return found ? structuredClone(found) : null;
  }

  async listExpertCases(actor: VerifiedActor): Promise<ExpertCaseRecord[]> {
    const all = Array.from(this.expertCases.values()).sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt)
    );
    if (actor.permissions.has('EXPERT_REVIEW') || actor.permissions.has('ADMIN')) {
      return all.map(c => structuredClone(c));
    }
    return all.filter(c => c.farmerUid === actor.uid).map(c => structuredClone(c));
  }

  async updateExpertCaseVerdict(
    caseId: string,
    status: 'verified' | 'rejected',
    verdict: NonNullable<ExpertCaseRecord['verdict']>,
    actor: VerifiedActor
  ): Promise<ExpertCaseRecord> {
    if (!actor.permissions.has('EXPERT_REVIEW') && !actor.permissions.has('ADMIN')) {
      throw new Error('FORBIDDEN_EXPERT_ROLE');
    }
    const existing = this.expertCases.get(caseId);
    if (!existing) throw new Error(`CASE_NOT_FOUND:${caseId}`);
    const before = structuredClone(existing);
    const updated: ExpertCaseRecord = { ...existing, status, verdict };
    this.expertCases.set(caseId, updated);
    await this.writeAuditLog({
      actorUid: actor.uid,
      actorRole: actor.role,
      action: `EXPERT_VERDICT_${verdict.action}`,
      targetCollection: 'expertCases',
      targetId: caseId,
      before,
      after: updated
    });
    return structuredClone(updated);
  }

  async getIdempotentResponse(uid: string, key: string): Promise<any | null> {
    return this.idempotency.get(`${uid}:${key}`) || null;
  }

  async setIdempotentResponse(uid: string, key: string, response: any): Promise<void> {
    this.idempotency.set(`${uid}:${key}`, structuredClone(response));
  }

  async writeAuditLog(entry: any): Promise<void> {
    this.auditLogs.unshift({
      id: `audit_${Date.now()}_${this.auditLogs.length}`,
      ...entry,
      timestamp: new Date().toISOString()
    });
  }

  async deleteUserDiagnoses(uid: string): Promise<number> {
    const count = this.diagnoses.get(uid)?.size || 0;
    this.diagnoses.delete(uid);
    for (const k of Array.from(this.followUps.keys())) {
      if (k.startsWith(`${uid}:`)) this.followUps.delete(k);
    }
    return count;
  }

  async upsertUserProfile(uid: string, profile: Partial<UserProfileRecord>): Promise<void> {
    const existing = this.users.get(uid);
    const now = new Date().toISOString();
    const merged: UserProfileRecord = {
      ...(existing || { uid, role: 'farmer', permissions: ['FARMER'], createdAt: now }),
      ...sanitizeForPersistence(profile),
      uid,
      updatedAt: now,
      lastSeenAt: profile.lastSeenAt || now
    };
    this.users.set(uid, structuredClone(merged));
  }

  async getUserProfile(uid: string): Promise<UserProfileRecord | null> {
    const u = this.users.get(uid);
    return u ? structuredClone(u) : null;
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    this.alerts.set(alert.id, structuredClone(sanitizeForPersistence(alert)));
  }

  async listAlerts(district: string): Promise<AlertRecord[]> {
    const norm = district.trim().toLowerCase();
    return Array.from(this.alerts.values())
      .filter(a => a.district.trim().toLowerCase() === norm)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(a => structuredClone(a));
  }

  async getMandiLatest(): Promise<MandiSnapshotPayload | null> {
    return this.mandiLatestData ? structuredClone(this.mandiLatestData) : null;
  }

  async listMandiPrices(filter: MandiPriceQueryFilter = {}): Promise<any[]> {
    const out = this.mandiPricesData.filter(r => {
      if (filter.marketId && String(r.marketId || '').toLowerCase() !== filter.marketId.toLowerCase()) return false;
      if (filter.commodityId && String(r.commodityId || '').toLowerCase() !== filter.commodityId.toLowerCase()) return false;
      if (filter.startDate && String(r.date || '') < filter.startDate) return false;
      if (filter.endDate && String(r.date || '') > filter.endDate) return false;
      return true;
    });
    out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const limit = filter.limit ?? 500;
    return out.slice(0, limit).map(r => structuredClone(r));
  }

  async recordApiStats(snapshot: ApiStatsSnapshot): Promise<void> {
    this.apiStats.unshift(structuredClone(sanitizeForPersistence(snapshot)));
    if (this.apiStats.length > 100) this.apiStats.length = 100;
  }

  async exportUserData(uid: string): Promise<Record<string, any>> {
    const diagnoses = await this.listDiagnoses(uid, 500);
    const followUps: any[] = [];
    for (const [k, list] of this.followUps.entries()) {
      if (k.startsWith(`${uid}:`)) followUps.push(...structuredClone(list));
    }
    const planMeta = this.planMeta.get(uid) ? structuredClone(this.planMeta.get(uid)!) : null;
    const planVersions = this.planVersions.get(uid)
      ? Array.from(this.planVersions.get(uid)!.values()).map(v => structuredClone(v))
      : [];
    const cropCycles = planMeta?.latestResponse?.cropCycleProfitability?.cycles
      ? structuredClone(planMeta.latestResponse.cropCycleProfitability.cycles)
      : [];
    const inputBatches = planMeta?.latestResponse?.inputInventorySummary?.items
      ? structuredClone(planMeta.latestResponse.inputInventorySummary.items.flatMap(i => i.batches))
      : [];
    const harvestedLots = planMeta?.latestResponse?.harvestedProduceSummary?.batches
      ? structuredClone(planMeta.latestResponse.harvestedProduceSummary.batches)
      : [];
    const planActuals = planMeta?.requestState?.actuals ? structuredClone(planMeta.requestState.actuals) : [];
    const planIdempotencyRecords: any[] = [];
    for (const [k, v] of this.planIdempotency.entries()) {
      if (k.startsWith(`${uid}:`)) planIdempotencyRecords.push({ scopedId: k, ...structuredClone(v) });
    }
    const idempotencyKeys: any[] = [];
    for (const [k, v] of this.idempotency.entries()) {
      if (k.startsWith(`${uid}:`)) idempotencyKeys.push({ key: k, response: structuredClone(v) });
    }
    return {
      profile: this.users.get(uid) ? structuredClone(this.users.get(uid)!) : null,
      activities: structuredClone(this.activities.get(uid) || []),
      plans: structuredClone(this.plans.get(uid) || []),
      alertStates: structuredClone(this.alertStates.get(uid) || []),
      diagnoses,
      followUps,
      planMeta,
      planVersions,
      planActuals,
      cropCycles,
      inputBatches,
      harvestedLots,
      planIdempotencyRecords,
      idempotencyKeys
    };
  }

  async deleteAllUserData(uid: string): Promise<Record<string, number>> {
    const users = this.users.delete(uid) ? 1 : 0;
    const activities = (this.activities.get(uid) || []).length;
    this.activities.delete(uid);
    const plans = (this.plans.get(uid) || []).length;
    this.plans.delete(uid);
    const alertStates = (this.alertStates.get(uid) || []).length;
    this.alertStates.delete(uid);
    let followUps = 0;
    for (const k of Array.from(this.followUps.keys())) {
      if (k.startsWith(`${uid}:`)) {
        followUps += (this.followUps.get(k) || []).length;
        this.followUps.delete(k);
      }
    }
    const diagnoses = this.diagnoses.get(uid)?.size || 0;
    this.diagnoses.delete(uid);
    const planMetaObj = this.planMeta.get(uid);
    const planMeta = this.planMeta.delete(uid) ? 1 : 0;
    const planVersions = this.planVersions.get(uid)?.size || 0;
    this.planVersions.delete(uid);
    const planActuals = planMetaObj?.requestState?.actuals?.length || 0;
    const cropCycles = planMetaObj?.latestResponse?.cropCycleProfitability?.cycles?.length || 0;
    const inputBatches =
      planMetaObj?.latestResponse?.inputInventorySummary?.items?.reduce((acc, i) => acc + i.batches.length, 0) || 0;
    const harvestedLots = planMetaObj?.latestResponse?.harvestedProduceSummary?.batches?.length || 0;

    let planIdempotencyRecords = 0;
    for (const k of Array.from(this.planIdempotency.keys())) {
      if (k.startsWith(`${uid}:`)) {
        this.planIdempotency.delete(k);
        planIdempotencyRecords++;
      }
    }
    let idempotencyKeys = 0;
    for (const k of Array.from(this.idempotency.keys())) {
      if (k.startsWith(`${uid}:`)) {
        this.idempotency.delete(k);
        idempotencyKeys++;
      }
    }

    return {
      users,
      activities,
      plans,
      alertStates,
      diagnoses,
      followUps,
      planMeta,
      planVersions,
      planActuals,
      cropCycles,
      inputBatches,
      harvestedLots,
      planIdempotencyRecords,
      idempotencyKeys
    };
  }

  async listTreatments(): Promise<TreatmentRecord[]> {
    return Array.from(this.treatments.values()).map(t => structuredClone(t));
  }

  async getTreatment(id: string): Promise<TreatmentRecord | null> {
    const rec = this.treatments.get(id);
    return rec ? structuredClone(rec) : null;
  }

  async upsertTreatment(record: TreatmentRecord): Promise<void> {
    this.treatments.set(record.id, structuredClone(sanitizeForPersistence(record)));
  }

  async getVersion(): Promise<string> {
    return this.referenceVersion;
  }

  async bumpVersion(newVersion: string): Promise<void> {
    this.referenceVersion = newVersion;
  }
}

export class FirestoreAuthoritativeStore implements PersistenceBackendAdapter, RegistryStoreAdapter {
  private db: FirebaseFirestore.Firestore;

  constructor(db: FirebaseFirestore.Firestore) {
    this.db = db;
  }

  async getCurrentPlanState(uid: string): Promise<StoredPlanMeta | null> {
    const snap = await this.db
      .collection('users')
      .doc(uid)
      .collection('planMeta')
      .doc('current')
      .get();
    return snap.exists ? (snap.data() as StoredPlanMeta) : null;
  }

  async listPlanHistory(uid: string, limitCount = 20): Promise<PlanVersionSummary[]> {
    const snap = await this.db
      .collection('users')
      .doc(uid)
      .collection('planVersions')
      .orderBy('planVersion', 'desc')
      .limit(limitCount)
      .get();
    return snap.docs.map(d => {
      const v = d.data() as CanonicalFarmPlanResponse;
      return {
        planId: v.planId,
        planVersion: v.planVersion,
        generatedAt: v.generatedAt,
        completeness: v.completeness,
        appliedScenarioId: v.appliedScenarioId,
        horizonMode: v.horizonMode,
        forecastMode: v.forecastMode
      };
    });
  }

  async getPlanByIdOrVersion(uid: string, planIdOrVersion: string): Promise<CanonicalFarmPlanResponse | null> {
    const userRef = this.db.collection('users').doc(uid).collection('planVersions');
    const byDoc = await userRef.doc(planIdOrVersion).get();
    if (byDoc.exists) return byDoc.data() as CanonicalFarmPlanResponse;

    const snap = await userRef.where('planId', '==', planIdOrVersion).limit(1).get();
    return snap.empty ? null : (snap.docs[0].data() as CanonicalFarmPlanResponse);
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
    const userRef = this.db.collection('users').doc(params.uid);
    const scopedId = buildScopedIdempotencyDocId(params.uid, params.endpoint, params.idempotencyKey);
    const idemRef = userRef.collection('idempotencyRecords').doc(scopedId);
    const metaRef = userRef.collection('planMeta').doc('current');

    return this.db.runTransaction(async tx => {
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        const rec = idemSnap.data()!;
        if (rec.payloadHash !== params.payloadHash) {
          throw new Error(
            'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH: Idempotency-Key was reused with a different request payload.'
          );
        }
        return {
          replayed: true,
          statusCode: rec.statusCode || 200,
          responseBody: rec.responseBody as T,
          planVersion: rec.createdPlanVersion || 1
        };
      }

      const metaSnap = await tx.get(metaRef);
      const currentState = metaSnap.exists ? (metaSnap.data() as StoredPlanMeta) : null;
      const currentVersion = currentState?.latestVersion ?? 0;

      if (
        params.expectedPlanVersion !== undefined &&
        params.expectedPlanVersion !== null &&
        params.expectedPlanVersion !== currentVersion
      ) {
        throw new Error(
          `VERSION_CONFLICT: expectedPlanVersion=${params.expectedPlanVersion}, latestVersion=${currentVersion}`
        );
      }

      const nextVersion = currentVersion + 1;
      const { requestState, planResponse, responseBody, statusCode = 200 } = await params.mutator(
        currentState,
        nextVersion
      );

      const cleanReq = sanitizeForFirestorePersistence(requestState);
      const cleanPlan = sanitizeForFirestorePersistence({
        ...planResponse,
        persistenceStatus: 'AUTHORITATIVE_SYNCED' as const
      });
      const cleanResp = sanitizeForFirestorePersistence(responseBody);

      const versionRef = userRef.collection('planVersions').doc(String(nextVersion));
      tx.set(versionRef, cleanPlan, { merge: false });
      tx.set(
        metaRef,
        {
          activePlanId: cleanPlan.planId,
          latestVersion: nextVersion,
          requestState: cleanReq,
          latestResponse: cleanPlan,
          updatedAt: new Date().toISOString()
        },
        { merge: false }
      );
      tx.set(
        idemRef,
        {
          idempotencyKey: params.idempotencyKey,
          endpoint: params.endpoint,
          payloadHash: params.payloadHash,
          statusCode,
          responseBody: cleanResp,
          createdPlanVersion: nextVersion,
          createdAt: new Date().toISOString()
        },
        { merge: false }
      );

      // Sync normalized authoritative subcollections cleanly within same transaction
      for (const cycle of cleanPlan.cropCycleProfitability.cycles) {
        tx.set(userRef.collection('cropCycles').doc(cycle.cropCycleId), cycle, { merge: true });
      }
      for (const item of cleanPlan.inputInventorySummary.items) {
        for (const batch of item.batches) {
          tx.set(userRef.collection('inputBatches').doc(batch.batchLotId), batch, { merge: true });
        }
      }
      for (const lot of cleanPlan.harvestedProduceSummary.batches) {
        tx.set(userRef.collection('harvestedLots').doc(lot.batchId), lot, { merge: true });
      }

      return {
        replayed: false,
        statusCode,
        responseBody: cleanResp as T,
        planVersion: nextVersion
      };
    });
  }

  async saveDiagnosis(uid: string, record: any): Promise<void> {
    const clean = sanitizeForFirestorePersistence(record);
    await this.db
      .collection('users')
      .doc(uid)
      .collection('diagnoses')
      .doc(record.diagnosisId)
      .set(clean, { merge: false });
  }

  async getDiagnosis(uid: string, diagnosisId: string): Promise<any | null> {
    const snap = await this.db
      .collection('users')
      .doc(uid)
      .collection('diagnoses')
      .doc(diagnosisId)
      .get();
    if (!snap.exists) return null;
    const data = snap.data()!;
    if (data.farmerUid && data.farmerUid !== uid) {
      throw new Error('FORBIDDEN_CROSS_USER_DIAGNOSIS');
    }
    return data;
  }

  async listDiagnoses(uid: string, limitCount = 50): Promise<any[]> {
    const snap = await this.db
      .collection('users')
      .doc(uid)
      .collection('diagnoses')
      .orderBy('createdAt', 'desc')
      .limit(limitCount)
      .get();
    return snap.docs.map(d => d.data());
  }

  async saveFollowUp(uid: string, priorDiagnosisId: string, followUp: any): Promise<void> {
    const parent = await this.getDiagnosis(uid, priorDiagnosisId);
    if (!parent) throw new Error(`PRIOR_DIAGNOSIS_NOT_FOUND:${priorDiagnosisId}`);
    const clean = sanitizeForFirestorePersistence(followUp);
    await this.db
      .collection('users')
      .doc(uid)
      .collection('diagnoses')
      .doc(priorDiagnosisId)
      .collection('followUps')
      .doc(followUp.followUpId)
      .set(clean);
  }

  async listFollowUps(uid: string, priorDiagnosisId: string): Promise<any[]> {
    const snap = await this.db
      .collection('users')
      .doc(uid)
      .collection('diagnoses')
      .doc(priorDiagnosisId)
      .collection('followUps')
      .orderBy('createdAt', 'desc')
      .get();
    return snap.docs.map(d => d.data());
  }

  async saveExpertCase(record: ExpertCaseRecord): Promise<void> {
    await this.db.collection('expertCases').doc(record.id).set(sanitizeForFirestorePersistence(record));
  }

  async getExpertCase(caseId: string): Promise<ExpertCaseRecord | null> {
    const snap = await this.db.collection('expertCases').doc(caseId).get();
    return snap.exists ? (snap.data() as ExpertCaseRecord) : null;
  }

  async listExpertCases(actor: VerifiedActor): Promise<ExpertCaseRecord[]> {
    if (actor.permissions.has('EXPERT_REVIEW') || actor.permissions.has('ADMIN')) {
      const snap = await this.db.collection('expertCases').orderBy('submittedAt', 'desc').limit(50).get();
      return snap.docs.map(d => d.data() as ExpertCaseRecord);
    }
    const snap = await this.db
      .collection('expertCases')
      .where('farmerUid', '==', actor.uid)
      .limit(50)
      .get();
    return snap.docs.map(d => d.data() as ExpertCaseRecord);
  }

  async updateExpertCaseVerdict(
    caseId: string,
    status: 'verified' | 'rejected',
    verdict: NonNullable<ExpertCaseRecord['verdict']>,
    actor: VerifiedActor
  ): Promise<ExpertCaseRecord> {
    if (!actor.permissions.has('EXPERT_REVIEW') && !actor.permissions.has('ADMIN')) {
      throw new Error('FORBIDDEN_EXPERT_ROLE');
    }
    const ref = this.db.collection('expertCases').doc(caseId);
    const snap = await ref.get();
    if (!snap.exists) throw new Error(`CASE_NOT_FOUND:${caseId}`);
    const before = snap.data() as ExpertCaseRecord;
    const updated: ExpertCaseRecord = { ...before, status, verdict };
    await ref.update({ status, verdict });
    await this.writeAuditLog({
      actorUid: actor.uid,
      actorRole: actor.role,
      action: `EXPERT_VERDICT_${verdict.action}`,
      targetCollection: 'expertCases',
      targetId: caseId,
      before,
      after: updated
    });
    return updated;
  }

  async getIdempotentResponse(uid: string, key: string): Promise<any | null> {
    const docId = `${uid}_${key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}`;
    const snap = await this.db.collection('idempotencyKeys').doc(docId).get();
    return snap.exists ? snap.data()?.response || null : null;
  }

  async setIdempotentResponse(uid: string, key: string, response: any): Promise<void> {
    const docId = `${uid}_${key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}`;
    await this.db.collection('idempotencyKeys').doc(docId).set({
      uid,
      key,
      response: sanitizeForFirestorePersistence(response),
      createdAt: new Date().toISOString()
    });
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
    await this.db.collection('auditLogs').add({
      ...sanitizeForFirestorePersistence(entry),
      timestamp: new Date().toISOString()
    });
  }

  async deleteUserDiagnoses(uid: string): Promise<number> {
    const snap = await this.db.collection('users').doc(uid).collection('diagnoses').get();
    let batch = this.db.batch();
    let ops = 0;
    for (const d of snap.docs) {
      const fuSnap = await d.ref.collection('followUps').get();
      for (const fu of fuSnap.docs) {
        batch.delete(fu.ref);
        ops++;
        if (ops >= 400) {
          await batch.commit();
          batch = this.db.batch();
          ops = 0;
        }
      }
      batch.delete(d.ref);
      ops++;
      if (ops >= 400) {
        await batch.commit();
        batch = this.db.batch();
        ops = 0;
      }
    }
    if (ops > 0) await batch.commit();
    return snap.size;
  }

  async mirrorCommittedPlanMutation<T extends { planId?: string; planVersion?: number }>(params: {
    uid: string;
    endpoint: string;
    idempotencyKey: string;
    payloadHash: string;
    statusCode: number;
    planVersion: number;
    requestState: CanonicalFarmPlanRequest;
    planResponse: CanonicalFarmPlanResponse;
    responseBody: T;
  }): Promise<void> {
    const userRef = this.db.collection('users').doc(params.uid);
    const scopedId = buildScopedIdempotencyDocId(params.uid, params.endpoint, params.idempotencyKey);
    const cleanReq = sanitizeForFirestorePersistence(params.requestState);
    const cleanPlan = sanitizeForFirestorePersistence({
      ...params.planResponse,
      persistenceStatus: 'AUTHORITATIVE_SYNCED' as const
    });
    const cleanResp = sanitizeForFirestorePersistence(params.responseBody);
    const now = new Date().toISOString();

    const batch = this.db.batch();
    batch.set(userRef.collection('planVersions').doc(String(params.planVersion)), cleanPlan, { merge: false });
    batch.set(
      userRef.collection('planMeta').doc('current'),
      {
        activePlanId: cleanPlan.planId,
        latestVersion: params.planVersion,
        requestState: cleanReq,
        latestResponse: cleanPlan,
        updatedAt: now
      },
      { merge: false }
    );
    batch.set(
      userRef.collection('idempotencyRecords').doc(scopedId),
      {
        idempotencyKey: params.idempotencyKey,
        endpoint: params.endpoint,
        payloadHash: params.payloadHash,
        statusCode: params.statusCode,
        responseBody: cleanResp,
        createdPlanVersion: params.planVersion,
        createdAt: now
      },
      { merge: false }
    );
    for (const cycle of cleanPlan.cropCycleProfitability?.cycles || []) {
      batch.set(userRef.collection('cropCycles').doc(cycle.cropCycleId), cycle, { merge: true });
    }
    for (const item of cleanPlan.inputInventorySummary?.items || []) {
      for (const b of item.batches || []) {
        batch.set(userRef.collection('inputBatches').doc(b.batchLotId), b, { merge: true });
      }
    }
    for (const lot of cleanPlan.harvestedProduceSummary?.batches || []) {
      batch.set(userRef.collection('harvestedLots').doc(lot.batchId), lot, { merge: true });
    }
    await batch.commit();
  }

  async upsertUserProfile(uid: string, profile: Partial<UserProfileRecord>): Promise<void> {
    const now = new Date().toISOString();
    const ref = this.db.collection('users').doc(uid);
    const clean = sanitizeForFirestorePersistence({
      ...profile,
      uid,
      updatedAt: now,
      lastSeenAt: profile.lastSeenAt || now
    });
    await ref.set(clean, { merge: true });
  }

  async getUserProfile(uid: string): Promise<UserProfileRecord | null> {
    const snap = await this.db.collection('users').doc(uid).get();
    return snap.exists ? (snap.data() as UserProfileRecord) : null;
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    const clean = sanitizeForFirestorePersistence({
      ...alert,
      createdAt: alert.createdAt || new Date().toISOString()
    });
    await this.db
      .collection('alerts')
      .doc(alert.district.toLowerCase())
      .collection('items')
      .doc(alert.id)
      .set(clean, { merge: true });
  }

  async listAlerts(district: string): Promise<AlertRecord[]> {
    const key = district.trim().toLowerCase();
    const snap = await this.db
      .collection('alerts')
      .doc(key)
      .collection('items')
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();
    if (!snap.empty) {
      return snap.docs.map(d => d.data() as AlertRecord);
    }
    // Check original-case doc ID as fallback
    if (key !== district.trim()) {
      const altSnap = await this.db
        .collection('alerts')
        .doc(district.trim())
        .collection('items')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
      return altSnap.docs.map(d => d.data() as AlertRecord);
    }
    return [];
  }

  async getMandiLatest(): Promise<MandiSnapshotPayload | null> {
    const [latestSnap, metaSnap, logsSnap, marketsSnap] = await Promise.all([
      this.db.collection('mandi_latest').get(),
      this.db.collection('mandi_meta').doc('status').get(),
      this.db.collection('mandi_meta').doc('status').collection('log').orderBy('time', 'desc').limit(20).get(),
      this.db.collection('mandi_markets').get()
    ]);

    if (latestSnap.empty && !metaSnap.exists) {
      return null;
    }

    const latest: Record<string, any> = {};
    latestSnap.docs.forEach(d => {
      latest[d.id] = d.data();
    });
    const markets: Record<string, any> = {};
    marketsSnap.docs.forEach(d => {
      markets[d.id] = d.data();
    });

    return {
      latest,
      meta: metaSnap.exists ? metaSnap.data() : null,
      logs: logsSnap.docs.map(d => d.data()),
      markets
    };
  }

  async listMandiPrices(filter: MandiPriceQueryFilter = {}): Promise<any[]> {
    const limitCount = Math.min(Math.max(filter.limit ?? 500, 1), 2000);
    let q: FirebaseFirestore.Query = this.db.collection('mandi_prices');
    if (filter.marketId) {
      q = q.where('marketId', '==', filter.marketId);
    }
    if (filter.commodityId) {
      q = q.where('commodityId', '==', filter.commodityId);
    }
    const snap = await q.limit(limitCount).get();
    let rows = snap.docs.map(d => d.data());
    if (filter.startDate) {
      rows = rows.filter(r => String(r.date || '') >= filter.startDate!);
    }
    if (filter.endDate) {
      rows = rows.filter(r => String(r.date || '') <= filter.endDate!);
    }
    rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    return rows;
  }

  async recordApiStats(snapshot: ApiStatsSnapshot): Promise<void> {
    const id = snapshot.id || `stats_${Date.now()}`;
    const clean = sanitizeForFirestorePersistence({
      ...snapshot,
      id,
      timestamp: snapshot.timestamp || new Date().toISOString()
    });
    await this.db.collection('apiStats').doc(id).set(clean, { merge: true });
  }

  async exportUserData(uid: string): Promise<Record<string, any>> {
    const userRef = this.db.collection('users').doc(uid);
    const [
      profileSnap,
      activitiesSnap,
      plansSnap,
      alertStateSnap,
      diagnosesSnap,
      planMetaSnap,
      planVersionsSnap,
      planActualsSnap,
      cropCyclesSnap,
      inputBatchesSnap,
      harvestedLotsSnap,
      planIdemSnap,
      globalIdemSnap
    ] = await Promise.all([
      userRef.get(),
      userRef.collection('activities').get(),
      userRef.collection('plans').get(),
      userRef.collection('alertState').get(),
      userRef.collection('diagnoses').get(),
      userRef.collection('planMeta').doc('current').get(),
      userRef.collection('planVersions').orderBy('planVersion', 'desc').get(),
      userRef.collection('planActuals').get(),
      userRef.collection('cropCycles').get(),
      userRef.collection('inputBatches').get(),
      userRef.collection('harvestedLots').get(),
      userRef.collection('idempotencyRecords').get(),
      this.db.collection('idempotencyKeys').where('uid', '==', uid).get()
    ]);

    const followUps: any[] = [];
    for (const d of diagnosesSnap.docs) {
      const fuSnap = await d.ref.collection('followUps').get();
      fuSnap.docs.forEach(fu => followUps.push(fu.data()));
    }

    return {
      profile: profileSnap.exists ? profileSnap.data() : null,
      activities: activitiesSnap.docs.map(d => d.data()),
      plans: plansSnap.docs.map(d => d.data()),
      alertStates: alertStateSnap.docs.map(d => d.data()),
      diagnoses: diagnosesSnap.docs.map(d => d.data()),
      followUps,
      planMeta: planMetaSnap.exists ? planMetaSnap.data() : null,
      planVersions: planVersionsSnap.docs.map(d => d.data()),
      planActuals: planActualsSnap.docs.map(d => d.data()),
      cropCycles: cropCyclesSnap.docs.map(d => d.data()),
      inputBatches: inputBatchesSnap.docs.map(d => d.data()),
      harvestedLots: harvestedLotsSnap.docs.map(d => d.data()),
      planIdempotencyRecords: planIdemSnap.docs.map(d => d.data()),
      idempotencyKeys: globalIdemSnap.docs.map(d => d.data())
    };
  }

  private async deleteCollectionDocs(colRef: FirebaseFirestore.CollectionReference): Promise<number> {
    const snap = await colRef.get();
    if (snap.empty) return 0;
    let batch = this.db.batch();
    let ops = 0;
    for (const d of snap.docs) {
      batch.delete(d.ref);
      ops++;
      if (ops >= 400) {
        await batch.commit();
        batch = this.db.batch();
        ops = 0;
      }
    }
    if (ops > 0) await batch.commit();
    return snap.size;
  }

  async deleteAllUserData(uid: string): Promise<Record<string, number>> {
    const userRef = this.db.collection('users').doc(uid);
    const diagnoses = await this.deleteUserDiagnoses(uid);
    const [
      activities,
      plans,
      alertStates,
      planMeta,
      planVersions,
      planActuals,
      cropCycles,
      inputBatches,
      harvestedLots,
      planIdempotencyRecords,
      idempotencyKeys
    ] = await Promise.all([
      this.deleteCollectionDocs(userRef.collection('activities')),
      this.deleteCollectionDocs(userRef.collection('plans')),
      this.deleteCollectionDocs(userRef.collection('alertState')),
      this.deleteCollectionDocs(userRef.collection('planMeta')),
      this.deleteCollectionDocs(userRef.collection('planVersions')),
      this.deleteCollectionDocs(userRef.collection('planActuals')),
      this.deleteCollectionDocs(userRef.collection('cropCycles')),
      this.deleteCollectionDocs(userRef.collection('inputBatches')),
      this.deleteCollectionDocs(userRef.collection('harvestedLots')),
      this.deleteCollectionDocs(userRef.collection('idempotencyRecords')),
      this.db
        .collection('idempotencyKeys')
        .where('uid', '==', uid)
        .get()
        .then(async snap => {
          if (snap.empty) return 0;
          const b = this.db.batch();
          snap.docs.forEach(d => b.delete(d.ref));
          await b.commit();
          return snap.size;
        })
    ]);

    const userSnap = await userRef.get();
    let users = 0;
    if (userSnap.exists) {
      await userRef.delete();
      users = 1;
    }

    return {
      users,
      activities,
      plans,
      alertStates,
      diagnoses,
      planMeta,
      planVersions,
      planActuals,
      cropCycles,
      inputBatches,
      harvestedLots,
      planIdempotencyRecords,
      idempotencyKeys
    };
  }

  // RegistryStoreAdapter methods for authoritative /treatmentRegistry
  async listTreatments(): Promise<TreatmentRecord[]> {
    const snap = await this.db.collection('treatmentRegistry').get();
    if (snap.empty) {
      const initialAll = { ...SEED_TREATMENTS, ...UNVERIFIED_CANDIDATE_TREATMENTS };
      const batch = this.db.batch();
      for (const rec of Object.values(initialAll)) {
        batch.set(this.db.collection('treatmentRegistry').doc(rec.id), rec);
      }
      batch.set(this.db.collection('reference').doc('metadata'), {
        referenceVersion: REFERENCE_BOOTSTRAP_VERSION,
        updatedAt: new Date().toISOString()
      });
      await batch.commit();
      return Object.values(initialAll);
    }
    return snap.docs.map(d => d.data() as TreatmentRecord);
  }

  async getTreatment(id: string): Promise<TreatmentRecord | null> {
    const snap = await this.db.collection('treatmentRegistry').doc(id).get();
    return snap.exists ? (snap.data() as TreatmentRecord) : null;
  }

  async upsertTreatment(record: TreatmentRecord): Promise<void> {
    await this.db.collection('treatmentRegistry').doc(record.id).set(sanitizeForFirestorePersistence(record));
  }

  async getVersion(): Promise<string> {
    const snap = await this.db.collection('reference').doc('metadata').get();
    return snap.exists ? String(snap.data()?.referenceVersion || REFERENCE_BOOTSTRAP_VERSION) : REFERENCE_BOOTSTRAP_VERSION;
  }

  async bumpVersion(newVersion: string): Promise<void> {
    await this.db.collection('reference').doc('metadata').set(
      {
        referenceVersion: newVersion,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  }
}

export class FirebaseAdminGateway {
  public app: admin.app.App | null;
  public store: PersistenceBackendAdapter;
  public readonly firestoreConfigured: boolean;
  public readonly mongoConfigured: boolean;
  private tokenVerifier: ((token: string) => Promise<admin.auth.DecodedIdToken>) | null = null;
  private appCheckVerifier: ((token: string) => Promise<any>) | null = null;

  constructor(customStore?: PersistenceBackendAdapter) {
    this.app = customStore ? null : initFirebaseAdminApp();
    const dbCfg = resolveDbConfig();
    const hasFirestoreCreds = Boolean(
      this.app &&
        (process.env.FIREBASE_SERVICE_ACCOUNT ||
          (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
          process.env.FIRESTORE_EMULATOR_HOST ||
          process.env.GOOGLE_APPLICATION_CREDENTIALS)
    );
    const hasMongoCreds = Boolean(dbCfg.mongoUri);
    this.firestoreConfigured = hasFirestoreCreds;
    this.mongoConfigured = hasMongoCreds;

    if (customStore) {
      this.store = customStore;
      return;
    }

    const fbStore = hasFirestoreCreds
      ? new FirestoreAuthoritativeStore(
          FIRESTORE_DATABASE_ID ? getFirestore(this.app!, FIRESTORE_DATABASE_ID) : getFirestore(this.app!)
        )
      : null;

    const mongoStore =
      hasMongoCreds && (dbCfg.mode === 'mongo' || dbCfg.mode === 'dual')
        ? new MongoAuthoritativeStore({ uri: dbCfg.mongoUri, dbName: dbCfg.mongoDbName })
        : null;

    if (fbStore && mongoStore) {
      this.store = new DualWriteAuthoritativeStore({
        firebaseStore: fbStore,
        mongoStore,
        mode: dbCfg.mode,
        primaryRead: dbCfg.primaryRead,
        dualWriteStrict: dbCfg.dualWriteStrict
      });
    } else if (dbCfg.mode === 'mongo' && mongoStore) {
      this.store = new DualWriteAuthoritativeStore({
        firebaseStore: null,
        mongoStore,
        mode: 'mongo',
        primaryRead: 'mongo',
        dualWriteStrict: dbCfg.dualWriteStrict
      });
    } else if (fbStore) {
      if ((dbCfg.mode === 'dual' || dbCfg.mode === 'mongo') && !mongoStore) {
        console.warn(
          `[DB CONFIG] DB_MODE=${dbCfg.mode} but MONGODB_URI is empty; running with Firestore only until MONGODB_URI is configured.`
        );
      }
      this.store = fbStore;
    } else if (mongoStore) {
      console.warn(
        `[DB CONFIG] Firestore credentials missing; running with MongoDB (${dbCfg.mongoDbName}).`
      );
      this.store = new DualWriteAuthoritativeStore({
        firebaseStore: null,
        mongoStore,
        mode: 'mongo',
        primaryRead: 'mongo',
        dualWriteStrict: dbCfg.dualWriteStrict
      });
    } else if (isProductionMode()) {
      // Fail-closed safeguard: in production without credentials, never silently write to ephemeral RAM
      throw new Error(
        'PRODUCTION_PERSISTENCE_UNCONFIGURED: Neither Firestore nor MongoDB credentials are configured in production.'
      );
    } else {
      this.store = new InMemoryAuthoritativeStore();
    }
  }

  getDbHealth(): DbHealthReport {
    const cfg = resolveDbConfig();
    const syncHealth =
      this.store instanceof DualWriteAuthoritativeStore ? this.store.getSyncHealth() : null;
    const mongoConnected = isMongoConnected();
    const fbConnected = this.firestoreConfigured && this.app !== null;

    return {
      mode: syncHealth?.mode || cfg.mode,
      primaryRead: syncHealth?.primaryRead || cfg.primaryRead,
      dualWriteStrict: syncHealth?.dualWriteStrict ?? cfg.dualWriteStrict,
      firebase: {
        configured: this.firestoreConfigured,
        connected: fbConnected,
        metrics: syncHealth?.firebase
      },
      mongo: {
        configured: this.mongoConfigured,
        connected: mongoConnected,
        dbName: cfg.mongoDbName,
        transactionsSupported: mongoConnected ? isMongoTransactionSupported() : undefined,
        metrics: syncHealth?.mongo
      }
    };
  }

  setTokenVerifier(fn: (token: string) => Promise<admin.auth.DecodedIdToken>): void {
    this.tokenVerifier = fn;
  }

  setAppCheckVerifier(fn: (token: string) => Promise<any>): void {
    this.appCheckVerifier = fn;
  }

  async verifyBearerToken(
    authHeader: string | undefined,
    appCheckHeader: string | undefined,
    demoRoleHeader: string | undefined
  ): Promise<VerifiedActor> {
    const prod = isProductionMode();
    const requireAuth = prod || process.env.REQUIRE_FIREBASE_AUTH === 'true';

    // 1. Optional App Check verification
    let appCheckVerified = false;
    if (appCheckHeader) {
      try {
        if (this.appCheckVerifier) {
          await this.appCheckVerifier(appCheckHeader);
          appCheckVerified = true;
        } else if (this.app) {
          await admin.appCheck(this.app).verifyToken(appCheckHeader);
          appCheckVerified = true;
        }
      } catch {
        if (process.env.ENFORCE_APP_CHECK === 'true' || prod) {
          throw new Error('INVALID_APP_CHECK_TOKEN');
        }
      }
    } else if (process.env.ENFORCE_APP_CHECK === 'true') {
      throw new Error('MISSING_APP_CHECK_TOKEN');
    }

    // 2. Bearer Firebase ID Token verification
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) throw new Error('MISSING_BEARER_TOKEN');

      if (token.startsWith('demo_') && requireAuth) {
        throw new Error('DEMO_TOKEN_FORBIDDEN_IN_PROD');
      }

      if (this.tokenVerifier) {
        const decoded = await this.tokenVerifier(token);
        const permissions = buildPermissionsFromClaims(decoded);
        return {
          uid: decoded.uid,
          email: decoded.email,
          role: String(decoded.role || 'farmer'),
          permissions,
          authSource: 'firebase_id_token',
          appCheckVerified
        };
      }

      if (this.app && !token.startsWith('demo_')) {
        try {
          const decoded = await admin.auth(this.app).verifyIdToken(token, true);
          const permissions = buildPermissionsFromClaims(decoded);
          return {
            uid: decoded.uid,
            email: decoded.email,
            role: String(decoded.role || 'farmer'),
            permissions,
            authSource: 'firebase_id_token',
            appCheckVerified
          };
        } catch (err: any) {
          if (requireAuth) {
            throw new Error(`INVALID_ID_TOKEN:${err.code || err.message}`);
          }
        }
      }

      if (requireAuth) {
        throw new Error('INVALID_ID_TOKEN');
      }

      const devRole = demoRoleHeader === 'expert' ? 'expert' : 'farmer';
      const perms = new Set<RbacPermission>(['FARMER']);
      if (devRole === 'expert') perms.add('EXPERT_REVIEW');
      return {
        uid: token.length > 20 ? 'dev_' + token.slice(-8) : 'demo_farmer_haveri',
        role: devRole,
        permissions: perms,
        authSource: 'dev_demo_fallback',
        appCheckVerified
      };
    }

    if (requireAuth) {
      throw new Error('UNAUTHORIZED_MISSING_TOKEN');
    }

    const devRole = demoRoleHeader === 'expert' ? 'expert' : 'farmer';
    const perms = new Set<RbacPermission>(['FARMER']);
    if (devRole === 'expert') perms.add('EXPERT_REVIEW');
    return {
      uid: 'demo_farmer_haveri',
      role: devRole,
      permissions: perms,
      authSource: 'dev_demo_fallback',
      appCheckVerified
    };
  }
}

export const firebaseAdmin = new FirebaseAdminGateway();

