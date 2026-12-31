import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import {
  compareVersions,
  evaluateUpdateAvailability,
  InMemoryReleaseStore,
  isValidHttpsReleaseUrl,
  parseSemver,
  ReleaseMetadata,
  ReleaseService
} from '../src/release-service.js';
import { FirebaseAdminGateway, InMemoryAuthoritativeStore } from '../src/firebase-admin.js';
import { createApp } from '../src/server.js';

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

function makeSampleRelease(overrides: Partial<ReleaseMetadata> = {}): ReleaseMetadata {
  return {
    tagName: 'v1.2.0',
    versionName: '1.2.0',
    versionCode: 12,
    minSdk: 24,
    releaseDate: '2026-12-31T10:00:00Z',
    releaseNotes: 'Nearby APMC market discovery and historical crop trends.',
    downloadUrl: 'https://github.com/xErr0Ropx876/Tr33OfLif3/releases/download/v1.2.0/app-release.apk',
    releasePageUrl: 'https://github.com/xErr0Ropx876/Tr33OfLif3/releases/tag/v1.2.0',
    apkAssetName: 'app-release.apk',
    source: 'db',
    ...overrides
  };
}

describe('Android Release Metadata, Update Evaluation & FCM Duplicate Protection', () => {
  it('parses and compares semantic versions reliably', () => {
    assert.deepEqual(parseSemver('v1.2.0'), [1, 2, 0]);
    assert.deepEqual(parseSemver('2.5'), [2, 5, 0]);
    assert.equal(parseSemver('invalid'), null);

    assert.equal(compareVersions('1.0.0', '1.0.1'), -1);
    assert.equal(compareVersions('1.10.0', '1.2.9'), 1);
    assert.equal(compareVersions('v1.2.0', '1.2.0'), 0);
    assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
  });

  it('strictly enforces HTTPS for release URLs', () => {
    assert.equal(isValidHttpsReleaseUrl('https://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest'), true);
    assert.equal(isValidHttpsReleaseUrl('http://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest'), false);
    assert.equal(isValidHttpsReleaseUrl('javascript:alert(1)'), false);
    assert.equal(isValidHttpsReleaseUrl('not-a-url'), false);
  });

  it('evaluates all four update availability states correctly', () => {
    const latest = makeSampleRelease();

    const available = evaluateUpdateAvailability({
      currentVersionCode: 1,
      currentVersionName: '1.0.0',
      deviceSdk: 34,
      latestRelease: latest
    });
    assert.equal(available.status, 'UPDATE_AVAILABLE');

    const upToDate = evaluateUpdateAvailability({
      currentVersionCode: 12,
      currentVersionName: '1.2.0',
      deviceSdk: 34,
      latestRelease: latest
    });
    assert.equal(upToDate.status, 'UP_TO_DATE');

    const ahead = evaluateUpdateAvailability({
      currentVersionCode: 15,
      currentVersionName: '1.3.0',
      deviceSdk: 34,
      latestRelease: latest
    });
    assert.equal(ahead.status, 'UP_TO_DATE');

    const unsupported = evaluateUpdateAvailability({
      currentVersionCode: 1,
      currentVersionName: '1.0.0',
      deviceSdk: 23,
      latestRelease: makeSampleRelease({ minSdk: 24 })
    });
    assert.equal(unsupported.status, 'UNSUPPORTED_DEVICE');

    const unavailable = evaluateUpdateAvailability({
      currentVersionCode: 1,
      currentVersionName: '1.0.0',
      deviceSdk: 34,
      latestRelease: null
    });
    assert.equal(unavailable.status, 'UNAVAILABLE');

    const insecure = evaluateUpdateAvailability({
      currentVersionCode: 1,
      currentVersionName: '1.0.0',
      deviceSdk: 34,
      latestRelease: makeSampleRelease({ downloadUrl: 'http://example.com/app.apk' })
    });
    assert.equal(insecure.status, 'UNAVAILABLE');
  });

  it('defaults to DRY_RUN and prevents duplicate SENT notifications for the same version', async () => {
    const store = new InMemoryReleaseStore();
    let sendCount = 0;
    const service = new ReleaseService({
      store,
      fcmSender: {
        async sendToTopic() {
          sendCount++;
          return `msg-${sendCount}`;
        }
      },
      topic: 'app_releases'
    });

    const release = await service.publishRelease(makeSampleRelease());

    // Without dryRun:false AND SEND_RELEASE_NOTIFICATION=true, stays DRY_RUN
    const prevEnv = process.env.SEND_RELEASE_NOTIFICATION;
    delete process.env.SEND_RELEASE_NOTIFICATION;
    try {
      const dry = await service.notifyOptedInUsers(release, { dryRun: true });
      assert.equal(dry.status, 'DRY_RUN');
      assert.equal(sendCount, 0);

      // Even if dryRun:false, env safety guard prevents accidental real send
      const blocked = await service.notifyOptedInUsers(release, { dryRun: false });
      assert.equal(blocked.status, 'DRY_RUN');
      assert.equal(sendCount, 0);

      // Enable env guard -> sends once
      process.env.SEND_RELEASE_NOTIFICATION = 'true';
      const first = await service.notifyOptedInUsers(release, { dryRun: false });
      assert.equal(first.status, 'SENT');
      assert.equal(sendCount, 1);

      // Calling again for the exact same versionCode + tagName is blocked
      const duplicate = await service.notifyOptedInUsers(release, { dryRun: false });
      assert.equal(duplicate.status, 'ALREADY_NOTIFIED');
      assert.equal(sendCount, 1);
    } finally {
      if (prevEnv === undefined) delete process.env.SEND_RELEASE_NOTIFICATION;
      else process.env.SEND_RELEASE_NOTIFICATION = prevEnv;
    }
  });

  it('registers, opts out, and invalidates FCM device tokens securely', async () => {
    const store = new InMemoryReleaseStore();
    const service = new ReleaseService({ store });

    await assert.rejects(() =>
      service.registerNotificationToken({ uid: 'u1', token: 'short', optedIn: true })
    );

    const rec = await service.registerNotificationToken({
      uid: 'u1',
      token: 'fcm_token_abcdef1234567890',
      optedIn: true,
      appVersionCode: 1
    });
    assert.equal(rec.topic, 'app_releases');
    assert.equal(rec.optedIn, true);

    await store.markTokenInvalid(rec.token);
    assert.equal(store.tokens.get(rec.token)?.optedIn, false);
    assert.ok(store.tokens.get(rec.token)?.invalidatedAt);

    const deleted = await service.optOutAndDeleteToken('u1', rec.token);
    assert.equal(deleted, 1);
    assert.equal(store.tokens.size, 0);
  });

  it('serves HTTP release check, token opt-in/out, and enforces ADMIN RBAC on publish', async () => {
    const releaseStore = new InMemoryReleaseStore();
    const releaseService = new ReleaseService({ store: releaseStore });
    const gw = new FirebaseAdminGateway(new InMemoryAuthoritativeStore());
    gw.setTokenVerifier(async token => {
      if (token === 'farmer_tok') {
        return { uid: 'farmer_1', role: 'farmer', permissions: ['FARMER_READ_WRITE'] } as any;
      }
      if (token === 'admin_tok') {
        return { uid: 'admin_1', role: 'admin', permissions: ['ADMIN'] } as any;
      }
      throw new Error('BAD_TOKEN');
    });

    const app = createApp({ firebase: gw, releaseService });
    const srv = await startTestServer(app);
    try {
      // Non-admin forbidden from publishing release metadata
      const forbidden = await fetch(`${srv.baseUrl}/api/admin/app-release/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer farmer_tok'
        },
        body: JSON.stringify(makeSampleRelease())
      });
      assert.equal(forbidden.status, 403);

      // Admin publishes with dryRun default
      const published = await fetch(`${srv.baseUrl}/api/admin/app-release/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin_tok'
        },
        body: JSON.stringify({ ...makeSampleRelease(), sendNotification: true })
      });
      assert.equal(published.status, 200);
      const pubJson = (await published.json()) as any;
      assert.equal(pubJson.status, 'PUBLISHED');
      assert.equal(pubJson.notification?.status, 'DRY_RUN');

      // Client checks update availability
      const checkRes = await fetch(
        `${srv.baseUrl}/api/app-release/latest?currentVersionCode=1&currentVersionName=1.0.0&deviceSdk=34`
      );
      assert.equal(checkRes.status, 200);
      const checkJson = (await checkRes.json()) as any;
      assert.equal(checkJson.latest.tagName, 'v1.2.0');
      assert.equal(checkJson.updateEvaluation.status, 'UPDATE_AVAILABLE');

      // Farmer registers and then deletes notification token
      const regRes = await fetch(`${srv.baseUrl}/api/app-release/notifications/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer farmer_tok'
        },
        body: JSON.stringify({
          token: 'android_fcm_tok_9876543210',
          optedIn: true,
          appVersionCode: 1,
          platform: 'android'
        })
      });
      assert.equal(regRes.status, 200);
      assert.equal((await regRes.json()).optedIn, true);

      const delRes = await fetch(
        `${srv.baseUrl}/api/app-release/notifications/token?token=android_fcm_tok_9876543210`,
        {
          method: 'DELETE',
          headers: { Authorization: 'Bearer farmer_tok' }
        }
      );
      assert.equal(delRes.status, 200);
      assert.equal((await delRes.json()).deletedCount, 1);
    } finally {
      await srv.close();
    }
  });
});
