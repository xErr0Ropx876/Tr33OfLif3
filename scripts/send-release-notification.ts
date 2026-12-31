import 'dotenv/config';
import { Command } from 'commander';
import admin from 'firebase-admin';
import fs from 'fs';
import {
  DualReleaseStore,
  ReleaseService,
  createFirebaseFcmSender
} from '../server/src/release-service.js';
import { closeMongo } from '../server/src/mongo-client.js';

const program = new Command();
program
  .requiredOption('--tag <tag>', 'Release tag (e.g. v1.2.0)')
  .requiredOption('--version-name <name>', 'Version name (e.g. 1.2.0)')
  .requiredOption('--version-code <code>', 'Monotonically increasing integer versionCode')
  .requiredOption('--download-url <url>', 'HTTPS URL to signed APK asset')
  .requiredOption('--release-page-url <url>', 'HTTPS URL to GitHub Release page')
  .option('--min-sdk <sdk>', 'Minimum Android API level', '24')
  .option('--apk-asset-name <asset>', 'APK filename')
  .option('--sha256 <hash>', 'APK SHA-256 checksum')
  .option('--notes <notes>', 'Release notes text', '')
  .option('--send', 'Actually send FCM push notification (requires SEND_RELEASE_NOTIFICATION=true)', false)
  .parse(process.argv);

const opts = program.opts();

function initAdminApp(): admin.app.App | null {
  if (admin.apps.length > 0) return admin.apps[0]!;
  const projectId = process.env.FIREBASE_PROJECT_ID || 'treeoflife-e1838';
  try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      const parsed = fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT)
        ? JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT, 'utf8'))
        : JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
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
  } catch (err: any) {
    console.warn(`[RELEASE NOTIFY] Firebase Admin init skipped: ${err.message}`);
  }
  return null;
}

async function main() {
  const app = initAdminApp();
  const store = new DualReleaseStore(app);
  const service = new ReleaseService({
    store,
    fcmSender: createFirebaseFcmSender(app)
  });

  try {
    const release = await service.publishRelease({
      tagName: opts.tag,
      versionName: opts.versionName,
      versionCode: Number(opts.versionCode),
      minSdk: Number(opts.minSdk),
      releaseDate: new Date().toISOString(),
      releaseNotes: opts.notes,
      downloadUrl: opts.downloadUrl,
      releasePageUrl: opts.releasePageUrl,
      apkAssetName: opts.apkAssetName,
      sha256Checksum: opts.sha256,
      source: 'db'
    });

    console.log(`[RELEASE] Saved metadata for ${release.tagName} (code=${release.versionCode}).`);
    const result = await service.notifyOptedInUsers(release, { dryRun: !opts.send });
    console.log(`[RELEASE NOTIFY] Result: ${result.status}`, result.log);
  } finally {
    await closeMongo();
  }
}

main().catch(err => {
  console.error('[RELEASE NOTIFY ERROR]', err.message);
  process.exit(1);
});
