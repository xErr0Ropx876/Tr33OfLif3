import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateAndInspectImages } from '../src/image-validator.js';
import {
  GeminiProvider,
  ImageValidationError,
  type GeminiContentCaller
} from '../src/diagnosis-provider.js';
import { makeValidPngBase64, makeValidJpegBase64 } from './test-helpers.js';

function makeMockCaller(payload: Record<string, any>): GeminiContentCaller {
  return {
    async generateContent() {
      return {
        text: JSON.stringify(payload),
        usageMetadata: { promptTokenCount: 310, candidatesTokenCount: 140, totalTokenCount: 450 }
      };
    }
  };
}

function makeThreeValidAngles(saltOffset = 1) {
  return [
    { angle: 'upper' as const, mimeType: 'image/png', dataBase64: makeValidPngBase64(320, 240, saltOffset) },
    { angle: 'canopy' as const, mimeType: 'image/jpeg', dataBase64: makeValidJpegBase64(360, 240, saltOffset + 10) },
    { angle: 'underside' as const, mimeType: 'image/png', dataBase64: makeValidPngBase64(320, 240, saltOffset + 20) }
  ];
}

describe('Stage 1 Image Validation & Technical Quality', () => {
  it('accepts valid PNG/JPEG 3-angle inputs as HIGH grade', () => {
    const report = validateAndInspectImages(makeThreeValidAngles(1));
    assert.equal(report.valid, true);
    assert.equal(report.validForAiInference, true);
    assert.equal(report.overallTechnicalGrade, 'HIGH');
    assert.equal(report.missingAngles.length, 0);
    assert.equal(report.validatedImages.length, 3);
  });

  it('rejects corrupt magic bytes as INVALID', () => {
    const garbage = Buffer.from('not-a-real-image-payload-just-random-ascii-text-1234567890-padding-bytes-0000000000000000000000000000000000000000').toString('base64');
    const report = validateAndInspectImages([{ angle: 'upper', mimeType: 'image/jpeg', dataBase64: garbage }]);
    assert.equal(report.valid, false);
    assert.equal(report.overallTechnicalGrade, 'INVALID');
    assert.ok(report.technicalIssues.some(i => i.includes('magic-byte')));
  });

  it('rejects oversized decoded binary > 5MB per image', () => {
    const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 128, 0xaa);
    bigBuf[0] = 0xff;
    bigBuf[1] = 0xd8;
    bigBuf[2] = 0xff;
    const report = validateAndInspectImages([
      { angle: 'upper', mimeType: 'image/jpeg', dataBase64: bigBuf.toString('base64') }
    ]);
    assert.equal(report.valid, false);
    assert.equal(report.overallTechnicalGrade, 'INVALID');
    assert.ok(report.technicalIssues.some(i => i.includes('exceeds 5.0 MB limit')));
  });

  it('grades low-resolution (<224px) images as LOW and blocks forced AI pathology', async () => {
    const lowImg = makeValidJpegBase64(120, 120, 7);
    const provider = new GeminiProvider({ caller: makeMockCaller({ isPlant: true }) });
    const res = await provider.diagnose(
      [{ angle: 'upper', mimeType: 'image/jpeg', dataBase64: lowImg }],
      { crop: 'paddy', district: 'Haveri', acres: 2 }
    );
    assert.equal(res.diagnosticStatus, 'INSUFFICIENT_EVIDENCE');
    assert.equal(res.imageQuality.technicalGrade, 'LOW');
    assert.equal(res.needsExpert, true);
    assert.equal(res.treatments.length, 0);
  });

  it('records missingAngles for partial (<3) captures and flags duplicate frames', () => {
    const dup = makeValidPngBase64(320, 240, 99);
    const report = validateAndInspectImages([
      { angle: 'upper', mimeType: 'image/png', dataBase64: dup },
      { angle: 'underside', mimeType: 'image/png', dataBase64: dup }
    ]);
    assert.equal(report.valid, true);
    assert.equal(report.duplicateAnglesDetected, true);
    assert.deepEqual(report.missingAngles, ['canopy']);
    assert.equal(report.overallTechnicalGrade, 'MEDIUM');
  });
});

describe('Stage 2 Semantic Vision, Multi-Crop Conditions & Fallback Honesty', () => {
  it('detects semantic NOT_A_PLANT in Stage 2 cleanly when valid photo shows non-plant subject', async () => {
    const provider = new GeminiProvider({
      caller: makeMockCaller({
        isPlant: false,
        nonPlantReason: 'Uploaded photo shows a tractor tire and dirt road with no crop foliage.',
        crop: 'unknown',
        healthClassification: 'UNKNOWN',
        wholePlantAssessable: false,
        severity: 'UNKNOWN',
        primaryDiagnosis: {
          nameEn: 'Not a Plant',
          pathogen: 'N/A',
          type: 'unknown',
          modelConfidence: 0,
          symptoms: [],
          reasoning: 'No leaf blade visible.'
        },
        treatmentIds: ['tricyclazole_75_wp']
      })
    });
    const res = await provider.diagnose(makeThreeValidAngles(3), { crop: 'paddy', acres: 3 });
    assert.equal(res.diagnosticStatus, 'NOT_A_PLANT');
    assert.equal(res.isPlant, false);
    assert.equal(res.treatments.length, 0);
    assert.equal(res.diagnosis, null);
    assert.equal(res.calibratedProbability, null);
  });

  it('handles multi-crop conditions (healthy, diseased, deficiency, stress, multiple) with honest AI-estimated confidence', async () => {
    const scenarios = [
      { name: 'Healthy Paddy', healthClassification: 'HEALTHY', crop: 'paddy', severity: 'LOW', conf: 0.91, ids: [] },
      { name: 'Bacterial Leaf Blight', healthClassification: 'DISEASED', crop: 'paddy', severity: 'HIGH', conf: 0.86, ids: ['kasugamycin_3_sl'] },
      { name: 'Mango Anthracnose', healthClassification: 'DISEASED', crop: 'mango', severity: 'MODERATE', conf: 0.82, ids: [] },
      { name: 'Nitrogen Deficiency', healthClassification: 'NUTRIENT_DEFICIENCY', crop: 'maize', severity: 'MODERATE', conf: 0.78, ids: [] },
      { name: 'Multiple Conditions', healthClassification: 'MULTIPLE_CONDITIONS', crop: 'tomato', severity: 'HIGH', conf: 0.64, ids: [] },
      { name: 'Heat Stress', healthClassification: 'ENVIRONMENTAL_STRESS', crop: 'chilli', severity: 'LOW', conf: 0.75, ids: [] }
    ];

    for (let idx = 0; idx < scenarios.length; idx++) {
      const s = scenarios[idx];
      const provider = new GeminiProvider({
        caller: makeMockCaller({
          isPlant: true,
          crop: s.crop,
          healthClassification: s.healthClassification,
          wholePlantAssessable: true,
          severity: s.severity,
          primaryDiagnosis: {
            nameEn: s.name,
            nameKn: s.name,
            pathogen: s.healthClassification === 'HEALTHY' ? 'None' : 'Sample Pathogen',
            type: s.healthClassification === 'NUTRIENT_DEFICIENCY' ? 'deficiency' : 'fungal',
            modelConfidence: s.conf,
            symptoms: ['Observed leaf symptom'],
            reasoning: 'Angle evidence matches condition.'
          },
          visualEvidence: [
            {
              symptom: 'Foliar lesion/color shift',
              plantPart: 'leaf',
              description: 'Visible across blade',
              region: 'upper lamina',
              extent: 'scattered',
              strength: 'HIGH',
              angle: 'upper',
              observationType: 'DIRECT_VISUAL'
            }
          ],
          candidates: [
            {
              commonName: s.name,
              scientificName: 'Taxon sp.',
              category: 'fungal',
              modelConfidence: s.conf,
              supportingSymptoms: ['Leaf evidence'],
              contradictingEvidence: [],
              missingEvidence: [],
              supportingAngles: ['upper'],
              reasoning: 'Primary lead'
            }
          ],
          differentialSummary: 'Outweighs competing mimics.',
          treatmentIds: s.ids
        })
      });

      const res = await provider.diagnose(makeThreeValidAngles(20 + idx * 5), {
        crop: s.crop,
        acres: 2,
        livePaddyPrice: 2180
      });

      assert.equal(res.isPlant, true);
      assert.equal(res.calibratedProbability, null);
      assert.equal(res.calibrationStatus, 'UNCALIBRATED');
      assert.equal(res.confidenceLabelEn, 'AI-Estimated Confidence');
      assert.equal(res.modelConfidence, s.conf);
      if (s.conf < 0.7) {
        assert.equal(res.needsExpert, true);
        assert.equal(res.diagnosticStatus, 'EXPERT_REVIEW_REQUIRED');
      }
      if (s.healthClassification === 'HEALTHY') {
        assert.equal(res.treatments.length, 0);
        assert.equal(res.diagnosticStatus, 'AI_DIAGNOSIS_COMPLETED');
      }
    }
  });

  it('never fabricates Rice Blast when Gemini API errors/times out/is missing', async () => {
    const failingCaller: GeminiContentCaller = {
      async generateContent() {
        throw new Error('429 RESOURCE_EXHAUSTED');
      }
    };
    const provider = new GeminiProvider({ caller: failingCaller });
    const res = await provider.diagnose(makeThreeValidAngles(50), { crop: 'tomato', acres: 2 });
    assert.equal(res.diagnosticStatus, 'AI_DIAGNOSIS_UNAVAILABLE');
    assert.ok(!res.diagnosis?.nameEn.includes('Rice Blast'));
    assert.equal(res.treatments.length, 0);
    assert.equal(res.needsExpert, true);
  });

  it('offers explicitly labelled non-visual RULE_BASED_GUIDANCE only when AI unavailable AND reported symptom matches checklist', async () => {
    const provider = new GeminiProvider({ caller: null });
    const res = await provider.diagnose(makeThreeValidAngles(60), {
      crop: 'paddy',
      farmerReportedSymptoms: 'Spindle diamond spots after heavy dew',
      acres: 3
    });
    assert.equal(res.diagnosticStatus, 'RULE_BASED_GUIDANCE');
    assert.ok(res.diagnosis?.nameEn.includes('Non-Visual Checklist Guidance'));
    assert.equal(res.treatments.length, 0);
    assert.equal(res.needsExpert, true);
  });

  it('rejects corrupt binary in diagnose() with ImageValidationError', async () => {
    const provider = new GeminiProvider({ caller: null });
    await assert.rejects(
      () => provider.diagnose([{ angle: 'upper', mimeType: 'image/png', dataBase64: 'not-base64!!!' }], {}),
      (err: unknown) => err instanceof ImageValidationError
    );
  });
});
