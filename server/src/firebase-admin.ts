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
 * Strips raw base64 blobs & forbids BigInt instances defensively before JSON/Firestore serialization.
 */
export function sanitizeForFirestorePersistence(obj: any): any {
  if (typeof obj === 'bigint') {
    throw new Error('RAW_BIGINT_FORBIDDEN_IN_SERIALIZATION: convert to decimal string before persistence');
  }
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeForFirestorePersistence);
  if (typeof obj !== 'object') return obj;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'dataBase64' || k === 'rawImageBase64' || k === 'buffer') continue;
    if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 512) continue;
    if (v !== undefined) {
      out[k] = sanitizeForFirestorePersistence(v);
    }
  }
  return out;
}

export class InMemoryAuthoritativeStore implements PersistenceBackendAdapter {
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
    const batch = this.db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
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
  private tokenVerifier: ((token: string) => Promise<admin.auth.DecodedIdToken>) | null = null;
  private appCheckVerifier: ((token: string) => Promise<any>) | null = null;

  constructor(customStore?: PersistenceBackendAdapter) {
    this.app = customStore ? null : initFirebaseAdminApp();
    if (customStore) {
      this.store = customStore;
    } else if (
      this.app &&
      (process.env.FIREBASE_SERVICE_ACCOUNT ||
        (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
        process.env.FIRESTORE_EMULATOR_HOST ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS)
    ) {
      const db = FIRESTORE_DATABASE_ID ? getFirestore(this.app, FIRESTORE_DATABASE_ID) : getFirestore(this.app);
      this.store = new FirestoreAuthoritativeStore(db);
    } else if (isProductionMode()) {
      // Fail-closed safeguard: in production without credentials, never silently write to ephemeral RAM
      throw new Error('PRODUCTION_PERSISTENCE_UNCONFIGURED: Firestore credentials missing in production.');
    } else {
      this.store = new InMemoryAuthoritativeStore();
    }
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

