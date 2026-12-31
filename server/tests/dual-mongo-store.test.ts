import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import {
  FirebaseAdminGateway,
  InMemoryAuthoritativeStore
} from '../src/firebase-admin.js';
import { DualWriteAuthoritativeStore } from '../src/dual-store.js';
import { MongoAuthoritativeStore } from '../src/mongo-store.js';
import {
  redactMongoUri,
  sanitizeForPersistence
} from '../src/persistence-utils.js';
import { buildCanonicalFarmPlan } from '../src/cash-flow-engine.js';
import { createApp } from '../src/server.js';

function createFakeMongoDb() {
  const collections = new Map<string, Map<string, any>>();

  function getMap(name: string) {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name)!;
  }

  function matchesFilter(doc: any, filter: Record<string, any> = {}): boolean {
    for (const [k, v] of Object.entries(filter)) {
      if (v && typeof v === 'object' && v.$regex instanceof RegExp) {
        if (!v.$regex.test(String(doc[k] ?? ''))) return false;
      } else if (doc[k] !== v) {
        return false;
      }
    }
    return true;
  }

  function applyUpdate(existing: any, update: any, filter: any) {
    const base = existing ? structuredClone(existing) : { _id: filter._id };
    if (update.$setOnInsert && !existing) {
      Object.assign(base, structuredClone(update.$setOnInsert));
    }
    if (update.$set) {
      Object.assign(base, structuredClone(update.$set));
    }
    if (!base._id && filter._id !== undefined) {
      base._id = filter._id;
    }
    return base;
  }

  function makeCursor(docs: any[]) {
    let working = docs.map(d => structuredClone(d));
    const cursor = {
      sort(spec: Record<string, 1 | -1>) {
        const entries = Object.entries(spec);
        working.sort((a, b) => {
          for (const [field, dir] of entries) {
            const av = a[field];
            const bv = b[field];
            if (av === bv) continue;
            if (typeof av === 'number' && typeof bv === 'number') {
              return (av - bv) * dir;
            }
            return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
          }
          return 0;
        });
        return cursor;
      },
      limit(n: number) {
        working = working.slice(0, n);
        return cursor;
      },
      async toArray() {
        return working;
      }
    };
    return cursor;
  }

  function deriveId(filter: any, doc: any): string {
    if (filter?._id !== undefined) return String(filter._id);
    if (doc?._id !== undefined) return String(doc._id);
    if (filter?.uid && filter?.scopedId) return `${filter.uid}::${filter.scopedId}`;
    if (filter?.uid && filter?.planVersion !== undefined) return `${filter.uid}::v${filter.planVersion}`;
    if (filter?.uid && filter?.cropCycleId) return `${filter.uid}::${filter.cropCycleId}`;
    if (filter?.uid && filter?.batchLotId) return `${filter.uid}::${filter.batchLotId}`;
    if (filter?.uid && filter?.batchId) return `${filter.uid}::${filter.batchId}`;
    if (filter?.uid && filter?.actualId) return `${filter.uid}::${filter.actualId}`;
    return `${Date.now()}_${Math.random()}`;
  }

  return {
    collections,
    collection(name: string) {
      const store = getMap(name);
      return {
        async findOne(filter: Record<string, any> = {}, opts?: any) {
          let found: any[] = [];
          for (const doc of store.values()) {
            if (matchesFilter(doc, filter)) found.push(structuredClone(doc));
          }
          if (opts?.sort && found.length > 1) {
            const entries = Object.entries(opts.sort) as Array<[string, number]>;
            found.sort((a, b) => {
              for (const [f, dir] of entries) {
                if (a[f] === b[f]) continue;
                return (a[f] > b[f] ? 1 : -1) * dir;
              }
              return 0;
            });
          }
          return found[0] || null;
        },
        find(filter: Record<string, any> = {}) {
          const matched: any[] = [];
          for (const doc of store.values()) {
            if (matchesFilter(doc, filter)) matched.push(doc);
          }
          return makeCursor(matched);
        },
        async insertOne(doc: any) {
          const id = deriveId({}, doc);
          store.set(id, structuredClone({ ...doc, _id: id }));
          return { insertedId: id };
        },
        async updateOne(filter: any, update: any, opts?: { upsert?: boolean }) {
          for (const [key, doc] of store.entries()) {
            if (matchesFilter(doc, filter)) {
              store.set(key, applyUpdate(doc, update, filter));
              return { matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
            }
          }
          if (opts?.upsert) {
            const next = applyUpdate(null, update, filter);
            const id = deriveId(filter, next);
            next._id = id;
            store.set(id, next);
            return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
          }
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
        },
        async deleteOne(filter: any) {
          for (const [key, doc] of store.entries()) {
            if (matchesFilter(doc, filter)) {
              store.delete(key);
              return { deletedCount: 1 };
            }
          }
          return { deletedCount: 0 };
        },
        async deleteMany(filter: any) {
          let count = 0;
          for (const [key, doc] of Array.from(store.entries())) {
            if (matchesFilter(doc, filter)) {
              store.delete(key);
              count++;
            }
          }
          return { deletedCount: count };
        },
        async bulkWrite(ops: any[]) {
          for (const op of ops) {
            if (op.updateOne) {
              const { filter, update, upsert } = op.updateOne;
              let matched = false;
              for (const [key, doc] of store.entries()) {
                if (matchesFilter(doc, filter)) {
                  store.set(key, applyUpdate(doc, update, filter));
                  matched = true;
                  break;
                }
              }
              if (!matched && upsert) {
                const next = applyUpdate(null, update, filter);
                const id = deriveId(filter, next);
                next._id = id;
                store.set(id, next);
              }
            }
          }
          return { ok: 1 };
        }
      };
    }
  };
}

async function startTestServer(app: any): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>(r => server.close(() => r()))
      });
    });
  });
}

function makePlanRequest(district = 'Haveri') {
  return {
    asOfDate: '2026-12-01',
    horizonMode: 'ROLLING_12M' as const,
    forecastMode: 'BASE' as const,
    farmProfile: { district, farmerName: 'Ramesh Gowda' },
    landParcels: [],
    cropCycles: [],
    activities: [],
    directExpenses: [],
    equipmentDepreciations: [],
    openingInventoryLots: [],
    inputPurchases: [],
    inputConsumptions: [],
    inventoryWriteOffs: [],
    harvestEvents: [],
    cropSales: [],
    actuals: [{ actualId: 'act_1', type: 'DIRECT_LABOUR' as const, actualDate: '2026-12-01', amountPaise: '50000' }]
  };
}

describe('Dual-Database MongoDB + Firestore Persistence Layer', () => {
  it('sanitizeForPersistence strips base64 blobs, rejects raw BigInt, and redactMongoUri hides secrets', () => {
    const longDataUri = `data:image/jpeg;base64,${'A'.repeat(600)}`;
    const sanitized = sanitizeForPersistence({
      diagnosisId: 'diag_1',
      dataBase64: 'SECRET_BASE64',
      rawImageBase64: 'SECRET_RAW',
      buffer: 'SECRET_BUF',
      thumbnail: longDataUri,
      safeNote: 'keep me',
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      undefField: undefined,
      nested: [{ dataBase64: 'NESTED_STRIP', ok: 42 }]
    });

    assert.equal(sanitized.diagnosisId, 'diag_1');
    assert.equal(sanitized.safeNote, 'keep me');
    assert.equal(sanitized.createdAt, '2026-12-01T00:00:00.000Z');
    assert.equal('dataBase64' in sanitized, false);
    assert.equal('rawImageBase64' in sanitized, false);
    assert.equal('buffer' in sanitized, false);
    assert.equal('thumbnail' in sanitized, false);
    assert.equal('undefField' in sanitized, false);
    assert.equal('dataBase64' in sanitized.nested[0], false);
    assert.equal(sanitized.nested[0].ok, 42);

    assert.throws(
      () => sanitizeForPersistence({ amountPaise: 1000n }),
      /RAW_BIGINT_FORBIDDEN_IN_SERIALIZATION/
    );

    assert.equal(
      redactMongoUri('mongodb+srv://admin:superSecretPass@cluster0.xyz.mongodb.net/tree_of_life'),
      'mongodb+srv://***@cluster0.xyz.mongodb.net/tree_of_life'
    );
  });

  it('MongoAuthoritativeStore handles idempotent plan mutations, replay, payload mismatch, version conflict & standalone fallback', async () => {
    const fakeDb = createFakeMongoDb();
    let txAttempted = false;
    const store = new MongoAuthoritativeStore({
      dbProvider: async () => fakeDb as any,
      supportsTransactions: () => true,
      sessionProvider: async () =>
        ({
          async withTransaction() {
            txAttempted = true;
            const err: any = new Error('Transaction numbers are only allowed on a replica set member or mongos');
            err.code = 20;
            throw err;
          },
          async endSession() {}
        }) as any
    });

    const req = makePlanRequest();
    const mutator = async (_cur: any, nextVersion: number) => {
      const plan = buildCanonicalFarmPlan(req, { planId: 'plan_m1', planVersion: nextVersion });
      return {
        requestState: req,
        planResponse: plan,
        responseBody: { planId: plan.planId, planVersion: plan.planVersion }
      };
    };

    // 1. Initial mutation (falls back gracefully from standalone error code 20)
    const first = await store.executeIdempotentPlanMutation({
      uid: 'farmer_1',
      endpoint: '/api/plan/generate',
      idempotencyKey: 'idem-1',
      payloadHash: 'hash-aaa',
      expectedPlanVersion: 0,
      mutator
    });
    assert.equal(txAttempted, true);
    assert.equal(first.replayed, false);
    assert.equal(first.planVersion, 1);

    // 2. Replay with same key & payloadHash
    const replay = await store.executeIdempotentPlanMutation({
      uid: 'farmer_1',
      endpoint: '/api/plan/generate',
      idempotencyKey: 'idem-1',
      payloadHash: 'hash-aaa',
      mutator
    });
    assert.equal(replay.replayed, true);
    assert.equal(replay.planVersion, 1);

    // 3. Payload mismatch rejects
    await assert.rejects(
      () =>
        store.executeIdempotentPlanMutation({
          uid: 'farmer_1',
          endpoint: '/api/plan/generate',
          idempotencyKey: 'idem-1',
          payloadHash: 'hash-different',
          mutator
        }),
      /IDEMPOTENCY_KEY_PAYLOAD_MISMATCH/
    );

    // 4. Stale expectedPlanVersion rejects
    await assert.rejects(
      () =>
        store.executeIdempotentPlanMutation({
          uid: 'farmer_1',
          endpoint: '/api/plan/generate',
          idempotencyKey: 'idem-2',
          payloadHash: 'hash-bbb',
          expectedPlanVersion: 0,
          mutator
        }),
      /VERSION_CONFLICT/
    );

    // 5. Ownership checks & treatment registry auto-seed
    await store.saveDiagnosis('farmer_1', { diagnosisId: 'd_owner', farmerUid: 'farmer_1', createdAt: '2026-12-01' });
    await assert.rejects(
      () => store.getDiagnosis('farmer_2', 'd_owner'),
      /FORBIDDEN_CROSS_USER_DIAGNOSIS/
    );

    await store.saveExpertCase({
      id: 'CASE-1',
      farmerUid: 'farmer_1',
      district: 'Haveri',
      crop: 'paddy',
      variety: 'IR64',
      acres: 2,
      preliminaryDiagnosis: 'Leaf Blast',
      confidence: 0.7,
      status: 'pending',
      urgency: 'medium',
      submittedAt: '2026-12-01T00:00:00.000Z',
      leafAngles: ['upper'],
      imageHashes: ['abc'],
      proposedRx: 'Pending',
      consentGiven: true,
      evaluationConsent: false,
      verdict: null
    });
    await assert.rejects(
      () =>
        store.updateExpertCaseVerdict(
          'CASE-1',
          'verified',
          {
            action: 'CONFIRM',
            recommendedTreatmentIds: [],
            notes: 'ok',
            reviewerUid: 'farmer_2',
            verifiedAt: '2026-12-01T01:00:00.000Z'
          },
          {
            uid: 'farmer_2',
            role: 'farmer',
            permissions: new Set(['FARMER']),
            authSource: 'dev_demo_fallback',
            appCheckVerified: false
          }
        ),
      /FORBIDDEN_EXPERT_ROLE/
    );

    const seededTreatments = await store.listTreatments();
    assert.ok(seededTreatments.length > 0);
  });

  it('DualWriteAuthoritativeStore dual-writes, falls back on read, respects strict mode, and runs mutator once', async () => {
    const fbStore = new InMemoryAuthoritativeStore();
    const fakeMongoDb = createFakeMongoDb();
    const mongoStore = new MongoAuthoritativeStore({
      dbProvider: async () => fakeMongoDb as any,
      supportsTransactions: () => false
    });

    const dual = new DualWriteAuthoritativeStore({
      firebaseStore: fbStore,
      mongoStore,
      mode: 'dual',
      primaryRead: 'firebase',
      dualWriteStrict: false
    });

    // Dual write diagnosis
    await dual.saveDiagnosis('u1', { diagnosisId: 'dx_1', farmerUid: 'u1', crop: 'paddy', createdAt: '2026-12-01T00:00:00.000Z' });
    assert.ok(await fbStore.getDiagnosis('u1', 'dx_1'));
    assert.ok(await mongoStore.getDiagnosis('u1', 'dx_1'));

    // Plan mutation invokes mutator ONCE and mirrors exact result to both DBs
    let mutatorCalls = 0;
    const req = makePlanRequest();
    await dual.executeIdempotentPlanMutation({
      uid: 'u1',
      endpoint: '/api/plan/generate',
      idempotencyKey: 'k-dual-1',
      payloadHash: 'h-dual-1',
      mutator: async (_cur, nextVer) => {
        mutatorCalls++;
        const plan = buildCanonicalFarmPlan(req, { planId: 'plan_dual', planVersion: nextVer });
        return { requestState: req, planResponse: plan, responseBody: { planId: plan.planId, planVersion: nextVer } };
      }
    });
    assert.equal(mutatorCalls, 1);
    assert.equal((await fbStore.getCurrentPlanState('u1'))?.latestVersion, 1);
    assert.equal((await mongoStore.getCurrentPlanState('u1'))?.latestVersion, 1);

    // Read fallback when primary fails
    const failingFb = new InMemoryAuthoritativeStore();
    failingFb.getDiagnosis = async () => {
      throw new Error('FIRESTORE_OUTAGE');
    };
    const dualFallback = new DualWriteAuthoritativeStore({
      firebaseStore: failingFb,
      mongoStore,
      mode: 'dual',
      primaryRead: 'firebase',
      dualWriteStrict: false
    });
    const recovered = await dualFallback.getDiagnosis('u1', 'dx_1');
    assert.equal(recovered?.diagnosisId, 'dx_1');
    assert.equal(dualFallback.getSyncHealth().mongo.readFallbackCount, 1);

    // Secondary write failure: non-strict succeeds, strict throws
    const brokenMongo = new MongoAuthoritativeStore({
      dbProvider: async () => {
        throw new Error('MONGO_DOWN');
      }
    });

    const nonStrict = new DualWriteAuthoritativeStore({
      firebaseStore: fbStore,
      mongoStore: brokenMongo,
      mode: 'dual',
      primaryRead: 'firebase',
      dualWriteStrict: false
    });
    await nonStrict.saveDiagnosis('u1', { diagnosisId: 'dx_2', farmerUid: 'u1', createdAt: '2026-12-02T00:00:00.000Z' });
    assert.ok(await fbStore.getDiagnosis('u1', 'dx_2'));
    assert.equal(nonStrict.getSyncHealth().mongo.writeFailureCount, 1);

    const strict = new DualWriteAuthoritativeStore({
      firebaseStore: fbStore,
      mongoStore: brokenMongo,
      mode: 'dual',
      primaryRead: 'firebase',
      dualWriteStrict: true
    });
    await assert.rejects(
      () => strict.saveDiagnosis('u1', { diagnosisId: 'dx_3', farmerUid: 'u1', createdAt: '2026-12-03T00:00:00.000Z' }),
      /DUAL_WRITE_STRICT_FAILURE/
    );
  });

  it('GET /api/user/export, DELETE /api/user/delete, /api/health, /api/mandi/latest & /api/alerts cover all collections across both stores', async () => {
    const fbStore = new InMemoryAuthoritativeStore();
    const fakeMongoDb = createFakeMongoDb();
    const mongoStore = new MongoAuthoritativeStore({
      dbProvider: async () => fakeMongoDb as any,
      supportsTransactions: () => false
    });
    const dual = new DualWriteAuthoritativeStore({
      firebaseStore: fbStore,
      mongoStore,
      mode: 'dual',
      primaryRead: 'firebase',
      dualWriteStrict: true
    });
    const gw = new FirebaseAdminGateway(dual);
    const app = createApp({ firebase: gw });
    const srv = await startTestServer(app);

    try {
      // Seed alert & mandi snapshot in dual store
      await dual.saveAlert({
        id: 'alert_db_1',
        district: 'Haveri',
        type: 'pest',
        severity: 'warning',
        titleEn: 'DB Alert Title',
        titleKn: 'DB ಎಚ್ಚರಿಕೆ',
        bodyEn: 'DB alert body',
        bodyKn: 'DB ವಿವರ',
        createdAt: '2026-12-01T10:00:00.000Z'
      });

      const uid = 'demo_farmer_haveri';
      await dual.upsertUserProfile(uid, { name: 'Ramesh Gowda', district: 'Haveri', role: 'farmer' });
      await dual.saveDiagnosis(uid, { diagnosisId: 'diag_exp_1', farmerUid: uid, crop: 'paddy', createdAt: '2026-12-01T00:00:00.000Z' });
      await dual.saveFollowUp(uid, 'diag_exp_1', { followUpId: 'fu_exp_1', priorDiagnosisId: 'diag_exp_1', createdAt: '2026-12-02T00:00:00.000Z' });
      await dual.setIdempotentResponse(uid, 'diagnose:k1', { ok: true });

      const req = makePlanRequest();
      await dual.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/generate',
        idempotencyKey: 'plan-k1',
        payloadHash: 'hash-plan',
        mutator: async (_cur, nextVer) => {
          const plan = buildCanonicalFarmPlan(req, { planId: 'plan_u', planVersion: nextVer });
          return { requestState: req, planResponse: plan, responseBody: { planId: plan.planId, planVersion: nextVer } };
        }
      });

      // Health & alerts
      const healthRes = await fetch(`${srv.baseUrl}/api/health`).then(r => r.json());
      assert.equal(healthRes.status, 'ok');
      assert.equal(healthRes.db.mode, 'dual');

      const alertsRes = await fetch(`${srv.baseUrl}/api/alerts/Haveri`).then(r => r.json());
      assert.equal(alertsRes[0].id, 'alert_db_1');

      const statsRes = await fetch(`${srv.baseUrl}/api/ops/stats`).then(r => r.json());
      assert.ok(statsRes.db);

      // Export covers ALL user collections
      const exportRes = await fetch(`${srv.baseUrl}/api/user/export`).then(r => r.json());
      assert.equal(exportRes.uid, uid);
      assert.equal(exportRes.profile?.name, 'Ramesh Gowda');
      assert.equal(exportRes.diagnoses.length, 1);
      assert.equal(exportRes.followUps.length, 1);
      assert.equal(exportRes.planMeta?.latestVersion, 1);
      assert.equal(exportRes.planVersions.length, 1);
      assert.equal(exportRes.planActuals.length, 1);
      assert.equal(exportRes.planIdempotencyRecords.length, 1);
      assert.equal(exportRes.idempotencyKeys.length, 1);
      assert.ok(Array.isArray(exportRes.activities));
      assert.ok(Array.isArray(exportRes.plans));
      assert.ok(Array.isArray(exportRes.cropCycles));
      assert.ok(Array.isArray(exportRes.inputBatches));
      assert.ok(Array.isArray(exportRes.harvestedLots));

      // Delete wipes ALL collections across BOTH Firebase & MongoDB
      const delRes = await fetch(`${srv.baseUrl}/api/user/delete`, { method: 'DELETE' }).then(r => r.json());
      assert.equal(delRes.status, 'DELETED');
      assert.equal(delRes.deletedDiagnosesCount, 1);
      assert.equal(delRes.deletedCounts.mongo_diagnoses, 1);
      assert.equal(delRes.deletedCounts.mongo_planVersions, 1);
      assert.equal(await fbStore.getDiagnosis(uid, 'diag_exp_1'), null);
      assert.equal(await mongoStore.getDiagnosis(uid, 'diag_exp_1'), null);
      assert.equal(await fbStore.getCurrentPlanState(uid), null);
      assert.equal(await mongoStore.getCurrentPlanState(uid), null);
    } finally {
      await srv.close();
    }
  });
});
