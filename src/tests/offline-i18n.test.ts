import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OfflineQueueService,
  MemoryOfflineAdapter,
  OFFLINE_QUEUE_LIMITS,
  isPendingScanStale
} from '../lib/offlineStore.js';
import { resolveApiBaseUrl } from '../lib/apiClient.js';

describe('Web PWA Offline Queue Governance & HTTPS Enforcement', () => {
  it('requires explicit consent before queuing pending scan photos locally', async () => {
    const svc = new OfflineQueueService(new MemoryOfflineAdapter());
    await assert.rejects(
      () =>
        svc.queuePendingScan({
          consentGiven: false,
          idempotencyKey: 'k1',
          crop: 'paddy',
          variety: 'IR-64',
          varietySource: 'registry',
          district: 'Haveri',
          acres: 2,
          images: [{ angle: 'upper', mimeType: 'image/jpeg', dataBase64: 'AAAA' }]
        }),
      /CONSENT_REQUIRED/
    );
  });

  it('pauses stale (>24h) queued scans unless confirmed, deletes blobs on sync/cancel', async () => {
    const adapter = new MemoryOfflineAdapter();
    const svc = new OfflineQueueService(adapter);

    const queued = await svc.queuePendingScan({
      consentGiven: true,
      idempotencyKey: 'k_sync_1',
      crop: 'paddy',
      variety: 'IR-64',
      varietySource: 'registry',
      district: 'Haveri',
      acres: 2,
      images: [{ angle: 'upper', mimeType: 'image/jpeg', dataBase64: 'AAAA' }]
    });

    const futureAfter26h = Date.parse(queued.queuedAt) + OFFLINE_QUEUE_LIMITS.staleThresholdMs + 2 * 3600 * 1000;
    assert.equal(isPendingScanStale(queued, futureAfter26h), true);

    // Must skip stale scan automatically when unconfirmed
    const paused = await svc.syncPendingQueue(async () => ({ diagnosisId: 'd1' }), { nowMs: futureAfter26h });
    assert.deepEqual(paused.skippedStale, [queued.queueId]);
    assert.equal(paused.synced.length, 0);

    // Syncing once farmer confirms re-upload moves to SYNCED history and purges pending blob
    const confirmed = await svc.syncPendingQueue(
      async item => ({ diagnosisId: 'd_confirmed', crop: item.crop, diagnosticStatus: 'AI_DIAGNOSIS_COMPLETED' }),
      { allowStaleQueueIds: new Set([queued.queueId]), nowMs: futureAfter26h }
    );
    assert.deepEqual(confirmed.synced, [queued.queueId]);
    assert.equal((await svc.listPendingScans(futureAfter26h)).length, 0);
    assert.equal((await svc.listHistory()).length, 1);

    // Queue another and cancel -> blob removed immediately
    const q2 = await svc.queuePendingScan({
      consentGiven: true,
      idempotencyKey: 'k_cancel',
      crop: 'tomato',
      variety: 'Arka Rakshak',
      varietySource: 'registry',
      district: 'Haveri',
      acres: 1,
      images: [{ angle: 'upper', mimeType: 'image/jpeg', dataBase64: 'BBBB' }]
    });
    await svc.cancelPendingScan(q2.queueId);
    assert.equal((await svc.listPendingScans()).length, 0);
  });

  it('rejects plain HTTP endpoints in production mode while permitting localhost in dev', () => {
    assert.equal(resolveApiBaseUrl('http://localhost:3001', true), 'http://localhost:3001');
    assert.throws(() => resolveApiBaseUrl('http://api.example.com', false), /HTTPS is required/);
    assert.equal(resolveApiBaseUrl('https://api.treeoflife.example.com/', false), 'https://api.treeoflife.example.com');
  });

  it('maintains 1:1 localization key parity between en.json and kn.json', () => {
    const en = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/i18n/en.json'), 'utf8'));
    const kn = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/i18n/kn.json'), 'utf8'));
    assert.deepEqual(Object.keys(en).sort(), Object.keys(kn).sort());
  });
});
