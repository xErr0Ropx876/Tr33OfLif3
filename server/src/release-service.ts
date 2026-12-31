import axios from 'axios';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { connectMongo, getMongoDb } from './mongo-client.js';
import { resolveDbConfig, sanitizeForPersistence } from './persistence-utils.js';

export const DEFAULT_GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/xErr0Ropx876/Tr33OfLif3/releases/latest';
export const DEFAULT_FCM_RELEASE_TOPIC = 'app_releases';

export const ReleaseMetadataSchema = z.object({
  tagName: z.string().regex(/^v?\d+\.\d+\.\d+$/, 'tagName must look like v1.2.0'),
  versionName: z.string().regex(/^\d+\.\d+\.\d+$/, 'versionName must be semver (e.g. 1.2.0)'),
  versionCode: z.number().int().positive(),
  minSdk: z.number().int().min(1).max(100).default(24),
  releaseDate: z.string().min(1),
  releaseNotes: z.string().max(4000).default(''),
  downloadUrl: z.string().url(),
  releasePageUrl: z.string().url(),
  apkAssetName: z.string().optional(),
  sha256Checksum: z.string().optional(),
  source: z.enum(['db', 'github', 'env']).default('db')
});

export type ReleaseMetadata = z.infer<typeof ReleaseMetadataSchema>;

export interface NotificationTokenRecord {
  token: string;
  uid: string;
  optedIn: boolean;
  topic: string;
  appVersionCode?: number;
  platform: 'android' | 'web';
  updatedAt: string;
  invalidatedAt?: string | null;
}

export interface ReleaseNotificationLog {
  id: string; // versionCode_<tagName>
  versionCode: number;
  versionName: string;
  tagName: string;
  topic: string;
  sentAt: string;
  status: 'SENT' | 'DRY_RUN' | 'FAILED';
  messageId?: string | null;
  error?: string | null;
}

export type UpdateAvailabilityStatus =
  | 'UPDATE_AVAILABLE'
  | 'UP_TO_DATE'
  | 'UNSUPPORTED_DEVICE'
  | 'UNAVAILABLE';

export interface UpdateEvaluationResult {
  status: UpdateAvailabilityStatus;
  currentVersionCode: number;
  currentVersionName: string;
  latestRelease: ReleaseMetadata | null;
  message: string;
}

export function isValidHttpsReleaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  const m = cleaned.match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

/**
 * Returns -1 if a < b, 0 if a == b, 1 if a > b.
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return String(a).localeCompare(String(b));
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Pure update-availability evaluation matching Android client behavior.
 */
export function evaluateUpdateAvailability(params: {
  currentVersionCode: number;
  currentVersionName: string;
  deviceSdk?: number;
  latestRelease: ReleaseMetadata | null;
}): UpdateEvaluationResult {
  const { currentVersionCode, currentVersionName, deviceSdk, latestRelease } = params;
  if (!latestRelease) {
    return {
      status: 'UNAVAILABLE',
      currentVersionCode,
      currentVersionName,
      latestRelease: null,
      message: 'Release information is currently unavailable.'
    };
  }

  if (!isValidHttpsReleaseUrl(latestRelease.downloadUrl) || !isValidHttpsReleaseUrl(latestRelease.releasePageUrl)) {
    return {
      status: 'UNAVAILABLE',
      currentVersionCode,
      currentVersionName,
      latestRelease: null,
      message: 'Release URL rejected because it is not HTTPS.'
    };
  }

  const isNewer =
    latestRelease.versionCode > currentVersionCode ||
    (latestRelease.versionCode === currentVersionCode &&
      compareVersions(latestRelease.versionName, currentVersionName) > 0);

  if (!isNewer) {
    return {
      status: 'UP_TO_DATE',
      currentVersionCode,
      currentVersionName,
      latestRelease,
      message: `You are already on the latest version (v${currentVersionName}).`
    };
  }

  if (deviceSdk !== undefined && deviceSdk < latestRelease.minSdk) {
    return {
      status: 'UNSUPPORTED_DEVICE',
      currentVersionCode,
      currentVersionName,
      latestRelease,
      message: `Version v${latestRelease.versionName} requires Android API ${latestRelease.minSdk}+ (this device is API ${deviceSdk}).`
    };
  }

  return {
    status: 'UPDATE_AVAILABLE',
    currentVersionCode,
    currentVersionName,
    latestRelease,
    message: `Tree of Life v${latestRelease.versionName} is available to download.`
  };
}

export interface ReleasePersistenceAdapter {
  saveRelease(release: ReleaseMetadata): Promise<void>;
  getLatestRelease(): Promise<ReleaseMetadata | null>;
  getNotificationLog(versionCode: number, tagName: string): Promise<ReleaseNotificationLog | null>;
  saveNotificationLog(log: ReleaseNotificationLog): Promise<void>;
  upsertDeviceToken(record: NotificationTokenRecord): Promise<void>;
  deleteDeviceToken(uid: string, token?: string): Promise<number>;
  markTokenInvalid(token: string): Promise<void>;
}

export class InMemoryReleaseStore implements ReleasePersistenceAdapter {
  public releases = new Map<string, ReleaseMetadata>();
  public logs = new Map<string, ReleaseNotificationLog>();
  public tokens = new Map<string, NotificationTokenRecord>();

  async saveRelease(release: ReleaseMetadata): Promise<void> {
    this.releases.set(`${release.versionCode}_${release.tagName}`, structuredClone(release));
  }

  async getLatestRelease(): Promise<ReleaseMetadata | null> {
    const all = Array.from(this.releases.values()).sort((a, b) => b.versionCode - a.versionCode);
    return all[0] ? structuredClone(all[0]) : null;
  }

  async getNotificationLog(versionCode: number, tagName: string): Promise<ReleaseNotificationLog | null> {
    const id = `${versionCode}_${tagName}`;
    return this.logs.get(id) ? structuredClone(this.logs.get(id)!) : null;
  }

  async saveNotificationLog(log: ReleaseNotificationLog): Promise<void> {
    this.logs.set(log.id, structuredClone(log));
  }

  async upsertDeviceToken(record: NotificationTokenRecord): Promise<void> {
    this.tokens.set(record.token, structuredClone(record));
  }

  async deleteDeviceToken(uid: string, token?: string): Promise<number> {
    let count = 0;
    for (const [k, rec] of Array.from(this.tokens.entries())) {
      if (rec.uid === uid && (!token || rec.token === token)) {
        this.tokens.delete(k);
        count++;
      }
    }
    return count;
  }

  async markTokenInvalid(token: string): Promise<void> {
    const existing = this.tokens.get(token);
    if (existing) {
      existing.optedIn = false;
      existing.invalidatedAt = new Date().toISOString();
    }
  }
}

export class DualReleaseStore implements ReleasePersistenceAdapter {
  private readonly fbDb: FirebaseFirestore.Firestore | null;
  private readonly useMongo: boolean;
  private readonly fallbackMemory = new InMemoryReleaseStore();

  constructor(fbApp?: admin.app.App | null) {
    const cfg = resolveDbConfig();
    const dbId = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';
    this.fbDb =
      fbApp && (cfg.mode === 'firebase' || cfg.mode === 'dual')
        ? dbId
          ? getFirestore(fbApp, dbId)
          : getFirestore(fbApp)
        : null;
    this.useMongo = Boolean(cfg.mongoUri && (cfg.mode === 'mongo' || cfg.mode === 'dual'));
  }

  private async mongo(): Promise<Db | null> {
    if (!this.useMongo) return null;
    const db = getMongoDb();
    if (db) return db;
    return connectMongo().catch(() => null);
  }

  async saveRelease(release: ReleaseMetadata): Promise<void> {
    const clean = sanitizeForPersistence(release);
    const id = `${release.versionCode}_${release.tagName}`;
    await this.fallbackMemory.saveRelease(release);

    if (this.fbDb) {
      await Promise.all([
        this.fbDb.collection('appReleases').doc(id).set(clean, { merge: true }),
        this.fbDb.collection('appReleases').doc('latest').set(clean, { merge: true })
      ]).catch(() => {});
    }

    const mdb = await this.mongo();
    if (mdb) {
      await Promise.all([
        mdb.collection<any>('app_releases').updateOne({ _id: id }, { $set: clean }, { upsert: true }),
        mdb.collection<any>('app_releases').updateOne({ _id: 'latest' }, { $set: clean }, { upsert: true })
      ]).catch(() => {});
    }
  }

  async getLatestRelease(): Promise<ReleaseMetadata | null> {
    if (this.fbDb) {
      try {
        const snap = await this.fbDb.collection('appReleases').doc('latest').get();
        if (snap.exists) return snap.data() as ReleaseMetadata;
      } catch {}
    }

    const mdb = await this.mongo();
    if (mdb) {
      try {
        const doc = await mdb.collection<any>('app_releases').findOne({ _id: 'latest' });
        if (doc) {
          const { _id, ...rest } = doc;
          return rest as ReleaseMetadata;
        }
      } catch {}
    }

    return this.fallbackMemory.getLatestRelease();
  }

  async getNotificationLog(versionCode: number, tagName: string): Promise<ReleaseNotificationLog | null> {
    const id = `${versionCode}_${tagName}`;
    if (this.fbDb) {
      try {
        const snap = await this.fbDb.collection('releaseNotificationLogs').doc(id).get();
        if (snap.exists) return snap.data() as ReleaseNotificationLog;
      } catch {}
    }

    const mdb = await this.mongo();
    if (mdb) {
      try {
        const doc = await mdb.collection<any>('release_notification_logs').findOne({ _id: id });
        if (doc) {
          const { _id, ...rest } = doc;
          return rest as ReleaseNotificationLog;
        }
      } catch {}
    }

    return this.fallbackMemory.getNotificationLog(versionCode, tagName);
  }

  async saveNotificationLog(log: ReleaseNotificationLog): Promise<void> {
    const clean = sanitizeForPersistence(log);
    await this.fallbackMemory.saveNotificationLog(log);

    if (this.fbDb) {
      await this.fbDb.collection('releaseNotificationLogs').doc(log.id).set(clean, { merge: true }).catch(() => {});
    }

    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection<any>('release_notification_logs')
        .updateOne({ _id: log.id }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }

  async upsertDeviceToken(record: NotificationTokenRecord): Promise<void> {
    const clean = sanitizeForPersistence(record);
    await this.fallbackMemory.upsertDeviceToken(record);
    const key = Buffer.from(record.token).toString('base64url').slice(0, 120);

    if (this.fbDb) {
      await this.fbDb.collection('notificationTokens').doc(key).set(clean, { merge: true }).catch(() => {});
    }

    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection<any>('notification_tokens')
        .updateOne({ _id: key }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }

  async deleteDeviceToken(uid: string, token?: string): Promise<number> {
    let deleted = await this.fallbackMemory.deleteDeviceToken(uid, token);
    if (this.fbDb) {
      try {
        let q: FirebaseFirestore.Query = this.fbDb.collection('notificationTokens').where('uid', '==', uid);
        if (token) q = q.where('token', '==', token);
        const snap = await q.get();
        if (!snap.empty) {
          const b = this.fbDb.batch();
          snap.docs.forEach(d => b.delete(d.ref));
          await b.commit();
          deleted = Math.max(deleted, snap.size);
        }
      } catch {}
    }

    const mdb = await this.mongo();
    if (mdb) {
      try {
        const res = await mdb
          .collection<any>('notification_tokens')
          .deleteMany(token ? { uid, token } : { uid });
        deleted = Math.max(deleted, res.deletedCount || 0);
      } catch {}
    }
    return deleted;
  }

  async markTokenInvalid(token: string): Promise<void> {
    await this.fallbackMemory.markTokenInvalid(token);
    const now = new Date().toISOString();
    const key = Buffer.from(token).toString('base64url').slice(0, 120);
    if (this.fbDb) {
      await this.fbDb
        .collection('notificationTokens')
        .doc(key)
        .set({ optedIn: false, invalidatedAt: now }, { merge: true })
        .catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection<any>('notification_tokens')
        .updateOne({ _id: key }, { $set: { optedIn: false, invalidatedAt: now } })
        .catch(() => {});
    }
  }
}

export interface FcmSender {
  sendToTopic(params: {
    topic: string;
    title: string;
    body: string;
    data: Record<string, string>;
  }): Promise<string>;
}

export class ReleaseService {
  private readonly store: ReleasePersistenceAdapter;
  private readonly fcmSender: FcmSender | null;
  private readonly topic: string;
  private githubCache: { expiresAt: number; data: ReleaseMetadata } | null = null;

  constructor(options: {
    store: ReleasePersistenceAdapter;
    fcmSender?: FcmSender | null;
    topic?: string;
  }) {
    this.store = options.store;
    this.fcmSender = options.fcmSender || null;
    this.topic = options.topic || process.env.FCM_RELEASE_TOPIC || DEFAULT_FCM_RELEASE_TOPIC;
  }

  async getLatestRelease(refresh = false): Promise<ReleaseMetadata | null> {
    const stored = await this.store.getLatestRelease();
    if (stored) return stored;

    if (!refresh && this.githubCache && this.githubCache.expiresAt > Date.now()) {
      return this.githubCache.data;
    }

    const ghUrl = process.env.GITHUB_RELEASES_API_URL || DEFAULT_GITHUB_RELEASES_API_URL;
    if (!isValidHttpsReleaseUrl(ghUrl)) return null;

    try {
      const resp = await axios.get(ghUrl, {
        timeout: 5000,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'TreeOfLife-KrishiOS/1.0'
        }
      });
      const tag = String(resp.data?.tag_name || '').trim();
      const versionName = tag.replace(/^v/i, '');
      const parsedSemver = parseSemver(versionName);
      if (!parsedSemver) return null;

      // Parse versionCode from release body (`- **Version Code:** \`N\``) or derive monotonic integer
      const bodyStr = String(resp.data?.body || '');
      const vcMatch = bodyStr.match(/Version Code:\*?\*?\s*`?(\d+)`?/i);
      const versionCode = vcMatch ? Number(vcMatch[1]) : parsedSemver[0] * 10000 + parsedSemver[1] * 100 + parsedSemver[2];
      const minSdkMatch = bodyStr.match(/minSdk:\*?\*?\s*`?(\d+)`?/i);
      const minSdk = minSdkMatch ? Number(minSdkMatch[1]) : 24;

      const apkAsset = Array.isArray(resp.data?.assets)
        ? resp.data.assets.find((a: any) => String(a?.name || '').endsWith('.apk'))
        : null;
      const releasePageUrl = String(resp.data?.html_url || '');
      const downloadUrl = String(apkAsset?.browser_download_url || releasePageUrl);
      if (!isValidHttpsReleaseUrl(downloadUrl) || !isValidHttpsReleaseUrl(releasePageUrl)) return null;

      const parsed: ReleaseMetadata = {
        tagName: tag,
        versionName,
        versionCode,
        minSdk,
        releaseDate: String(resp.data?.published_at || new Date().toISOString()),
        releaseNotes: bodyStr.slice(0, 2000),
        downloadUrl,
        releasePageUrl,
        apkAssetName: apkAsset?.name,
        source: 'github'
      };
      this.githubCache = { expiresAt: Date.now() + 5 * 60_000, data: parsed };
      return parsed;
    } catch {
      return null;
    }
  }

  async publishRelease(raw: ReleaseMetadata): Promise<ReleaseMetadata> {
    const validated = ReleaseMetadataSchema.parse(raw);
    if (!isValidHttpsReleaseUrl(validated.downloadUrl) || !isValidHttpsReleaseUrl(validated.releasePageUrl)) {
      throw new Error('RELEASE_URL_MUST_BE_HTTPS');
    }
    await this.store.saveRelease(validated);
    return validated;
  }

  async notifyOptedInUsers(
    release: ReleaseMetadata,
    options: { dryRun?: boolean } = {}
  ): Promise<{ status: 'SENT' | 'DRY_RUN' | 'ALREADY_NOTIFIED' | 'FCM_UNAVAILABLE'; log: ReleaseNotificationLog }> {
    const existing = await this.store.getNotificationLog(release.versionCode, release.tagName);
    if (existing && existing.status === 'SENT') {
      return { status: 'ALREADY_NOTIFIED', log: existing };
    }

    const dryRun = options.dryRun !== false || process.env.SEND_RELEASE_NOTIFICATION !== 'true';
    const logId = `${release.versionCode}_${release.tagName}`;

    if (dryRun) {
      const log: ReleaseNotificationLog = {
        id: logId,
        versionCode: release.versionCode,
        versionName: release.versionName,
        tagName: release.tagName,
        topic: this.topic,
        sentAt: new Date().toISOString(),
        status: 'DRY_RUN',
        messageId: null
      };
      await this.store.saveNotificationLog(log);
      return { status: 'DRY_RUN', log };
    }

    if (!this.fcmSender) {
      const log: ReleaseNotificationLog = {
        id: logId,
        versionCode: release.versionCode,
        versionName: release.versionName,
        tagName: release.tagName,
        topic: this.topic,
        sentAt: new Date().toISOString(),
        status: 'FAILED',
        error: 'FCM sender not configured'
      };
      await this.store.saveNotificationLog(log);
      return { status: 'FCM_UNAVAILABLE', log };
    }

    const title = `Tree of Life ${release.tagName} Available`;
    const body = `A new version (v${release.versionName}) is ready on GitHub Releases. Tap to review and download.`;

    const messageId = await this.fcmSender.sendToTopic({
      topic: this.topic,
      title,
      body,
      data: {
        type: 'app_release',
        tagName: release.tagName,
        versionName: release.versionName,
        versionCode: String(release.versionCode),
        releasePageUrl: release.releasePageUrl,
        downloadUrl: release.downloadUrl
      }
    });

    const log: ReleaseNotificationLog = {
      id: logId,
      versionCode: release.versionCode,
      versionName: release.versionName,
      tagName: release.tagName,
      topic: this.topic,
      sentAt: new Date().toISOString(),
      status: 'SENT',
      messageId
    };
    await this.store.saveNotificationLog(log);
    return { status: 'SENT', log };
  }

  async registerNotificationToken(params: {
    uid: string;
    token: string;
    optedIn: boolean;
    appVersionCode?: number;
    platform?: 'android' | 'web';
  }): Promise<NotificationTokenRecord> {
    if (!params.token || params.token.trim().length < 10) {
      throw new Error('INVALID_FCM_TOKEN');
    }
    const record: NotificationTokenRecord = {
      uid: params.uid,
      token: params.token.trim(),
      optedIn: params.optedIn,
      topic: this.topic,
      appVersionCode: params.appVersionCode,
      platform: params.platform || 'android',
      updatedAt: new Date().toISOString(),
      invalidatedAt: null
    };
    await this.store.upsertDeviceToken(record);
    return record;
  }

  async optOutAndDeleteToken(uid: string, token?: string): Promise<number> {
    return this.store.deleteDeviceToken(uid, token);
  }
}

export function createFirebaseFcmSender(app: admin.app.App | null): FcmSender | null {
  if (!app) return null;
  return {
    async sendToTopic({ topic, title, body, data }) {
      return admin.messaging(app).send({
        topic,
        notification: { title, body },
        data,
        android: {
          priority: 'normal',
          notification: {
            channelId: 'app_updates'
          }
        }
      });
    }
  };
}
