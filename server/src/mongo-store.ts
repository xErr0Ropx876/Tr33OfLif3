import crypto from 'crypto';
import type { ClientSession, Db } from 'mongodb';
import type { RegistryStoreAdapter } from './treatment-registry.js';
import type {
  ExpertCaseRecord,
  IdempotentMutationResult,
  PersistenceBackendAdapter,
  PlanVersionSummary,
  StoredPlanMeta,
  VerifiedActor
} from './firebase-admin.js';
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
  connectMongo,
  isMongoTransactionSupported,
  MONGO_COLLECTIONS,
  startMongoSession
} from './mongo-client.js';
import {
  sanitizeForPersistence,
  type AlertRecord,
  type ApiStatsSnapshot,
  type MandiPriceQueryFilter,
  type MandiSnapshotPayload,
  type UserProfileRecord
} from './persistence-utils.js';

function stripMongoId<T>(doc: any): T {
  if (!doc || typeof doc !== 'object') return doc as T;
  const { _id, ...rest } = doc;
  return rest as T;
}

function isStandaloneTransactionError(err: any): boolean {
  const msg = String(err?.message || '');
  return (
    err?.code === 20 ||
    err?.codeName === 'IllegalOperation' ||
    msg.includes('Transaction numbers are only allowed on a replica set') ||
    msg.includes('replica set') ||
    msg.includes('mongos')
  );
}

export interface MongoStoreOptions {
  uri?: string;
  dbName?: string;
  dbProvider?: () => Promise<Db>;
  sessionProvider?: () => Promise<ClientSession | null>;
  supportsTransactions?: () => boolean;
}

export class MongoAuthoritativeStore implements PersistenceBackendAdapter, RegistryStoreAdapter {
  private readonly uri?: string;
  private readonly dbName?: string;
  private readonly dbProvider?: () => Promise<Db>;
  private readonly sessionProvider?: () => Promise<ClientSession | null>;
  private readonly supportsTransactionsFn?: () => boolean;
  private uidLocks = new Map<string, Promise<void>>();

  constructor(options: MongoStoreOptions = {}) {
    this.uri = options.uri;
    this.dbName = options.dbName;
    this.dbProvider = options.dbProvider;
    this.sessionProvider = options.sessionProvider;
    this.supportsTransactionsFn = options.supportsTransactions;
  }

  private async getDb(): Promise<Db> {
    if (this.dbProvider) return this.dbProvider();
    return connectMongo(this.uri, this.dbName);
  }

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

  // -------------------------------------------------------------
  // Users, Alerts, Mandi & Telemetry Helpers
  // -------------------------------------------------------------

  async upsertUserProfile(uid: string, profile: Partial<UserProfileRecord>): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const clean = sanitizeForPersistence({
      ...profile,
      uid,
      updatedAt: now,
      lastSeenAt: profile.lastSeenAt || now
    });
    await db.collection<any>(MONGO_COLLECTIONS.users).updateOne(
      { _id: uid },
      {
        $set: clean,
        $setOnInsert: { createdAt: profile.createdAt || now }
      },
      { upsert: true }
    );
  }

  async getUserProfile(uid: string): Promise<UserProfileRecord | null> {
    const db = await this.getDb();
    const doc = await db.collection<any>(MONGO_COLLECTIONS.users).findOne({ _id: uid });
    return doc ? stripMongoId<UserProfileRecord>(doc) : null;
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    const db = await this.getDb();
    const clean = sanitizeForPersistence({
      ...alert,
      createdAt: alert.createdAt || new Date().toISOString()
    });
    await db
      .collection<any>(MONGO_COLLECTIONS.alerts)
      .updateOne({ _id: alert.id }, { $set: clean }, { upsert: true });
  }

  async listAlerts(district: string): Promise<AlertRecord[]> {
    const db = await this.getDb();
    const escaped = district.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const docs = await db
      .collection<any>(MONGO_COLLECTIONS.alerts)
      .find({ district: { $regex: new RegExp(`^${escaped}$`, 'i') } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    return docs.map(d => stripMongoId<AlertRecord>(d));
  }

  async getMandiLatest(): Promise<MandiSnapshotPayload | null> {
    const db = await this.getDb();
    const [latestDocs, metaDoc, logDocs, marketDocs] = await Promise.all([
      db
        .collection<any>(MONGO_COLLECTIONS.mandiLatest)
        .find({})
        .sort({ commodityId: 1, marketId: 1 })
        .toArray(),
      db.collection<any>(MONGO_COLLECTIONS.mandiMeta).findOne({ _id: 'status' }),
      db
        .collection<any>(MONGO_COLLECTIONS.mandiMetaLogs)
        .find({})
        .sort({ time: -1 })
        .limit(20)
        .toArray(),
      db.collection<any>(MONGO_COLLECTIONS.mandiMarkets).find({}).toArray()
    ]);

    if (latestDocs.length === 0 && !metaDoc) {
      return null;
    }

    const latest: Record<string, any> = {};
    for (const d of latestDocs) {
      const clean = stripMongoId<any>(d);
      const id = clean.docId || String(d._id);
      latest[id] = clean;
    }

    const markets: Record<string, any> = {};
    for (const m of marketDocs) {
      const clean = stripMongoId<any>(m);
      markets[clean.marketId || String(m._id)] = clean;
    }

    return {
      latest,
      meta: metaDoc ? stripMongoId(metaDoc) : null,
      logs: logDocs.map(l => stripMongoId(l)),
      markets
    };
  }

  async listMandiPrices(filter: MandiPriceQueryFilter = {}): Promise<any[]> {
    const db = await this.getDb();
    const query: Record<string, any> = {};
    if (filter.marketId) {
      query.marketId = filter.marketId;
    }
    if (filter.commodityId) {
      query.commodityId = filter.commodityId;
    }
    if (filter.startDate || filter.endDate) {
      query.date = {};
      if (filter.startDate) query.date.$gte = filter.startDate;
      if (filter.endDate) query.date.$lte = filter.endDate;
    }
    const limitCount = Math.min(Math.max(filter.limit ?? 500, 1), 2000);
    const docs = await db
      .collection<any>(MONGO_COLLECTIONS.mandiPrices)
      .find(query)
      .sort({ date: -1 })
      .limit(limitCount)
      .toArray();
    return docs.map(d => stripMongoId(d));
  }

  async recordApiStats(snapshot: ApiStatsSnapshot): Promise<void> {
    const db = await this.getDb();
    const id = snapshot.id || `stats_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    const clean = sanitizeForPersistence({
      ...snapshot,
      id,
      timestamp: snapshot.timestamp || new Date().toISOString()
    });
    await db.collection<any>(MONGO_COLLECTIONS.apiStats).insertOne({ _id: id, ...clean });
  }

  // -------------------------------------------------------------
  // Canonical 12-Month Farm Plan Transactional Persistence
  // -------------------------------------------------------------

  async getCurrentPlanState(uid: string): Promise<StoredPlanMeta | null> {
    const db = await this.getDb();
    const doc = await db.collection<any>(MONGO_COLLECTIONS.planMeta).findOne({ _id: uid });
    return doc ? stripMongoId<StoredPlanMeta>(doc) : null;
  }

  async listPlanHistory(uid: string, limitCount = 20): Promise<PlanVersionSummary[]> {
    const db = await this.getDb();
    const docs = await db
      .collection<any>(MONGO_COLLECTIONS.planVersions)
      .find({ uid })
      .sort({ planVersion: -1 })
      .limit(limitCount)
      .toArray();
    return docs.map(d => {
      const v = stripMongoId<CanonicalFarmPlanResponse>(d);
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
    const db = await this.getDb();
    const col = db.collection<any>(MONGO_COLLECTIONS.planVersions);
    const asNum = Number(planIdOrVersion);
    if (Number.isInteger(asNum) && asNum > 0) {
      const byVer = await col.findOne({ uid, planVersion: asNum });
      if (byVer) return stripMongoId<CanonicalFarmPlanResponse>(byVer);
    }
    const byPlanId = await col.findOne({ uid, planId: planIdOrVersion }, { sort: { planVersion: -1 } });
    return byPlanId ? stripMongoId<CanonicalFarmPlanResponse>(byPlanId) : null;
  }

  private async runPlanMutationCore<T extends { planId?: string; planVersion?: number }>(
    db: Db,
    session: ClientSession | undefined,
    params: {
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
    }
  ): Promise<IdempotentMutationResult<T>> {
    const opts = session ? { session } : {};
    const scopedId = buildScopedIdempotencyDocId(params.uid, params.endpoint, params.idempotencyKey);
    const idemCol = db.collection<any>(MONGO_COLLECTIONS.planIdempotencyRecords);
    const metaCol = db.collection<any>(MONGO_COLLECTIONS.planMeta);
    const verCol = db.collection<any>(MONGO_COLLECTIONS.planVersions);

    const existingIdem = await idemCol.findOne({ uid: params.uid, scopedId }, opts);
    if (existingIdem) {
      if (existingIdem.payloadHash !== params.payloadHash) {
        throw new Error(
          'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH: Idempotency-Key was reused with a different request payload.'
        );
      }
      return {
        replayed: true,
        statusCode: existingIdem.statusCode || 200,
        responseBody: existingIdem.responseBody as T,
        planVersion: existingIdem.createdPlanVersion || 1
      };
    }

    const metaDoc = await metaCol.findOne({ _id: params.uid }, opts);
    const currentState = metaDoc ? stripMongoId<StoredPlanMeta>(metaDoc) : null;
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

    const cleanReq = sanitizeForPersistence(requestState);
    const cleanPlan = sanitizeForPersistence({
      ...planResponse,
      uid: params.uid,
      persistenceStatus: 'AUTHORITATIVE_SYNCED' as const
    });
    const cleanResp = sanitizeForPersistence(responseBody);
    const now = new Date().toISOString();

    await verCol.updateOne(
      { uid: params.uid, planVersion: nextVersion },
      { $set: { ...cleanPlan, uid: params.uid } },
      { ...opts, upsert: true }
    );

    await metaCol.updateOne(
      { _id: params.uid },
      {
        $set: {
          uid: params.uid,
          activePlanId: cleanPlan.planId,
          latestVersion: nextVersion,
          requestState: cleanReq,
          latestResponse: cleanPlan,
          updatedAt: now
        }
      },
      { ...opts, upsert: true }
    );

    await idemCol.updateOne(
      { uid: params.uid, scopedId },
      {
        $set: {
          uid: params.uid,
          scopedId,
          idempotencyKey: params.idempotencyKey,
          endpoint: params.endpoint,
          payloadHash: params.payloadHash,
          statusCode,
          responseBody: cleanResp,
          createdPlanVersion: nextVersion,
          createdAt: now
        }
      },
      { ...opts, upsert: true }
    );

    // Sync normalized authoritative collections within same transaction/lock
    const cyclesCol = db.collection<any>(MONGO_COLLECTIONS.cropCycles);
    for (const cycle of cleanPlan.cropCycleProfitability?.cycles || []) {
      await cyclesCol.updateOne(
        { uid: params.uid, cropCycleId: cycle.cropCycleId },
        { $set: { ...cycle, uid: params.uid } },
        { ...opts, upsert: true }
      );
    }

    const batchesCol = db.collection<any>(MONGO_COLLECTIONS.inputBatches);
    for (const item of cleanPlan.inputInventorySummary?.items || []) {
      for (const batch of item.batches || []) {
        await batchesCol.updateOne(
          { uid: params.uid, batchLotId: batch.batchLotId },
          { $set: { ...batch, uid: params.uid } },
          { ...opts, upsert: true }
        );
      }
    }

    const lotsCol = db.collection<any>(MONGO_COLLECTIONS.harvestedLots);
    for (const lot of cleanPlan.harvestedProduceSummary?.batches || []) {
      await lotsCol.updateOne(
        { uid: params.uid, batchId: lot.batchId },
        { $set: { ...lot, uid: params.uid } },
        { ...opts, upsert: true }
      );
    }

    if (Array.isArray(cleanReq.actuals) && cleanReq.actuals.length > 0) {
      const actualsCol = db.collection<any>(MONGO_COLLECTIONS.planActuals);
      for (const act of cleanReq.actuals) {
        const actId = act.actualId || `actual_${crypto.randomUUID()}`;
        await actualsCol.updateOne(
          { uid: params.uid, actualId: actId },
          { $set: { ...act, actualId: actId, uid: params.uid, createdAt: act.actualDate || now } },
          { ...opts, upsert: true }
        );
      }
    }

    return {
      replayed: false,
      statusCode,
      responseBody: cleanResp as T,
      planVersion: nextVersion
    };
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
    const db = await this.getDb();
    const canTx = this.supportsTransactionsFn
      ? this.supportsTransactionsFn()
      : isMongoTransactionSupported();

    if (canTx) {
      const session = this.sessionProvider ? await this.sessionProvider() : await startMongoSession();
      if (session) {
        try {
          let result!: IdempotentMutationResult<T>;
          await session.withTransaction(async () => {
            result = await this.runPlanMutationCore(db, session, params);
          });
          return result;
        } catch (err: any) {
          if (!isStandaloneTransactionError(err)) {
            throw err;
          }
          // Fall through cleanly to per-UID lock on standalone local mongod
        } finally {
          await session.endSession();
        }
      }
    }

    return this.withUidLock(params.uid, () => this.runPlanMutationCore(db, undefined, params));
  }

  /**
   * Mirrors an already-committed primary plan mutation into MongoDB without re-running the mutator.
   */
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
    const db = await this.getDb();
    const scopedId = buildScopedIdempotencyDocId(params.uid, params.endpoint, params.idempotencyKey);
    const cleanReq = sanitizeForPersistence(params.requestState);
    const cleanPlan = sanitizeForPersistence({
      ...params.planResponse,
      uid: params.uid,
      persistenceStatus: 'AUTHORITATIVE_SYNCED' as const
    });
    const cleanResp = sanitizeForPersistence(params.responseBody);
    const now = new Date().toISOString();

    await this.withUidLock(params.uid, async () => {
      await db.collection<any>(MONGO_COLLECTIONS.planVersions).updateOne(
        { uid: params.uid, planVersion: params.planVersion },
        { $set: { ...cleanPlan, uid: params.uid } },
        { upsert: true }
      );
      await db.collection<any>(MONGO_COLLECTIONS.planMeta).updateOne(
        { _id: params.uid },
        {
          $set: {
            uid: params.uid,
            activePlanId: cleanPlan.planId,
            latestVersion: params.planVersion,
            requestState: cleanReq,
            latestResponse: cleanPlan,
            updatedAt: now
          }
        },
        { upsert: true }
      );
      await db.collection<any>(MONGO_COLLECTIONS.planIdempotencyRecords).updateOne(
        { uid: params.uid, scopedId },
        {
          $set: {
            uid: params.uid,
            scopedId,
            idempotencyKey: params.idempotencyKey,
            endpoint: params.endpoint,
            payloadHash: params.payloadHash,
            statusCode: params.statusCode,
            responseBody: cleanResp,
            createdPlanVersion: params.planVersion,
            createdAt: now
          }
        },
        { upsert: true }
      );

      for (const cycle of cleanPlan.cropCycleProfitability?.cycles || []) {
        await db.collection<any>(MONGO_COLLECTIONS.cropCycles).updateOne(
          { uid: params.uid, cropCycleId: cycle.cropCycleId },
          { $set: { ...cycle, uid: params.uid } },
          { upsert: true }
        );
      }
      for (const item of cleanPlan.inputInventorySummary?.items || []) {
        for (const batch of item.batches || []) {
          await db.collection<any>(MONGO_COLLECTIONS.inputBatches).updateOne(
            { uid: params.uid, batchLotId: batch.batchLotId },
            { $set: { ...batch, uid: params.uid } },
            { upsert: true }
          );
        }
      }
      for (const lot of cleanPlan.harvestedProduceSummary?.batches || []) {
        await db.collection<any>(MONGO_COLLECTIONS.harvestedLots).updateOne(
          { uid: params.uid, batchId: lot.batchId },
          { $set: { ...lot, uid: params.uid } },
          { upsert: true }
        );
      }
      if (Array.isArray(cleanReq.actuals) && cleanReq.actuals.length > 0) {
        for (const act of cleanReq.actuals) {
          const actId = act.actualId || `actual_${crypto.randomUUID()}`;
          await db.collection<any>(MONGO_COLLECTIONS.planActuals).updateOne(
            { uid: params.uid, actualId: actId },
            { $set: { ...act, actualId: actId, uid: params.uid, createdAt: act.actualDate || now } },
            { upsert: true }
          );
        }
      }
    });
  }

  // -------------------------------------------------------------
  // Diagnosis & Follow-Up Methods
  // -------------------------------------------------------------

  async saveDiagnosis(uid: string, record: any): Promise<void> {
    const db = await this.getDb();
    const clean = sanitizeForPersistence({ ...record, farmerUid: record.farmerUid || uid });
    await db
      .collection<any>(MONGO_COLLECTIONS.diagnoses)
      .updateOne({ _id: clean.diagnosisId }, { $set: clean }, { upsert: true });
  }

  async getDiagnosis(uid: string, diagnosisId: string): Promise<any | null> {
    const db = await this.getDb();
    const doc = await db.collection<any>(MONGO_COLLECTIONS.diagnoses).findOne({ _id: diagnosisId });
    if (!doc) return null;
    if (doc.farmerUid && doc.farmerUid !== uid) {
      throw new Error('FORBIDDEN_CROSS_USER_DIAGNOSIS');
    }
    return stripMongoId(doc);
  }

  async listDiagnoses(uid: string, limitCount = 50): Promise<any[]> {
    const db = await this.getDb();
    const docs = await db
      .collection<any>(MONGO_COLLECTIONS.diagnoses)
      .find({ farmerUid: uid })
      .sort({ createdAt: -1 })
      .limit(limitCount)
      .toArray();
    return docs.map(d => stripMongoId(d));
  }

  async saveFollowUp(uid: string, priorDiagnosisId: string, followUp: any): Promise<void> {
    const parent = await this.getDiagnosis(uid, priorDiagnosisId);
    if (!parent) throw new Error(`PRIOR_DIAGNOSIS_NOT_FOUND:${priorDiagnosisId}`);
    const db = await this.getDb();
    const clean = sanitizeForPersistence({
      ...followUp,
      farmerUid: uid,
      priorDiagnosisId
    });
    await db
      .collection<any>(MONGO_COLLECTIONS.diagnosisFollowUps)
      .updateOne({ _id: clean.followUpId }, { $set: clean }, { upsert: true });
  }

  async listFollowUps(uid: string, priorDiagnosisId: string): Promise<any[]> {
    const db = await this.getDb();
    const docs = await db
      .collection<any>(MONGO_COLLECTIONS.diagnosisFollowUps)
      .find({ farmerUid: uid, priorDiagnosisId })
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map(d => stripMongoId(d));
  }

  // -------------------------------------------------------------
  // Expert Cases & Governance
  // -------------------------------------------------------------

  async saveExpertCase(record: ExpertCaseRecord): Promise<void> {
    const db = await this.getDb();
    const clean = sanitizeForPersistence(record);
    await db
      .collection<any>(MONGO_COLLECTIONS.expertCases)
      .updateOne({ _id: record.id }, { $set: clean }, { upsert: true });
  }

  async getExpertCase(caseId: string): Promise<ExpertCaseRecord | null> {
    const db = await this.getDb();
    const doc = await db.collection<any>(MONGO_COLLECTIONS.expertCases).findOne({ _id: caseId });
    return doc ? stripMongoId<ExpertCaseRecord>(doc) : null;
  }

  async listExpertCases(actor: VerifiedActor): Promise<ExpertCaseRecord[]> {
    const db = await this.getDb();
    const col = db.collection<any>(MONGO_COLLECTIONS.expertCases);
    if (actor.permissions.has('EXPERT_REVIEW') || actor.permissions.has('ADMIN')) {
      const docs = await col.find({}).sort({ submittedAt: -1 }).limit(50).toArray();
      return docs.map(d => stripMongoId<ExpertCaseRecord>(d));
    }
    const docs = await col
      .find({ farmerUid: actor.uid })
      .sort({ submittedAt: -1 })
      .limit(50)
      .toArray();
    return docs.map(d => stripMongoId<ExpertCaseRecord>(d));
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
    const db = await this.getDb();
    const col = db.collection<any>(MONGO_COLLECTIONS.expertCases);
    const existing = await col.findOne({ _id: caseId });
    if (!existing) throw new Error(`CASE_NOT_FOUND:${caseId}`);
    const before = stripMongoId<ExpertCaseRecord>(existing);
    const updated: ExpertCaseRecord = { ...before, status, verdict };
    await col.updateOne({ _id: caseId }, { $set: sanitizeForPersistence({ status, verdict }) });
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
    const db = await this.getDb();
    const docId = `${uid}_${key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}`;
    const doc = await db.collection<any>(MONGO_COLLECTIONS.idempotencyKeys).findOne({ _id: docId });
    return doc ? doc.response ?? null : null;
  }

  async setIdempotentResponse(uid: string, key: string, response: any): Promise<void> {
    const db = await this.getDb();
    const docId = `${uid}_${key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}`;
    await db.collection<any>(MONGO_COLLECTIONS.idempotencyKeys).updateOne(
      { _id: docId },
      {
        $set: {
          uid,
          key,
          response: sanitizeForPersistence(response),
          createdAt: new Date().toISOString()
        }
      },
      { upsert: true }
    );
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
    const db = await this.getDb();
    const id = `audit_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    await db.collection<any>(MONGO_COLLECTIONS.auditLogs).insertOne({
      _id: id,
      id,
      ...sanitizeForPersistence(entry),
      timestamp: new Date().toISOString()
    });
  }

  // -------------------------------------------------------------
  // Full User Data Export & Privacy Wipe
  // -------------------------------------------------------------

  async deleteUserDiagnoses(uid: string): Promise<number> {
    const db = await this.getDb();
    const [diagRes] = await Promise.all([
      db.collection<any>(MONGO_COLLECTIONS.diagnoses).deleteMany({ farmerUid: uid }),
      db.collection<any>(MONGO_COLLECTIONS.diagnosisFollowUps).deleteMany({ farmerUid: uid })
    ]);
    return diagRes.deletedCount || 0;
  }

  async exportUserData(uid: string): Promise<Record<string, any>> {
    const db = await this.getDb();
    const [
      profileDoc,
      activities,
      plans,
      alertStates,
      diagnoses,
      followUps,
      planMetaDoc,
      planVersions,
      planActuals,
      cropCycles,
      inputBatches,
      harvestedLots,
      planIdempotencyRecords,
      idempotencyKeys
    ] = await Promise.all([
      db.collection<any>(MONGO_COLLECTIONS.users).findOne({ _id: uid }),
      db.collection<any>(MONGO_COLLECTIONS.userActivities).find({ uid }).sort({ createdAt: -1 }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.userPlans).find({ uid }).sort({ updatedAt: -1 }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.userAlertStates).find({ uid }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.diagnoses).find({ farmerUid: uid }).sort({ createdAt: -1 }).toArray(),
      db
        .collection<any>(MONGO_COLLECTIONS.diagnosisFollowUps)
        .find({ farmerUid: uid })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection<any>(MONGO_COLLECTIONS.planMeta).findOne({ _id: uid }),
      db
        .collection<any>(MONGO_COLLECTIONS.planVersions)
        .find({ uid })
        .sort({ planVersion: -1 })
        .toArray(),
      db.collection<any>(MONGO_COLLECTIONS.planActuals).find({ uid }).sort({ createdAt: -1 }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.cropCycles).find({ uid }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.inputBatches).find({ uid }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.harvestedLots).find({ uid }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.planIdempotencyRecords).find({ uid }).toArray(),
      db.collection<any>(MONGO_COLLECTIONS.idempotencyKeys).find({ uid }).toArray()
    ]);

    return {
      profile: profileDoc ? stripMongoId(profileDoc) : null,
      activities: activities.map(stripMongoId),
      plans: plans.map(stripMongoId),
      alertStates: alertStates.map(stripMongoId),
      diagnoses: diagnoses.map(stripMongoId),
      followUps: followUps.map(stripMongoId),
      planMeta: planMetaDoc ? stripMongoId(planMetaDoc) : null,
      planVersions: planVersions.map(stripMongoId),
      planActuals: planActuals.map(stripMongoId),
      cropCycles: cropCycles.map(stripMongoId),
      inputBatches: inputBatches.map(stripMongoId),
      harvestedLots: harvestedLots.map(stripMongoId),
      planIdempotencyRecords: planIdempotencyRecords.map(stripMongoId),
      idempotencyKeys: idempotencyKeys.map(stripMongoId)
    };
  }

  async deleteAllUserData(uid: string): Promise<Record<string, number>> {
    const db = await this.getDb();
    const [
      userRes,
      activitiesRes,
      plansRes,
      alertStatesRes,
      diagRes,
      followUpRes,
      planMetaRes,
      planVersionsRes,
      planActualsRes,
      cropCyclesRes,
      inputBatchesRes,
      harvestedLotsRes,
      planIdemRes,
      idemKeysRes
    ] = await Promise.all([
      db.collection<any>(MONGO_COLLECTIONS.users).deleteOne({ _id: uid }),
      db.collection<any>(MONGO_COLLECTIONS.userActivities).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.userPlans).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.userAlertStates).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.diagnoses).deleteMany({ farmerUid: uid }),
      db.collection<any>(MONGO_COLLECTIONS.diagnosisFollowUps).deleteMany({ farmerUid: uid }),
      db.collection<any>(MONGO_COLLECTIONS.planMeta).deleteOne({ _id: uid }),
      db.collection<any>(MONGO_COLLECTIONS.planVersions).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.planActuals).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.cropCycles).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.inputBatches).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.harvestedLots).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.planIdempotencyRecords).deleteMany({ uid }),
      db.collection<any>(MONGO_COLLECTIONS.idempotencyKeys).deleteMany({ uid })
    ]);

    return {
      users: userRes.deletedCount || 0,
      activities: activitiesRes.deletedCount || 0,
      plans: plansRes.deletedCount || 0,
      alertStates: alertStatesRes.deletedCount || 0,
      diagnoses: diagRes.deletedCount || 0,
      followUps: followUpRes.deletedCount || 0,
      planMeta: planMetaRes.deletedCount || 0,
      planVersions: planVersionsRes.deletedCount || 0,
      planActuals: planActualsRes.deletedCount || 0,
      cropCycles: cropCyclesRes.deletedCount || 0,
      inputBatches: inputBatchesRes.deletedCount || 0,
      harvestedLots: harvestedLotsRes.deletedCount || 0,
      planIdempotencyRecords: planIdemRes.deletedCount || 0,
      idempotencyKeys: idemKeysRes.deletedCount || 0
    };
  }

  // -------------------------------------------------------------
  // RegistryStoreAdapter Methods
  // -------------------------------------------------------------

  async listTreatments(): Promise<TreatmentRecord[]> {
    const db = await this.getDb();
    const col = db.collection<any>(MONGO_COLLECTIONS.treatmentRegistry);
    const docs = await col.find({}).toArray();
    if (docs.length === 0) {
      const initialAll = { ...SEED_TREATMENTS, ...UNVERIFIED_CANDIDATE_TREATMENTS };
      const ops = Object.values(initialAll).map(rec => ({
        updateOne: {
          filter: { _id: rec.id },
          update: { $set: sanitizeForPersistence(rec) },
          upsert: true
        }
      }));
      if (ops.length > 0) {
        await col.bulkWrite(ops);
      }
      await db.collection<any>(MONGO_COLLECTIONS.referenceMetadata).updateOne(
        { _id: 'metadata' },
        {
          $set: {
            referenceVersion: REFERENCE_BOOTSTRAP_VERSION,
            updatedAt: new Date().toISOString()
          }
        },
        { upsert: true }
      );
      return Object.values(initialAll);
    }
    return docs.map(d => stripMongoId<TreatmentRecord>(d));
  }

  async getTreatment(id: string): Promise<TreatmentRecord | null> {
    const db = await this.getDb();
    const doc = await db.collection<any>(MONGO_COLLECTIONS.treatmentRegistry).findOne({ _id: id });
    return doc ? stripMongoId<TreatmentRecord>(doc) : null;
  }

  async upsertTreatment(record: TreatmentRecord): Promise<void> {
    const db = await this.getDb();
    await db
      .collection<any>(MONGO_COLLECTIONS.treatmentRegistry)
      .updateOne({ _id: record.id }, { $set: sanitizeForPersistence(record) }, { upsert: true });
  }

  async getVersion(): Promise<string> {
    const db = await this.getDb();
    const doc = await db
      .collection<any>(MONGO_COLLECTIONS.referenceMetadata)
      .findOne({ _id: 'metadata' });
    return doc ? String(doc.referenceVersion || REFERENCE_BOOTSTRAP_VERSION) : REFERENCE_BOOTSTRAP_VERSION;
  }

  async bumpVersion(newVersion: string): Promise<void> {
    const db = await this.getDb();
    await db.collection<any>(MONGO_COLLECTIONS.referenceMetadata).updateOne(
      { _id: 'metadata' },
      {
        $set: {
          referenceVersion: newVersion,
          updatedAt: new Date().toISOString()
        }
      },
      { upsert: true }
    );
  }
}
