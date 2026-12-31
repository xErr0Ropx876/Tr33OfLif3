import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import {
  SEED_TREATMENTS,
  UNVERIFIED_CANDIDATE_TREATMENTS,
  REFERENCE_BOOTSTRAP_VERSION,
  SEED_VARIETIES,
  SEED_MSP
} from '../server/src/reference-data.js';
import {
  buildDefaultAlerts,
  resolveDbConfig,
  sanitizeForPersistence
} from '../server/src/persistence-utils.js';
import { connectMongo, closeMongo, MONGO_COLLECTIONS } from '../server/src/mongo-client.js';

dotenv.config();

const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';

function initFirestoreIfConfigured(): FirebaseFirestore.Firestore | null {
  try {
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
      return null;
    }
    return FIRESTORE_DATABASE_ID ? getFirestore(app, FIRESTORE_DATABASE_ID) : getFirestore(app);
  } catch (err: any) {
    console.warn(`[SEED WARN] Firestore unavailable: ${err.message}`);
    return null;
  }
}

async function seed() {
  const args = process.argv.slice(2);
  const explicitSyncDb = args.includes('--sync-db');
  const dbCfg = resolveDbConfig();
  const shouldSyncDb =
    explicitSyncDb ||
    Boolean(dbCfg.mongoUri) ||
    Boolean(process.env.FIREBASE_SERVICE_ACCOUNT) ||
    Boolean(process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY);

  console.log('\n--- SEEDING TREE OF LIFE DEMO ENVIRONMENT ---');

  // 1. Prepare 30 days of Mandi prices
  const cachePath = path.resolve(process.cwd(), 'public/mandi_data_cache.json');
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });

  const prices: Record<string, any> = {};
  const latest: Record<string, any> = {};

  const markets = [
    { id: 'haveri', name: 'Haveri APMC', district: 'Haveri', basePaddy: 2180, arrivals: 420 },
    { id: 'byadgi', name: 'Byadgi APMC', district: 'Haveri', basePaddy: 2210, arrivals: 310, isTop: true },
    { id: 'ranebennur', name: 'Ranebennur APMC', district: 'Haveri', basePaddy: 2150, arrivals: 250 },
    { id: 'davanagere', name: 'Davanagere APMC', district: 'Davanagere', basePaddy: 2190, arrivals: 650 },
    { id: 'hubballi', name: 'Hubballi (Amaragol) APMC', district: 'Dharwad', basePaddy: 2175, arrivals: 480 }
  ];

  // Generate 30 days of historical trend
  for (let d = 30; d >= 0; d--) {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() - d);
    const dateStr = targetDate.toISOString().split('T')[0];

    for (const m of markets) {
      const wobble = Math.sin(d / 3 + m.basePaddy) * 35;
      const modal = Math.round(m.basePaddy - d * 1.5 + wobble);
      const docId = `${dateStr}_${m.id}_paddy`;

      const record = {
        docId,
        date: dateStr,
        marketId: m.id,
        marketName: m.name,
        district: m.district,
        commodity: 'Paddy (IR-64 / Sona Masoori)',
        commodityId: 'paddy',
        variety: 'FAQ',
        grade: 'Grade-A',
        minPrice: modal - 120,
        modalPrice: modal,
        maxPrice: modal + 100,
        arrivals: m.arrivals,
        arrivalsUnit: 'Bags (75kg)',
        unit: '₹/quintal',
        source: 'Krishi Marata Vahini (KSAMB)',
        scrapedAt: new Date().toISOString(),
        flags: []
      };

      prices[docId] = record;

      if (d === 0) {
        latest[`${m.id}_paddy`] = {
          ...record,
          docId: `${m.id}_paddy`,
          prevModal: modal - (m.id === 'haveri' ? 40 : 25),
          delta: m.id === 'haveri' ? 40 : 25,
          pctChange: m.id === 'haveri' ? 1.8 : 1.2,
          isTopRate: m.isTop || false
        };
      }
    }
  }

  // 2. Meta status, demo profile, reference treatments & default alerts
  const meta = {
    lastRunAt: new Date().toISOString(),
    lastGoodDate: new Date().toISOString().split('T')[0],
    status: 'ok',
    mode: 'live',
    source: 'Krishi Marata Vahini (KSAMB)',
    rows: Object.keys(prices).length,
    marketsReporting: markets.length,
    errors: []
  };

  const logs = [
    {
      id: 'log_seed',
      time: new Date().toISOString(),
      rows: Object.keys(prices).length,
      durationMs: 380,
      mode: 'live',
      source: 'Krishi Marata Vahini (KSAMB)',
      status: 'ok'
    }
  ];

  const demoProfile = {
    uid: 'demo_farmer_haveri',
    name: 'Ramesh Gowda',
    village: 'Devihosur',
    taluk: 'Haveri',
    district: 'Haveri',
    acres: 3,
    crops: ['Paddy BPT-5204', 'Sugarcane Co-86032'],
    role: 'farmer',
    permissions: ['FARMER'],
    authSource: 'seed_demo',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const allTreatments = { ...SEED_TREATMENTS, ...UNVERIFIED_CANDIDATE_TREATMENTS };
  const defaultAlerts = buildDefaultAlerts('Haveri');

  const payload = { prices, latest, meta, logs, demoProfile };
  fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2));
  console.log(`[SEED OK] Pre-seeded 30-day APMC prices, latest rates, and demo profile to ${cachePath}`);
  console.log(
    `[SEED OK] Reference data loaded: ${Object.keys(allTreatments).length} treatments, ${SEED_VARIETIES.length} varieties, ${SEED_MSP.length} MSP records.`
  );

  if (shouldSyncDb) {
    // 3. Seed MongoDB if configured
    if (dbCfg.mongoUri && (dbCfg.mode === 'mongo' || dbCfg.mode === 'dual')) {
      try {
        const mongoDb = await connectMongo(dbCfg.mongoUri, dbCfg.mongoDbName);
        await Promise.all([
          mongoDb.collection<any>(MONGO_COLLECTIONS.mandiMarkets).bulkWrite(
            markets.map(m => ({
              updateOne: {
                filter: { _id: m.id },
                update: {
                  $set: sanitizeForPersistence({
                    marketId: m.id,
                    marketName: m.name,
                    district: m.district,
                    updatedAt: new Date().toISOString()
                  })
                },
                upsert: true
              }
            }))
          ),
          mongoDb.collection<any>(MONGO_COLLECTIONS.mandiPrices).bulkWrite(
            Object.values(prices).map(rec => ({
              updateOne: {
                filter: { _id: rec.docId },
                update: { $set: sanitizeForPersistence(rec) },
                upsert: true
              }
            }))
          ),
          mongoDb.collection<any>(MONGO_COLLECTIONS.mandiLatest).bulkWrite(
            Object.values(latest).map(rec => ({
              updateOne: {
                filter: { _id: rec.docId },
                update: { $set: sanitizeForPersistence(rec) },
                upsert: true
              }
            }))
          ),
          mongoDb
            .collection<any>(MONGO_COLLECTIONS.mandiMeta)
            .updateOne({ _id: 'status' }, { $set: sanitizeForPersistence(meta) }, { upsert: true }),
          mongoDb
            .collection<any>(MONGO_COLLECTIONS.mandiMetaLogs)
            .updateOne({ _id: logs[0].id }, { $set: sanitizeForPersistence(logs[0]) }, { upsert: true }),
          mongoDb
            .collection<any>(MONGO_COLLECTIONS.users)
            .updateOne({ _id: demoProfile.uid }, { $set: sanitizeForPersistence(demoProfile) }, { upsert: true }),
          mongoDb.collection<any>(MONGO_COLLECTIONS.treatmentRegistry).bulkWrite(
            Object.values(allTreatments).map(rec => ({
              updateOne: {
                filter: { _id: rec.id },
                update: { $set: sanitizeForPersistence(rec) },
                upsert: true
              }
            }))
          ),
          mongoDb.collection<any>(MONGO_COLLECTIONS.referenceMetadata).updateOne(
            { _id: 'metadata' },
            {
              $set: {
                referenceVersion: REFERENCE_BOOTSTRAP_VERSION,
                updatedAt: new Date().toISOString()
              }
            },
            { upsert: true }
          ),
          mongoDb.collection<any>(MONGO_COLLECTIONS.alerts).bulkWrite(
            defaultAlerts.map(a => ({
              updateOne: {
                filter: { _id: a.id },
                update: { $set: sanitizeForPersistence(a) },
                upsert: true
              }
            }))
          )
        ]);
        console.log(`[SEED OK] Synced all demo collections to MongoDB (${dbCfg.mongoDbName}).`);
      } catch (err: any) {
        console.warn(`[SEED WARN] MongoDB seed skipped/failed: ${err.message}`);
      } finally {
        await closeMongo();
      }
    }

    // 4. Seed Firestore if configured
    if (dbCfg.mode === 'firebase' || dbCfg.mode === 'dual') {
      const fbDb = initFirestoreIfConfigured();
      if (fbDb) {
        try {
          const commitChunks = async (ops: Array<(b: FirebaseFirestore.WriteBatch) => void>) => {
            for (let i = 0; i < ops.length; i += 400) {
              const b = fbDb.batch();
              ops.slice(i, i + 400).forEach(fn => fn(b));
              await b.commit();
            }
          };

          const ops: Array<(b: FirebaseFirestore.WriteBatch) => void> = [];
          for (const m of markets) {
            ops.push(b =>
              b.set(
                fbDb.collection('mandi_markets').doc(m.id),
                { marketId: m.id, marketName: m.name, district: m.district, updatedAt: new Date().toISOString() },
                { merge: true }
              )
            );
          }
          for (const rec of Object.values(prices)) {
            ops.push(b => b.set(fbDb.collection('mandi_prices').doc(rec.docId), rec, { merge: true }));
          }
          for (const rec of Object.values(latest)) {
            ops.push(b => b.set(fbDb.collection('mandi_latest').doc(rec.docId), rec, { merge: true }));
          }
          ops.push(b => b.set(fbDb.collection('mandi_meta').doc('status'), meta, { merge: true }));
          ops.push(b =>
            b.set(fbDb.collection('mandi_meta').doc('status').collection('log').doc(logs[0].id), logs[0], { merge: true })
          );
          ops.push(b => b.set(fbDb.collection('users').doc(demoProfile.uid), demoProfile, { merge: true }));
          for (const t of Object.values(allTreatments)) {
            ops.push(b => b.set(fbDb.collection('treatmentRegistry').doc(t.id), sanitizeForPersistence(t), { merge: true }));
          }
          ops.push(b =>
            b.set(
              fbDb.collection('reference').doc('metadata'),
              { referenceVersion: REFERENCE_BOOTSTRAP_VERSION, updatedAt: new Date().toISOString() },
              { merge: true }
            )
          );
          for (const a of defaultAlerts) {
            ops.push(b =>
              b.set(fbDb.collection('alerts').doc('haveri').collection('items').doc(a.id), sanitizeForPersistence(a), {
                merge: true
              })
            );
          }
          await commitChunks(ops);
          console.log('[SEED OK] Synced all demo collections to Cloud Firestore.');
        } catch (err: any) {
          console.warn(`[SEED WARN] Firestore seed skipped/failed: ${err.message}`);
        }
      }
    }
  }

  console.log('--- SEEDING COMPLETE ---\n');
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
