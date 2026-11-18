import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const indexesPath = path.resolve(process.cwd(), 'firestore.indexes.json');

describe('Firestore Security Rules & Indexes Governance Verification', () => {
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  const indexesJson = JSON.parse(fs.readFileSync(indexesPath, 'utf8'));

  it('locks client writes on authoritative diagnosis and followUp subcollections', () => {
    assert.match(
      rulesText,
      /match \/diagnoses\/\{diagnosisId\}\s*\{[^}]*allow read:\s*if isOwner\(userId\);\s*allow write:\s*if false;/s
    );
    assert.match(
      rulesText,
      /match \/followUps\/\{followUpId\}\s*\{[^}]*allow read:\s*if isOwner\(userId\);\s*allow write:\s*if false;/s
    );
  });

  it('locks /treatmentRegistry, /auditLogs, and /idempotencyKeys against all client writes', () => {
    assert.match(
      rulesText,
      /match \/treatmentRegistry\/\{treatmentId\}\s*\{[^}]*allow read:\s*if isAuthenticated\(\);\s*allow write:\s*if false;/s
    );
    assert.match(
      rulesText,
      /match \/auditLogs\/\{logId\}\s*\{[^}]*allow read:\s*if isAdmin\(\);\s*allow write:\s*if false;/s
    );
    assert.match(
      rulesText,
      /match \/idempotencyKeys\/\{docId\}\s*\{[^}]*allow read, write:\s*if false;/s
    );
  });

  it('enforces owner & granular EXPERT_REVIEW checks on /expertCases', () => {
    assert.match(rulesText, /function isExpertReviewer\(\)/);
    assert.match(rulesText, /'EXPERT_REVIEW' in request\.auth\.token\.permissions/);
    assert.match(
      rulesText,
      /match \/expertCases\/\{caseId\}\s*\{[^}]*allow read:\s*if isAuthenticated\(\) && \(resource\.data\.farmerUid == request\.auth\.uid \|\| isExpertReviewer\(\)\);\s*allow update:\s*if isExpertReviewer\(\);\s*allow delete:\s*if false;/s
    );
  });

  it('defines required composite indexes for expertCases and diagnoses', () => {
    const groups = new Set((indexesJson.indexes || []).map(i => i.collectionGroup));
    assert.ok(groups.has('expertCases'), 'expertCases composite index missing');
    assert.ok(groups.has('diagnoses'), 'diagnoses composite index missing');
  });

  it('locks client writes on authoritative farm planVersions, cropCycles, inputBatches, harvestedLots, and idempotencyRecords', () => {
    for (const col of ['planMeta', 'planVersions', 'planActuals', 'cropCycles', 'inputBatches', 'harvestedLots']) {
      const re = new RegExp(`match \\/${col}\\/\\{[^}]+\\}\\s*\\{[^}]*allow read:\\s*if isOwner\\(userId\\);\\s*allow write:\\s*if false;`, 's');
      assert.match(rulesText, re, `Missing owner-read/server-write rule for ${col}`);
    }
    assert.match(
      rulesText,
      /match \/idempotencyRecords\/\{docId\}\s*\{[^}]*allow read, write:\s*if false;/s
    );
  });
});
