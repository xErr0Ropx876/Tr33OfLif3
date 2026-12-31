import fs from 'fs';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import type { Db } from 'mongodb';
import { connectMongo, closeMongo, MONGO_COLLECTIONS } from '../server/src/mongo-client.js';
import { resolveDbConfig, sanitizeForPersistence } from '../server/src/persistence-utils.js';

dotenv.config();

const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';

function initFirestore(): FirebaseFirestore.Firestore {
  let app: admin.app.App;
  if (admin.apps.length > 0) {
    app = admin.apps[0]!;
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT)
      ? JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT, 'utf8'))
      : JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    app = admin.initializeApp({
      credential: admin.credential.cert(parsed),
      projectId: parsed.project_id || process.env.FIREBASE_PROJECT_ID || 'treeoflife-e1838'
    });
  } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    app = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID || 'treeoflife-e1838',
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
      })
    });
  } else if (process.env.FIRESTORE_EMULATOR_HOST || process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    app = admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'treeoflife-e1838' });
  } else {
    throw new Error('Firebase Admin credentials not configured in environment.');
  }
  return FIRESTORE_DATABASE_ID ? getFirestore(app, FIRESTORE_DATABASE_ID) : getFirestore(app);
}

async function bulkUpsertDocs(
  mongoDb: Db,
  collectionName: string,
  docs: Array<{ _id: string; [k: string]: any }>
): Promise<number> {
  if (docs.length === 0) return 0;
  const col = mongoDb.collection<any>(collectionName);
  let total = 0;
  for (let i = 0; i < docs.length; i += 500) {
    const chunk = docs.slice(i, i + 500);
    const ops = chunk.map(doc => {
      const { _id, ...rest } = doc;
      return {
        updateOne: {
          filter: { _id },
          update: { $set: sanitizeForPersistence(rest) },
          upsert: true
        }
      };
    });
    await col.bulkWrite(ops, { ordered: false });
    total += chunk.length;
  }
  return total;
}

async function syncSimpleCollection(
  fbDb: FirebaseFirestore.Firestore,
  mongoDb: Db,
  fsCol: string,
  mongoCol: string,
  idField?: string
): Promise<number> {
  const snap = await fbDb.collection(fsCol).get();
  const docs = snap.docs.map(d => {
    const data = d.data();
    return {
      _id: d.id,
      ...data,
      ...(idField && !data[idField] ? { [idField]: d.id } : {})
    };
  });
  const count = await bulkUpsertDocs(mongoDb, mongoCol, docs);
  console.log(`  [SYNC] ${fsCol} -> ${mongoCol}: ${count} doc(s)`);
  return count;
}

async function main() {
  const cfg = resolveDbConfig();
  if (!cfg.mongoUri) {
    throw new Error('MONGODB_URI is required to run scripts/sync-firebase-to-mongo.ts');
  }

  console.log('\n=== FIREBASE FIRESTORE -> MONGODB IDEMPOTENT BACKFILL ===');
  const fbDb = initFirestore();
  const mongoDb = await connectMongo(cfg.mongoUri, cfg.mongoDbName);

  const summary: Record<string, number> = {};

  try {
    // 1. Top-level governance, registry, mandi & telemetry collections
    summary.treatment_registry = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'treatmentRegistry',
      MONGO_COLLECTIONS.treatmentRegistry,
      'id'
    );
    summary.reference_metadata = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'reference',
      MONGO_COLLECTIONS.referenceMetadata
    );
    summary.expert_cases = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'expertCases',
      MONGO_COLLECTIONS.expertCases,
      'id'
    );
    summary.audit_logs = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'auditLogs',
      MONGO_COLLECTIONS.auditLogs,
      'id'
    );
    summary.idempotency_keys = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'idempotencyKeys',
      MONGO_COLLECTIONS.idempotencyKeys
    );
    summary.mandi_markets = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'mandi_markets',
      MONGO_COLLECTIONS.mandiMarkets,
      'marketId'
    );
    summary.mandi_prices = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'mandi_prices',
      MONGO_COLLECTIONS.mandiPrices,
      'docId'
    );
    summary.mandi_latest = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'mandi_latest',
      MONGO_COLLECTIONS.mandiLatest,
      'docId'
    );
    summary.mandi_meta = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'mandi_meta',
      MONGO_COLLECTIONS.mandiMeta
    );
    summary.api_stats = await syncSimpleCollection(
      fbDb,
      mongoDb,
      'apiStats',
      MONGO_COLLECTIONS.apiStats,
      'id'
    );

    // mandi_meta/status/log subcollection
    const logSnap = await fbDb.collection('mandi_meta').doc('status').collection('log').get();
    summary.mandi_meta_logs = await bulkUpsertDocs(
      mongoDb,
      MONGO_COLLECTIONS.mandiMetaLogs,
      logSnap.docs.map(d => ({ _id: d.id, id: d.id, ...d.data() }))
    );
    console.log(`  [SYNC] mandi_meta/status/log -> mandi_meta_logs: ${summary.mandi_meta_logs} doc(s)`);

    // usage -> api_stats
    const usageSnap = await fbDb.collection('usage').get();
    if (!usageSnap.empty) {
      const usageCount = await bulkUpsertDocs(
        mongoDb,
        MONGO_COLLECTIONS.apiStats,
        usageSnap.docs.map(d => ({ _id: `usage_${d.id}`, id: `usage_${d.id}`, ...d.data() }))
      );
      summary.api_stats += usageCount;
      console.log(`  [SYNC] usage -> api_stats: ${usageCount} doc(s)`);
    }

    // alerts/{district}/items
    const districtSnaps = await fbDb.collection('alerts').listDocuments();
    const alertDocs: Array<{ _id: string; [k: string]: any }> = [];
    for (const distRef of districtSnaps) {
      const itemsSnap = await distRef.collection('items').get();
      for (const item of itemsSnap.docs) {
        const data = item.data();
        alertDocs.push({
          _id: item.id,
          id: item.id,
          district: data.district || distRef.id,
          ...data
        });
      }
    }
    summary.alerts = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.alerts, alertDocs);
    console.log(`  [SYNC] alerts/*/items -> alerts: ${summary.alerts} doc(s)`);

    // 2. Users & ALL nested subcollections
    const userDocs = await fbDb.collection('users').listDocuments();
    const usersBatch: any[] = [];
    const activitiesBatch: any[] = [];
    const plansBatch: any[] = [];
    const alertStatesBatch: any[] = [];
    const diagnosesBatch: any[] = [];
    const followUpsBatch: any[] = [];
    const planMetaBatch: any[] = [];
    const planVersionsBatch: any[] = [];
    const planActualsBatch: any[] = [];
    const cropCyclesBatch: any[] = [];
    const inputBatchesBatch: any[] = [];
    const harvestedLotsBatch: any[] = [];
    const planIdemBatch: any[] = [];

    for (const userRef of userDocs) {
      const uid = userRef.id;
      const uSnap = await userRef.get();
      if (uSnap.exists) {
        usersBatch.push({ _id: uid, uid, ...uSnap.data() });
      }

      const [
        actSnap,
        plansSnap,
        alertStateSnap,
        diagSnap,
        metaSnap,
        verSnap,
        actualSnap,
        cycleSnap,
        batchSnap,
        lotSnap,
        idemSnap
      ] = await Promise.all([
        userRef.collection('activities').get(),
        userRef.collection('plans').get(),
        userRef.collection('alertState').get(),
        userRef.collection('diagnoses').get(),
        userRef.collection('planMeta').doc('current').get(),
        userRef.collection('planVersions').get(),
        userRef.collection('planActuals').get(),
        userRef.collection('cropCycles').get(),
        userRef.collection('inputBatches').get(),
        userRef.collection('harvestedLots').get(),
        userRef.collection('idempotencyRecords').get()
      ]);

      actSnap.docs.forEach(d => activitiesBatch.push({ _id: `${uid}_${d.id}`, uid, id: d.id, ...d.data() }));
      plansSnap.docs.forEach(d => plansBatch.push({ _id: `${uid}_${d.id}`, uid, planId: d.id, ...d.data() }));
      alertStateSnap.docs.forEach(d => alertStatesBatch.push({ _id: `${uid}_${d.id}`, uid, stateId: d.id, ...d.data() }));

      for (const diag of diagSnap.docs) {
        const dData = diag.data();
        diagnosesBatch.push({ _id: diag.id, farmerUid: dData.farmerUid || uid, ...dData });
        const fuSnap = await diag.ref.collection('followUps').get();
        fuSnap.docs.forEach(fu => {
          followUpsBatch.push({
            _id: fu.id,
            farmerUid: uid,
            priorDiagnosisId: diag.id,
            ...fu.data()
          });
        });
      }

      if (metaSnap.exists) {
        planMetaBatch.push({ _id: uid, uid, ...metaSnap.data() });
      }

      verSnap.docs.forEach(d => {
        const vData = d.data();
        const planVersion = Number(vData.planVersion ?? d.id);
        planVersionsBatch.push({ _id: `${uid}_v${planVersion}`, uid, ...vData, planVersion });
      });

      actualSnap.docs.forEach(d => planActualsBatch.push({ _id: `${uid}_${d.id}`, uid, actualId: d.id, ...d.data() }));
      cycleSnap.docs.forEach(d => cropCyclesBatch.push({ _id: `${uid}_${d.id}`, uid, cropCycleId: d.id, ...d.data() }));
      batchSnap.docs.forEach(d => inputBatchesBatch.push({ _id: `${uid}_${d.id}`, uid, batchLotId: d.id, ...d.data() }));
      lotSnap.docs.forEach(d => harvestedLotsBatch.push({ _id: `${uid}_${d.id}`, uid, batchId: d.id, ...d.data() }));
      idemSnap.docs.forEach(d => planIdemBatch.push({ _id: `${uid}_${d.id}`, uid, scopedId: d.id, ...d.data() }));
    }

    summary.users = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.users, usersBatch);
    summary.user_activities = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.userActivities, activitiesBatch);
    summary.user_plans = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.userPlans, plansBatch);
    summary.user_alert_states = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.userAlertStates, alertStatesBatch);
    summary.diagnoses = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.diagnoses, diagnosesBatch);
    summary.diagnosis_followups = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.diagnosisFollowUps, followUpsBatch);
    summary.plan_meta = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.planMeta, planMetaBatch);
    summary.plan_versions = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.planVersions, planVersionsBatch);
    summary.plan_actuals = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.planActuals, planActualsBatch);
    summary.crop_cycles = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.cropCycles, cropCyclesBatch);
    summary.input_batches = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.inputBatches, inputBatchesBatch);
    summary.harvested_lots = await bulkUpsertDocs(mongoDb, MONGO_COLLECTIONS.harvestedLots, harvestedLotsBatch);
    summary.plan_idempotency_records = await bulkUpsertDocs(
      mongoDb,
      MONGO_COLLECTIONS.planIdempotencyRecords,
      planIdemBatch
    );

    console.log('\nBackfill Summary:');
    console.table(summary);
    console.log('=== BACKFILL COMPLETE ===\n');
  } finally {
    await closeMongo();
  }
}

main().catch(err => {
  console.error('[BACKFILL ERROR]', err.message);
  process.exit(1);
});
