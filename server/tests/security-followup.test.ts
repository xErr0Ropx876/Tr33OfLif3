import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../src/server.js';
import { FirebaseAdminGateway, InMemoryAuthoritativeStore } from '../src/firebase-admin.js';
import { GeminiProvider, type GeminiContentCaller } from '../src/diagnosis-provider.js';
import { TreatmentRegistryService } from '../src/treatment-registry.js';
import { makeValidPngBase64, makeValidJpegBase64 } from './test-helpers.js';

async function startTestServer(app: any): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise(resolve => {
    const srv = http.createServer(app);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as any;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>(r => srv.close(() => r()))
      });
    });
  });
}

function makeThreeImages(salt = 10) {
  return [
    { angle: 'upper' as const, mimeType: 'image/png', dataBase64: makeValidPngBase64(320, 240, salt) },
    { angle: 'canopy' as const, mimeType: 'image/jpeg', dataBase64: makeValidJpegBase64(320, 240, salt + 1) },
    { angle: 'underside' as const, mimeType: 'image/png', dataBase64: makeValidPngBase64(320, 240, salt + 2) }
  ];
}

describe('Cache Invalidation, Request Coalescing, Security RBAC & Longitudinal Follow-Up', () => {
  it('invalidates context cache when crop/variety changes and coalesces concurrent identical requests', async () => {
    let callCount = 0;
    const caller: GeminiContentCaller = {
      async generateContent() {
        callCount++;
        await new Promise(r => setTimeout(r, 30));
        return {
          text: JSON.stringify({
            isPlant: true,
            crop: 'paddy',
            healthClassification: 'DISEASED',
            wholePlantAssessable: true,
            severity: 'MODERATE',
            primaryDiagnosis: {
              nameEn: 'Rice Blast',
              pathogen: 'Magnaporthe oryzae',
              type: 'fungal',
              modelConfidence: 0.88,
              symptoms: ['Spindle lesions'],
              reasoning: 'Observed on upper blade.'
            },
            visualEvidence: [],
            candidates: [],
            treatmentIds: ['tricyclazole_75_wp']
          })
        };
      }
    };

    const provider = new GeminiProvider({ caller, registry: new TreatmentRegistryService() });
    const imgs = makeThreeImages(44);

    // Concurrent identical requests must coalesce into 1 Gemini invocation
    const [r1, r2] = await Promise.all([
      provider.diagnose(imgs, { userId: 'u1', crop: 'paddy', variety: 'BPT-5204', acres: 2 }),
      provider.diagnose(imgs, { userId: 'u1', crop: 'paddy', variety: 'BPT-5204', acres: 2 })
    ]);
    assert.equal(callCount, 1);
    assert.ok(r1.trace.coalesced || r2.trace.coalesced);

    // Changing variety or userId must miss cache
    await provider.diagnose(imgs, { userId: 'u1', crop: 'paddy', variety: 'IR-64', acres: 2 });
    assert.equal(callCount, 2);

    await provider.diagnose(imgs, { userId: 'u2', crop: 'paddy', variety: 'BPT-5204', acres: 2 });
    assert.equal(callCount, 3);
  });

  it('enforces Firebase auth fail-closed 401 in production mode, cross-farmer isolation 403, and idempotent retries', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemo = process.env.ALLOW_DEMO_AUTH;
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_DEMO_AUTH = 'false';

    const store = new InMemoryAuthoritativeStore();
    const gw = new FirebaseAdminGateway(store);
    gw.setTokenVerifier(async tok => {
      if (tok === 'farmer_a') return { uid: 'uid_farmer_a', role: 'farmer' } as any;
      if (tok === 'farmer_b') return { uid: 'uid_farmer_b', role: 'farmer' } as any;
      if (tok === 'expert_u') return { uid: 'uid_expert_u', role: 'expert', permissions: ['EXPERT_REVIEW'] } as any;
      throw new Error('INVALID_TOKEN');
    });

    let geminiCalls = 0;
    const provider = new GeminiProvider({
      caller: {
        async generateContent() {
          geminiCalls++;
          return {
            text: JSON.stringify({
              isPlant: true,
              crop: 'paddy',
              healthClassification: 'DISEASED',
              wholePlantAssessable: true,
              severity: 'MODERATE',
              primaryDiagnosis: {
                nameEn: 'Rice Blast',
                pathogen: 'Magnaporthe oryzae',
                type: 'fungal',
                modelConfidence: 0.85,
                symptoms: ['Diamond lesions'],
                reasoning: 'Upper blade inspection'
              },
              treatmentIds: ['tricyclazole_75_wp']
            })
          };
        }
      }
    });

    const app = createApp({ firebase: gw, diagnosisProvider: provider });
    const srv = await startTestServer(app);

    try {
      // Unauthenticated or demo token blocked in production
      const unauth = await fetch(`${srv.baseUrl}/api/diagnose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer demo_token_bypass', 'x-demo-role': 'expert' },
        body: JSON.stringify({ images: makeThreeImages(1), crop: 'paddy' })
      });
      assert.equal(unauth.status, 401);

      // Farmer A scan with idempotency key
      const bodyPayload = JSON.stringify({
        images: makeThreeImages(5),
        crop: 'paddy',
        variety: 'BPT-5204',
        acres: 2
      });
      const resA1 = await fetch(`${srv.baseUrl}/api/diagnose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer farmer_a',
          'X-Idempotency-Key': 'idem-key-123'
        },
        body: bodyPayload
      });
      assert.equal(resA1.status, 200);
      const diagA = (await resA1.json()) as any;
      assert.ok(diagA.diagnosisId);

      // Idempotent replay returns exact same response without re-running Gemini
      const resA2 = await fetch(`${srv.baseUrl}/api/diagnose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer farmer_a',
          'X-Idempotency-Key': 'idem-key-123'
        },
        body: bodyPayload
      });
      const diagA2 = (await resA2.json()) as any;
      assert.equal(diagA2.idempotentReplay, true);
      assert.equal(diagA2.diagnosisId, diagA.diagnosisId);
      assert.equal(geminiCalls, 1);

      // Farmer B cannot read Farmer A's diagnosis (403)
      const crossRead = await fetch(`${srv.baseUrl}/api/diagnoses/${diagA.diagnosisId}?farmerUid=uid_farmer_a`, {
        headers: { Authorization: 'Bearer farmer_b' }
      });
      assert.equal(crossRead.status, 403);

      // Submit case to expert queue & verify RBAC on verdict
      const esc = await fetch(`${srv.baseUrl}/api/expert/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer farmer_a' },
        body: JSON.stringify({
          diagnosisId: diagA.diagnosisId,
          crop: 'paddy',
          variety: 'BPT-5204',
          acres: 2,
          consentGiven: true
        })
      });
      assert.equal(esc.status, 200);
      const escJson = (await esc.json()) as any;
      const caseId = escJson.case.id;

      // Farmer B cannot submit expert verdict (403)
      const nonExpVerdict = await fetch(`${srv.baseUrl}/api/expert/verdict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer farmer_b' },
        body: JSON.stringify({ caseId, verdict: 'CONFIRM', notes: 'Unauthorized attempt' })
      });
      assert.equal(nonExpVerdict.status, 403);

      // Invalid verdict enum returns 400
      const badVerdict = await fetch(`${srv.baseUrl}/api/expert/verdict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer expert_u' },
        body: JSON.stringify({ caseId, verdict: 'UNKNOWN_VERDICT', notes: 'Invalid' })
      });
      assert.equal(badVerdict.status, 400);

      // Valid expert verdict succeeds & writes audit log
      const goodVerdict = await fetch(`${srv.baseUrl}/api/expert/verdict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer expert_u' },
        body: JSON.stringify({
          caseId,
          verdict: 'CONFIRM',
          recommendedTreatmentIds: ['tricyclazole_75_wp'],
          notes: 'Lesion pattern consistent with Rice Blast; spray in evening.'
        })
      });
      assert.equal(goodVerdict.status, 200);
      assert.ok(store.auditLogs.length >= 1);

      // Longitudinal follow-up preserves original diagnosis immutably and appends follow-up
      const followUpRes = await fetch(`${srv.baseUrl}/api/diagnose/follow-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer farmer_a' },
        body: JSON.stringify({
          priorDiagnosisId: diagA.diagnosisId,
          images: makeThreeImages(99),
          daysSinceLastScan: 7
        })
      });
      assert.equal(followUpRes.status, 200);
      const fuJson = (await followUpRes.json()) as any;
      assert.equal(fuJson.priorDiagnosisId, diagA.diagnosisId);
      assert.ok(['IMPROVED', 'UNCHANGED', 'WORSENED', 'INCONCLUSIVE'].includes(fuJson.comparisonStatus));
      assert.ok(fuJson.nonCausalDisclaimer.includes('does NOT verify causal'));

      // Check Firestore saved diagnosis has ZERO raw base64 blobs
      const storedDiag = await store.getDiagnosis('uid_farmer_a', diagA.diagnosisId);
      assert.equal(JSON.stringify(storedDiag).includes('dataBase64'), false);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.ALLOW_DEMO_AUTH = prevDemo;
      await srv.close();
    }
  });
});
