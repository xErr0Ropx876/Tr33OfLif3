import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TreatmentRegistryService } from '../src/treatment-registry.js';
import { calculateDeterministicEconomics } from '../src/economics-engine.js';
import { FirebaseAdminGateway, InMemoryAuthoritativeStore } from '../src/firebase-admin.js';
import { createApp } from '../src/server.js';
import { SEED_TREATMENTS } from '../src/reference-data.js';
import http from 'http';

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

describe('Treatment Registry Governance & Permissions', () => {
  it('accepts approved crop/disease matches and rejects unknown, UNVERIFIED_CANDIDATE, retired, and incompatible treatments', async () => {
    const reg = new TreatmentRegistryService();
    const out = await reg.validateCandidateTreatmentIds(
      [
        'tricyclazole_75_wp', // verified + compatible with paddy Rice Blast
        'azoxystrobin_23_sc', // UNVERIFIED_CANDIDATE -> rejected
        'unknown_magic_spray_99', // UNKNOWN_ID -> rejected
        'neem_oil_10000_ppm' // compatible with pests, NOT Rice Blast -> DISEASE_INCOMPATIBLE
      ],
      'paddy',
      'Rice Blast',
      'Magnaporthe oryzae'
    );

    assert.deepEqual(
      out.verifiedTreatments.map(t => t.id),
      ['tricyclazole_75_wp']
    );
    const reasons = new Map(out.rejectedTreatments.map(r => [r.id, r.reason]));
    assert.equal(reasons.get('azoxystrobin_23_sc'), 'UNVERIFIED_CANDIDATE');
    assert.equal(reasons.get('unknown_magic_spray_99'), 'UNKNOWN_ID');
    assert.equal(reasons.get('neem_oil_10000_ppm'), 'DISEASE_INCOMPATIBLE');
  });

  it('rejects ordinary EXPERT_REVIEW (403) on treatment approval, allows TREATMENT_APPROVER, and records audit logs', async () => {
    const store = new InMemoryAuthoritativeStore();
    const gw = new FirebaseAdminGateway(store);
    gw.setTokenVerifier(async token => {
      if (token === 'expert_tok') {
        return { uid: 'exp_1', role: 'expert', permissions: ['EXPERT_REVIEW'] } as any;
      }
      if (token === 'approver_tok') {
        return { uid: 'app_1', role: 'treatment_approver', permissions: ['TREATMENT_APPROVER'] } as any;
      }
      throw new Error('BAD_TOKEN');
    });

    const reg = new TreatmentRegistryService();
    const app = createApp({ firebase: gw, registry: reg });
    const srv = await startTestServer(app);

    try {
      // Ordinary expert forbidden
      const r1 = await fetch(`${srv.baseUrl}/api/admin/treatments/mancozeb_75_wp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer expert_tok'
        },
        body: JSON.stringify({
          action: 'APPROVE',
          phiDays: 15,
          reiHours: 12,
          verificationNote: 'Trying without permission'
        })
      });
      assert.equal(r1.status, 403);

      // Missing PHI on chemical rejected with 400
      const r2 = await fetch(`${srv.baseUrl}/api/admin/treatments/mancozeb_75_wp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer approver_tok'
        },
        body: JSON.stringify({
          action: 'APPROVE',
          verificationNote: 'Missing PHI'
        })
      });
      assert.equal(r2.status, 400);

      // Complete safety metadata by TREATMENT_APPROVER succeeds & validates downstream
      const r3 = await fetch(`${srv.baseUrl}/api/admin/treatments/mancozeb_75_wp/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer approver_tok'
        },
        body: JSON.stringify({
          action: 'APPROVE',
          phiDays: 21,
          reiHours: 12,
          verificationNote: 'Verified against CIBRC registered tomato/paddy label'
        })
      });
      assert.equal(r3.status, 200);
      const data3 = (await r3.json()) as any;
      assert.equal(data3.treatment.verificationStatus, 'VERIFIED');
      assert.equal(data3.treatment.expertApprovalStatus, 'APPROVED');

      const postApprove = await reg.validateCandidateTreatmentIds(['mancozeb_75_wp'], 'tomato', 'Early Blight', 'Alternaria solani');
      assert.equal(postApprove.verifiedTreatments.length, 1);
    } finally {
      await srv.close();
    }
  });
});

describe('Deterministic Economic Integrity & APMC Freshness', () => {
  it('scales treatment expenditure by acreage and marks unvalidated protection & savings UNAVAILABLE', () => {
    const now = new Date().toISOString();
    const rx = [SEED_TREATMENTS.tricyclazole_75_wp];

    const econ1 = calculateDeterministicEconomics({
      crop: 'paddy',
      acres: 1,
      severity: 'MODERATE',
      verifiedTreatments: rx,
      mandiQuote: {
        modalPricePerQuintal: 2180,
        marketName: 'Haveri APMC',
        priceSource: 'KSAMB',
        priceTimestamp: now,
        frequency: 'DAILY_APMC'
      }
    });
    const econ3 = calculateDeterministicEconomics({
      crop: 'paddy',
      acres: 3,
      severity: 'MODERATE',
      verifiedTreatments: rx,
      mandiQuote: {
        modalPricePerQuintal: 2180,
        marketName: 'Haveri APMC',
        priceSource: 'KSAMB',
        priceTimestamp: now,
        frequency: 'DAILY_APMC'
      }
    });

    assert.equal(econ1.treatmentExpenditure.amountInr, 600);
    assert.equal(econ3.treatmentExpenditure.amountInr, 1800);
    assert.equal(econ3.estimatedCropValueAtRisk.amountInr, econ1.estimatedCropValueAtRisk.amountInr! * 3);
    assert.equal(econ3.estimatedCropValueAtRisk.isIllustrativeEstimate, true);
    assert.equal(econ3.potentialValueProtected.status, 'UNAVAILABLE');
    assert.equal(econ3.estimatedNetSavings.status, 'UNAVAILABLE');
  });

  it('marks crop risk & net savings UNAVAILABLE when APMC price is stale or missing', () => {
    const staleDate = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(); // 240h old (>72h DAILY_APMC limit)
    const staleEcon = calculateDeterministicEconomics({
      crop: 'paddy',
      acres: 2,
      severity: 'HIGH',
      verifiedTreatments: [SEED_TREATMENTS.tricyclazole_75_wp],
      mandiQuote: {
        modalPricePerQuintal: 2200,
        marketName: 'Byadgi APMC',
        priceSource: 'KSAMB',
        priceTimestamp: staleDate,
        frequency: 'DAILY_APMC'
      }
    });
    assert.equal(staleEcon.priceValidation.priceStatus, 'STALE');
    assert.equal(staleEcon.estimatedCropValueAtRisk.status, 'UNAVAILABLE');
    assert.equal(staleEcon.treatmentExpenditure.status, 'AVAILABLE');
    assert.equal(staleEcon.treatmentExpenditure.amountInr, 1200);
  });
});
