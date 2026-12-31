import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import {
  GeminiProvider,
  ImageValidationError,
  type DiagnosisProvider,
  type DiagnosisContext,
  type ImageInput
} from './diagnosis-provider.js';
import {
  buildCanonicalFarmPlan,
  getAsiaKolkataTodayIso
} from './cash-flow-engine.js';
import {
  computeInventoryAndPayables,
  checkTreatmentInventorySafety
} from './inventory-engine.js';
import { generatePlanAdvisoryWithGemini } from './planning-advisor.js';
import {
  computeCanonicalPayloadHash,
  extractRequiredIdempotencyKey
} from './idempotency.js';
import {
  SEED_VARIETIES,
  SEED_CROP_BUDGETS,
  SEED_MSP,
  SEED_MILL_PAYMENTS,
  SEED_KCC_TERMS,
  TALUK_ZONE_PROVENANCE_REGISTRY,
  getSampleHaveriFarmTemplate
} from './reference-data.js';
import { treatmentRegistry, type TreatmentRegistryService } from './treatment-registry.js';
import {
  firebaseAdmin,
  FirestoreAuthoritativeStore,
  type FirebaseAdminGateway,
  type VerifiedActor,
  type RbacPermission
} from './firebase-admin.js';
import type { CanonicalFarmPlanRequest } from './planning-types.js';
import { parseBigIntStrict } from './planning-types.js';
import {
  DiagnoseRequestSchema,
  FollowUpRequestSchema,
  OcrSeedTagRequestSchema,
  ExpertSubmitSchema,
  ExpertVerdictSchema,
  TreatmentApprovalSchema,
  PlanGenerateRequestSchema,
  ScenarioPreviewRequestSchema,
  ScenarioApplyRequestSchema,
  ExpenseUpsertRequestSchema,
  CropSaleRequestSchema,
  ReceivableSettleRequestSchema,
  PayableSettleRequestSchema,
  InventoryPurchaseRequestSchema,
  InventoryConsumeRequestSchema,
  InventoryWriteOffRequestSchema,
  ActualsRecordRequestSchema,
  OfflineMergeRequestSchema
} from './schemas.js';

dotenv.config();

const sanitizeModel = (val: string | undefined, fallback: string) =>
  (val || '').replace(/[<>]/g, '').trim() || fallback;

export interface AuthenticatedRequest extends Request {
  actor?: VerifiedActor;
  user?: { uid: string; email?: string; role: string };
}

export function scrubSensitiveMessage(msg: string): string {
  return String(msg || 'Internal error')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/data:image\/[a-zA-Z]+;base64,[A-Za-z0-9+/=]{32,}/gi, '[REDACTED_IMAGE_BASE64]')
    .slice(0, 400);
}

/**
 * Factory to create an isolated Express app instance (supports full integration testing with supertest/fetch).
 */
export function createApp(deps?: {
  diagnosisProvider?: DiagnosisProvider;
  firebase?: FirebaseAdminGateway;
  registry?: TreatmentRegistryService;
}) {
  const app = express();
  const gateway = deps?.firebase || firebaseAdmin;
  const registry = deps?.registry || treatmentRegistry;
  if (gateway.store instanceof FirestoreAuthoritativeStore) {
    registry.setAdapter(gateway.store);
  }
  const diagnosisProvider =
    deps?.diagnosisProvider || new GeminiProvider({ registry });

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  const opsTelemetry = {
    geminiCallsToday: 0,
    cacheHits: 0,
    latencies: [] as number[],
    lastErrors: [] as Array<{ time: string; endpoint: string; message: string }>,
    liveModel: sanitizeModel(process.env.GEMINI_MODEL_LIVE || process.env.GEMINI_MODEL_CHAT, 'gemini-3.8-live'),
    planningModel: sanitizeModel(process.env.GEMINI_MODEL_PLANNING, 'gemini-3.5-flash-lite'),
    visionModel: sanitizeModel(process.env.GEMINI_MODEL_VISION, 'gemini-3.6-flash')
  };

  // Per-UID sliding-window rate limiter for diagnosis endpoints
  const rateWindows = new Map<string, number[]>();
  const MAX_REQUESTS_PER_MIN = Number(process.env.DIAGNOSE_RATE_LIMIT_PER_MIN || 30);

  function rateLimitMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const key = req.actor?.uid || req.ip || 'anon';
    const now = Date.now();
    const recent = (rateWindows.get(key) || []).filter(ts => now - ts < 60000);
    if (recent.length >= MAX_REQUESTS_PER_MIN) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait before submitting more scans.' });
    }
    recent.push(now);
    rateWindows.set(key, recent);
    next();
  }

  async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const actor = await gateway.verifyBearerToken(
        req.headers.authorization,
        req.headers['x-firebase-appcheck'] as string | undefined,
        req.headers['x-demo-role'] as string | undefined
      );
      req.actor = actor;
      req.user = { uid: actor.uid, email: actor.email, role: actor.role };
      return next();
    } catch (err: any) {
      const code = String(err.message || 'UNAUTHORIZED');
      if (code.includes('APP_CHECK')) {
        return res.status(401).json({ error: 'App Check verification failed.', code });
      }
      return res.status(401).json({ error: 'Authentication required.', code });
    }
  }

  function requirePermission(perm: RbacPermission) {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.actor || (!req.actor.permissions.has(perm) && !req.actor.permissions.has('ADMIN'))) {
        return res.status(403).json({
          error: `Forbidden: requires ${perm} permission.`
        });
      }
      return next();
    };
  }

  const DEMO_STORE_FILE = path.resolve(process.cwd(), 'public/mandi_data_cache.json');

  function readLatestMandiSnapshot(crop: string, district: string) {
    if (fs.existsSync(DEMO_STORE_FILE)) {
      try {
        const raw = JSON.parse(fs.readFileSync(DEMO_STORE_FILE, 'utf8'));
        const latestObj = raw?.latest || {};
        const normCrop = crop.toLowerCase();
        const normDist = district.toLowerCase();
        const entries = Object.values(latestObj) as any[];
        const match =
          entries.find(
            e =>
              String(e.commodity || '').toLowerCase().includes(normCrop) &&
              String(e.marketName || '').toLowerCase().includes(normDist)
          ) ||
          entries.find(e => String(e.commodity || '').toLowerCase().includes(normCrop));
        if (match && typeof match.modalPrice === 'number') {
          const ts = match.date
            ? new Date(`${match.date}T12:00:00Z`).toISOString()
            : raw?.meta?.lastRunAt;
          return {
            modalPricePerQuintal: match.modalPrice,
            marketName: match.marketName || `${district} APMC`,
            priceSource: match.source || 'Krishi Marata Vahini (KSAMB)',
            priceTimestamp: ts || raw?.meta?.lastRunAt,
            frequency: 'DAILY_APMC' as const
          };
        }
      } catch {
        // Ignore malformed cache file and let economics engine mark price missing/unavailable
      }
    }
    return null;
  }

  // -------------------------------------------------------------
  // 1. POST /api/diagnose
  // -------------------------------------------------------------
  app.post('/api/diagnose', authMiddleware, rateLimitMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    try {
      const parsedBody = DiagnoseRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'Invalid diagnosis request payload',
          details: parsedBody.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }

      const uid = req.actor!.uid;
      const idempotencyKey = (req.headers['x-idempotency-key'] as string | undefined)?.trim();
      if (idempotencyKey) {
        const existing = await gateway.store.getIdempotentResponse(uid, `diagnose:${idempotencyKey}`);
        if (existing) {
          return res.json({ ...existing, idempotentReplay: true });
        }
      }

      const body = parsedBody.data;
      const snapshotQuote = readLatestMandiSnapshot(body.crop, body.district);
      const mandiQuote = body.livePaddyPrice
        ? {
            modalPricePerQuintal: body.livePaddyPrice,
            marketName: body.marketName || `${body.district} APMC`,
            priceSource: body.priceSource || 'Farmer / APMC Live Feed',
            priceTimestamp: body.priceTimestamp || new Date().toISOString(),
            frequency: body.priceFrequency || ('DAILY_APMC' as const)
          }
        : snapshotQuote || {
            modalPricePerQuintal: null,
            marketName: `${body.district} APMC`,
            priceSource: 'Unavailable'
          };

      const ctx: DiagnosisContext = {
        crop: body.crop,
        variety: body.variety,
        varietySource: body.varietySource,
        seedTagData: body.seedTagData,
        district: body.district,
        growthStage: body.growthStage,
        farmerReportedSymptoms: body.farmerReportedSymptoms,
        acres: body.acres,
        userId: uid,
        livePaddyPrice: mandiQuote.modalPricePerQuintal || undefined,
        mandiQuote
      };

      const result = await diagnosisProvider.diagnose(body.images as ImageInput[], ctx);

      // Authoritative persistence via Admin gateway (never persists raw base64)
      const persistedRecord = {
        ...result,
        farmerUid: uid,
        district: body.district,
        acres: body.acres,
        growthStage: body.growthStage || null,
        farmerReportedSymptoms: body.farmerReportedSymptoms || null,
        evaluationConsent: Boolean(body.consentEvaluationDataUse),
        syncStatus: 'SYNCED'
      };
      await gateway.store.saveDiagnosis(uid, persistedRecord);

      if (idempotencyKey) {
        await gateway.store.setIdempotentResponse(uid, `diagnose:${idempotencyKey}`, result);
      }

      opsTelemetry.geminiCallsToday++;
      if (result.trace.cacheHit) opsTelemetry.cacheHits++;
      opsTelemetry.latencies.push(Date.now() - start);

      return res.json(result);
    } catch (err: any) {
      const scrubbed = scrubSensitiveMessage(err.message || 'Diagnosis pipeline failed');
      opsTelemetry.lastErrors.unshift({
        time: new Date().toISOString(),
        endpoint: '/api/diagnose',
        message: scrubbed
      });

      if (err instanceof ImageValidationError) {
        return res.status(422).json({
          error: 'Image validation failed',
          diagnosticStatus: 'INSUFFICIENT_EVIDENCE',
          issues: err.report.technicalIssues,
          technicalGrade: err.report.overallTechnicalGrade
        });
      }

      // Honest error/unavailable status — NEVER silently mask failures as Rice Blast 94%
      return res.status(503).json({
        error: 'Diagnosis service error',
        diagnosticStatus: 'AI_DIAGNOSIS_UNAVAILABLE',
        message: scrubbed
      });
    }
  });

  // -------------------------------------------------------------
  // 1b. POST /api/diagnose/follow-up
  // -------------------------------------------------------------
  app.post('/api/diagnose/follow-up', authMiddleware, rateLimitMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsedBody = FollowUpRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'Invalid follow-up request',
          details: parsedBody.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }
      const uid = req.actor!.uid;
      const body = parsedBody.data;
      const idempotencyKey = (req.headers['x-idempotency-key'] as string | undefined)?.trim();
      if (idempotencyKey) {
        const existing = await gateway.store.getIdempotentResponse(uid, `followup:${idempotencyKey}`);
        if (existing) {
          return res.json({ ...existing, idempotentReplay: true });
        }
      }

      const prior = await gateway.store.getDiagnosis(uid, body.priorDiagnosisId);
      if (!prior) {
        return res.status(404).json({
          error: `Prior diagnosis '${body.priorDiagnosisId}' not found for your account.`
        });
      }
      if (prior.farmerUid && prior.farmerUid !== uid && !req.actor!.permissions.has('EXPERT_REVIEW')) {
        return res.status(403).json({ error: 'Forbidden: cross-farmer diagnosis access denied.' });
      }

      const followUp = await diagnosisProvider.diagnoseFollowUp(prior, body.images as ImageInput[], {
        crop: prior.crop,
        variety: prior.varietyGuess?.name,
        district: prior.district || 'Haveri',
        acres: prior.acres || 3.0,
        userId: uid,
        growthStage: body.growthStage,
        farmerReportedSymptoms: body.farmerReportedSymptoms,
        daysSinceLastScan: body.daysSinceLastScan,
        treatmentAppliedNote: body.treatmentAppliedNote
      });

      await gateway.store.saveFollowUp(uid, body.priorDiagnosisId, {
        ...followUp,
        farmerUid: uid
      });

      if (idempotencyKey) {
        await gateway.store.setIdempotentResponse(uid, `followup:${idempotencyKey}`, followUp);
      }

      return res.json(followUp);
    } catch (err: any) {
      if (err instanceof ImageValidationError) {
        return res.status(422).json({
          error: 'Follow-up image validation failed',
          issues: err.report.technicalIssues
        });
      }
      const msg = String(err.message || '');
      if (msg.includes('FORBIDDEN')) return res.status(403).json({ error: 'Access denied.' });
      return res.status(500).json({ error: scrubSensitiveMessage(msg) });
    }
  });

  // -------------------------------------------------------------
  // 1c. Authoritative Diagnosis History & Single Lookup
  // -------------------------------------------------------------
  app.get('/api/diagnoses/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const records = await gateway.store.listDiagnoses(uid, 50);
      const enriched = await Promise.all(
        records.map(async d => ({
          ...d,
          followUps: await gateway.store.listFollowUps(uid, d.diagnosisId)
        }))
      );
      return res.json({ diagnoses: enriched, count: enriched.length });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  app.get('/api/diagnoses/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const targetUid = (req.query.farmerUid as string | undefined) || req.actor!.uid;
      if (
        targetUid !== req.actor!.uid &&
        !req.actor!.permissions.has('EXPERT_REVIEW') &&
        !req.actor!.permissions.has('ADMIN')
      ) {
        return res.status(403).json({ error: 'Forbidden: cannot read another farmer diagnosis.' });
      }
      const record = await gateway.store.getDiagnosis(targetUid, req.params.id);
      if (!record) {
        return res.status(404).json({ error: 'Diagnosis record not found.' });
      }
      const followUps = await gateway.store.listFollowUps(targetUid, req.params.id);
      return res.json({ ...record, followUps });
    } catch (err: any) {
      if (String(err.message).includes('FORBIDDEN')) {
        return res.status(403).json({ error: 'Forbidden: cross-farmer diagnosis access denied.' });
      }
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  // -------------------------------------------------------------
  // 2. POST /api/ocr-seed-tag
  // -------------------------------------------------------------
  app.post('/api/ocr-seed-tag', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = OcrSeedTagRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Valid seed packet image payload required',
          details: parsed.error.issues.map(i => i.message)
        });
      }
      const tag = await diagnosisProvider.ocrSeedTag(parsed.data.image as ImageInput);
      return res.json(tag);
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  // -------------------------------------------------------------
  // 3. POST /api/assistant
  // -------------------------------------------------------------
  app.post('/api/assistant', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { userMessage, screenName, lang } = req.body;
      const isKannada = lang === 'kn' || lang === 'Kannada';
      const uid = req.actor!.uid;
      const recentList = await gateway.store.listDiagnoses(uid, 1);
      const latest = recentList[0];

      const latestSummary = latest?.diagnosis
        ? `${latest.diagnosis.nameEn} on ${latest.crop} (AI-estimated confidence ${Math.round((latest.modelConfidence || 0) * 100)}%, status: ${latest.diagnosticStatus})`
        : 'No verified scan recorded yet.';

      const farmerContext = `
Farmer UID: ${uid} (Haveri Cluster).
Current Screen: ${screenName || 'Home'}.
Recent Scan: ${latestSummary}.
Cash Flow Alert: Check Farm Plan July liquidity outlook & KCC 4% subvention rules.
Live APMC Mandi: Haveri Paddy ₹2,180/qtl, Byadgi ₹2,210/qtl, MSP ₹2,183/qtl.
`;

      const systemInstruction = `You are "Tree of Life AI" (ಕೃಷಿ ಜ್ಞಾನ ಸಹಾಯಕ), an agricultural assistant for Karnataka farmers.
Context:
${farmerContext}

Rules:
1. Reply strictly in ${isKannada ? 'Kannada (ಕನ್ನಡ)' : 'English'}.
2. Keep response <= 80 words in simple farmer vocabulary.
3. Only advise on farming, agronomy, APMC prices, weather, and farm cash flow.
4. Never invent unverified chemical prescriptions or promise crop protection.
5. Suggest 1 or 2 navigation actions from: "/scan", "/plan", "/market", "/scenarios", "/history".
6. Output JSON: { "reply": string, "actions": [{ "label": string, "route": string }] }`;

      let reply = isKannada
        ? 'ನಮಸ್ಕಾರ ರೈತ ಬಾಂಧವರೇ. ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಬೆಳೆ ಸ್ಕ್ಯಾನ್, ಎಪಿಎಂಸಿ ದರ ಮತ್ತು ಜುಲೈ ನಗದು ಯೋಜನೆಯನ್ನು ಪರಿಶೀಲಿಸಲು ಕೆಳಗಿನ ಆಯ್ಕೆಗಳನ್ನು ಬಳಸಿ.'
        : 'Namaskara! Review your latest crop diagnosis history, Haveri APMC mandi prices, or July cash-flow options below.';

      let actions = [
        { label: isKannada ? 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್ ಇತಿಹಾಸ' : 'Diagnosis History', route: '/history' },
        { label: isKannada ? 'ಹೊಸ ಬೆಳೆ ಸ್ಕ್ಯಾನ್' : 'Scan Crop', route: '/scan' }
      ];

      if (process.env.GEMINI_API_KEY) {
        try {
          const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: 'v1beta' } });
          const liveChatModel = sanitizeModel(
            process.env.GEMINI_MODEL_LIVE || process.env.GEMINI_MODEL_CHAT,
            'gemini-3.8-live'
          );
          const response = await ai.models.generateContent({
            model: liveChatModel,
            contents: [{ text: userMessage || 'Hello' }],
            config: {
              systemInstruction,
              responseMimeType: 'application/json'
            }
          });
          const parsed = JSON.parse(response.text || '{}');
          if (parsed.reply) reply = parsed.reply;
          if (Array.isArray(parsed.actions)) actions = parsed.actions;
        } catch (err: any) {
          console.warn(`[GEMINI ASSISTANT] Fallback local summary: ${scrubSensitiveMessage(err.message)}`);
        }
      }

      return res.json({ reply, actions });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  // -------------------------------------------------------------
  // 4. Canonical 12-Month Farm Planning, Ledger & Inventory APIs
  // -------------------------------------------------------------

  function ensureBaseRequestState(existing: CanonicalFarmPlanRequest | null): CanonicalFarmPlanRequest {
    if (existing) return structuredClone(existing);
    return {
      asOfDate: getAsiaKolkataTodayIso(),
      horizonMode: 'ROLLING_12M',
      forecastMode: 'BASE',
      farmProfile: { district: 'Haveri' },
      landParcels: [],
      cropCycles: [],
      activities: [],
      directExpenses: [],
      equipmentDepreciations: [],
      openingInventoryLots: [],
      inputPurchases: [],
      inputConsumptions: [],
      inventoryWriteOffs: [],
      harvestEvents: [],
      cropSales: [],
      actuals: []
    };
  }

  function handlePlanError(err: any, res: Response, endpoint: string) {
    const msg = scrubSensitiveMessage(err?.message || 'Planning request failed');
    if (msg.startsWith('IDEMPOTENCY_KEY_REQUIRED')) {
      return res.status(400).json({ error: msg, code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    if (msg.startsWith('IDEMPOTENCY_KEY_PAYLOAD_MISMATCH')) {
      return res.status(409).json({ error: msg, code: 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH' });
    }
    if (msg.startsWith('VERSION_CONFLICT')) {
      return res.status(409).json({ error: msg, code: 'VERSION_CONFLICT' });
    }
    if (msg.startsWith('STOCK_SHORTAGE')) {
      return res.status(409).json({
        error: msg,
        code: 'STOCK_SHORTAGE',
        requiresPurchaseConfirmation: true
      });
    }
    if (
      msg.startsWith('UNSAFE_BATCH_PROHIBITED') ||
      msg.startsWith('INSUFFICIENT_HARVESTED_STOCK') ||
      msg.startsWith('INCOMPATIBLE_INVENTORY_UNITS') ||
      msg.startsWith('DENSITY_REQUIRED') ||
      msg.startsWith('RECEIVABLE_OVER_SETTLEMENT') ||
      msg.startsWith('OVER_SETTLED_PAYABLE') ||
      msg.startsWith('DUPLICATE_') ||
      msg.startsWith('HARVEST_DISPOSITION_EXCEEDS_YIELD') ||
      msg.startsWith('STORAGE_LOSS_EXCEEDS_STORED') ||
      msg.startsWith('STORED_BATCH_NOT_FOUND') ||
      msg.startsWith('OVER_RECEIPT_ON_SALE') ||
      msg.startsWith('INVALID_')
    ) {
      return res.status(422).json({ error: msg, code: msg.split(':')[0] });
    }
    if (msg.includes('NOT_FOUND')) {
      return res.status(404).json({ error: msg, code: 'RESOURCE_NOT_FOUND' });
    }
    opsTelemetry.lastErrors.unshift({ time: new Date().toISOString(), endpoint, message: msg });
    return res.status(503).json({
      error: 'Authoritative plan persistence or computation failed. Retry safely with same Idempotency-Key.',
      code: 'PERSISTENCE_WRITE_FAILED',
      details: msg
    });
  }

  async function finalizeComputedPlan(
    requestState: CanonicalFarmPlanRequest,
    planId: string,
    planVersion: number
  ) {
    const computed = buildCanonicalFarmPlan(requestState, {
      planId,
      planVersion,
      persistenceStatus: 'AUTHORITATIVE_SYNCED',
      includeSensitivityAndScenarios: true
    });
    const guidance = await generatePlanAdvisoryWithGemini(computed);
    computed.geminiGuidance = guidance;
    return computed;
  }

  app.get('/api/plan/current', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const current = await gateway.store.getCurrentPlanState(uid);
      if (!current || !current.latestResponse) {
        const emptyReq = ensureBaseRequestState(null);
        const emptyPlan = buildCanonicalFarmPlan(emptyReq, {
          planId: `plan_${uid}_empty`,
          planVersion: 0,
          persistenceStatus: 'AUTHORITATIVE_SYNCED'
        });
        return res.json({
          requestState: emptyReq,
          plan: emptyPlan,
          sampleTemplateAvailable: true
        });
      }
      return res.json({
        requestState: current.requestState,
        plan: current.latestResponse,
        sampleTemplateAvailable: false
      });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/current');
    }
  });

  app.get('/api/plan/template', authMiddleware, (_req: AuthenticatedRequest, res: Response) => {
    const tpl = getSampleHaveriFarmTemplate(getAsiaKolkataTodayIso());
    const preview = buildCanonicalFarmPlan(tpl, {
      planId: 'sample_template_preview',
      planVersion: 0,
      persistenceStatus: 'LOCAL_DRAFT'
    });
    return res.json({ requestState: tpl, preview });
  });

  app.get('/api/plan/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const history = await gateway.store.listPlanHistory(req.actor!.uid, 30);
      return res.json({ history });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/history');
    }
  });

  app.get('/api/plan/:planId', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const found = await gateway.store.getPlanByIdOrVersion(req.actor!.uid, req.params.planId);
      if (!found) return res.status(404).json({ error: 'Plan version not found.' });
      return res.json({ plan: found });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/:planId');
    }
  });

  app.post('/api/plan/generate', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = PlanGenerateRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid farm plan payload',
          details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }
      const uid = req.actor!.uid;
      const body = parsed.data as CanonicalFarmPlanRequest;
      const payloadHash = computeCanonicalPayloadHash(body);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/generate',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: body.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const nextReq: CanonicalFarmPlanRequest = {
            ...ensureBaseRequestState(current?.requestState || null),
            ...body,
            asOfDate: body.asOfDate || current?.requestState?.asOfDate || getAsiaKolkataTodayIso()
          };
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: {
              plan,
              requestState: nextReq,
              planId: plan.planId,
              planVersion: plan.planVersion
            }
          };
        }
      });

      return res
        .status(outcome.statusCode)
        .json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/generate');
    }
  });

  app.post('/api/plan/merge', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = OfflineMergeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid merge payload',
          details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }
      const uid = req.actor!.uid;
      const { mergeStrategy, localPlan, expectedPlanVersion } = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(parsed.data);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/merge',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const cloudReq = ensureBaseRequestState(current?.requestState || null);
          let merged: CanonicalFarmPlanRequest;
          if (mergeStrategy === 'KEEP_CLOUD_PLAN' && current?.requestState) {
            merged = cloudReq;
          } else if (mergeStrategy === 'MERGE_ACTIVITIES_AND_RECORDS' && current?.requestState) {
            const mergeByKey = <T>(cloudArr: T[] | undefined, localArr: T[] | undefined, keyFn: (x: T) => string) => {
              const m = new Map<string, T>();
              for (const item of cloudArr || []) m.set(keyFn(item), item);
              for (const item of localArr || []) m.set(keyFn(item), item);
              return Array.from(m.values());
            };
            const lp = localPlan as CanonicalFarmPlanRequest;
            merged = {
              ...cloudReq,
              farmProfile: lp.farmProfile || cloudReq.farmProfile,
              landParcels: mergeByKey(cloudReq.landParcels, lp.landParcels, x => x.parcelId),
              cropCycles: mergeByKey(cloudReq.cropCycles, lp.cropCycles, x => x.cropCycleId),
              activities: mergeByKey(cloudReq.activities, lp.activities, x => x.id),
              directExpenses: mergeByKey(cloudReq.directExpenses, lp.directExpenses, x => x.expenseId),
              inputPurchases: mergeByKey(cloudReq.inputPurchases, lp.inputPurchases, x => x.purchaseId),
              inputConsumptions: mergeByKey(cloudReq.inputConsumptions, lp.inputConsumptions, x => x.consumptionId),
              inventoryWriteOffs: mergeByKey(cloudReq.inventoryWriteOffs, lp.inventoryWriteOffs, x => x.writeOffId),
              harvestEvents: mergeByKey(cloudReq.harvestEvents, lp.harvestEvents, x => x.harvestEventId),
              cropSales: mergeByKey(cloudReq.cropSales, lp.cropSales, x => x.saleId),
              actuals: mergeByKey(cloudReq.actuals, lp.actuals, x => x.actualId)
            };
          } else {
            merged = { ...ensureBaseRequestState(null), ...(localPlan as CanonicalFarmPlanRequest) };
          }
          const plan = await finalizeComputedPlan(merged, planId, nextVersion);
          return {
            requestState: merged,
            planResponse: plan,
            responseBody: { plan, requestState: merged, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });

      return res
        .status(outcome.statusCode)
        .json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/merge');
    }
  });

  app.post('/api/plan/scenarios/preview', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = ScenarioPreviewRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid scenario preview payload',
          details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }
      const { candidateScenarioId, ...reqBody } = parsed.data;
      const stored = await gateway.store.getCurrentPlanState(req.actor!.uid);
      const baseReq = ensureBaseRequestState((stored?.requestState as CanonicalFarmPlanRequest) || (reqBody as CanonicalFarmPlanRequest));
      const mergedReq: CanonicalFarmPlanRequest = {
        ...baseReq,
        ...(reqBody as CanonicalFarmPlanRequest),
        appliedScenarioId: candidateScenarioId
      };
      const previewPlan = buildCanonicalFarmPlan(mergedReq, {
        planId: 'scenario_preview',
        planVersion: stored?.latestVersion || 0,
        persistenceStatus: 'LOCAL_DRAFT'
      });
      return res.json({ previewPlan, candidateScenarioId });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/scenarios/preview');
    }
  });

  app.post('/api/plan/scenarios/apply', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = ScenarioApplyRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid scenario apply payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const payloadHash = computeCanonicalPayloadHash(parsed.data);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/scenarios/apply',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: parsed.data.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextReq: CanonicalFarmPlanRequest = {
            ...base,
            appliedScenarioId: parsed.data.scenarioId,
            kccCustomTerms: parsed.data.kccCustomTerms ?? base.kccCustomTerms
          };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/scenarios/apply');
    }
  });

  app.post('/api/plan/expenses/upsert', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = ExpenseUpsertRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid expense payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const payloadHash = computeCanonicalPayloadHash(parsed.data);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/expenses/upsert',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: parsed.data.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const exp = parsed.data.expense;

          // Rx batch safety enforcement: block linking expired/recalled pesticide batches!
          if (exp.treatmentId || exp.batchLotId) {
            const invCheck = computeInventoryAndPayables({
              asOfDate: exp.expenseDate,
              openingInventoryLots: base.openingInventoryLots || [],
              inputPurchases: base.inputPurchases || [],
              inputConsumptions: base.inputConsumptions || [],
              inventoryWriteOffs: base.inventoryWriteOffs || []
            });
            if (exp.treatmentId) {
              const safety = checkTreatmentInventorySafety(invCheck, exp.treatmentId, exp.expenseDate);
              if (!safety.safe) {
                throw new Error(`UNSAFE_BATCH_PROHIBITED: ${safety.reason}`);
              }
            }
            if (exp.batchLotId) {
              const batch = invCheck.items.flatMap(i => i.batches).find(b => b.batchLotId === exp.batchLotId);
              if (
                batch &&
                (batch.recallWithdrawalStatus !== 'ACTIVE' ||
                  batch.physicalCondition === 'EXPIRED' ||
                  batch.physicalCondition === 'DAMAGED')
              ) {
                throw new Error(
                  `UNSAFE_BATCH_PROHIBITED: batch '${exp.batchLotId}' is ${batch.recallWithdrawalStatus}/${batch.physicalCondition}`
                );
              }
            }
          }

          const existingIdx = (base.directExpenses || []).findIndex(e => e.expenseId === exp.expenseId);
          const nextExpenses = [...(base.directExpenses || [])];
          if (existingIdx >= 0) nextExpenses[existingIdx] = exp;
          else nextExpenses.push(exp);

          const nextReq: CanonicalFarmPlanRequest = { ...base, directExpenses: nextExpenses };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/expenses/upsert');
    }
  });

  app.post('/api/plan/sales', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = CropSaleRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid crop sale payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const payloadHash = computeCanonicalPayloadHash(parsed.data);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/sales',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: parsed.data.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextSales = [...(base.cropSales || []), parsed.data.sale];
          const nextReq: CanonicalFarmPlanRequest = { ...base, cropSales: nextSales };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/sales');
    }
  });

  app.post('/api/plan/receivables/settle', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = ReceivableSettleRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid receivable settlement payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/receivables/settle',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const sales = [...(base.cropSales || [])];
          const idx = sales.findIndex(s => s.saleId === d.saleId);
          if (idx < 0) throw new Error(`SALE_NOT_FOUND: '${d.saleId}'`);
          const target = structuredClone(sales[idx]);
          target.settlementTranches = [
            ...(target.settlementTranches || []),
            {
              settlementId: d.settlementId,
              settlementDate: d.settlementDate,
              amountPaise: d.amountPaise,
              note: d.note
            }
          ];
          sales[idx] = target;
          const nextReq: CanonicalFarmPlanRequest = { ...base, cropSales: sales };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/receivables/settle');
    }
  });

  app.post('/api/plan/payables/settle', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = PayableSettleRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid payable settlement payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/payables/settle',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const purchases = [...(base.inputPurchases || [])];
          const idx = purchases.findIndex(p => p.purchaseId === d.purchaseId);
          if (idx < 0) throw new Error(`PURCHASE_NOT_FOUND: '${d.purchaseId}'`);
          const target = structuredClone(purchases[idx]);
          const prevSettled = parseBigIntStrict(target.settledAmountPaise || '0');
          const addAmt = parseBigIntStrict(d.amountPaise);
          target.settledDate = d.settledDate;
          target.settledAmountPaise = (prevSettled + addAmt).toString(10);
          purchases[idx] = target;
          const nextReq: CanonicalFarmPlanRequest = { ...base, inputPurchases: purchases };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/payables/settle');
    }
  });

  app.post('/api/plan/inventory/purchase', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = InventoryPurchaseRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid inventory purchase payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/inventory/purchase',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextReq: CanonicalFarmPlanRequest = d.isOpeningInventory
            ? { ...base, openingInventoryLots: [...(base.openingInventoryLots || []), d.purchase] }
            : { ...base, inputPurchases: [...(base.inputPurchases || []), d.purchase] };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/inventory/purchase');
    }
  });

  app.post('/api/plan/inventory/consume', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = InventoryConsumeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid inventory consumption payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/inventory/consume',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextConsumptions = [...(base.inputConsumptions || []), d.consumption];
          // Enforce hard blocks against expired/recalled batches and strict shortage check unless confirmShortage=true
          computeInventoryAndPayables({
            asOfDate: d.consumption.consumptionDate,
            strictUnsafeBatchReject: true,
            strictShortageReject: !d.confirmShortage,
            openingInventoryLots: base.openingInventoryLots || [],
            inputPurchases: base.inputPurchases || [],
            inputConsumptions: nextConsumptions,
            inventoryWriteOffs: base.inventoryWriteOffs || []
          });
          const nextReq: CanonicalFarmPlanRequest = { ...base, inputConsumptions: nextConsumptions };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/inventory/consume');
    }
  });

  app.post('/api/plan/inventory/write-off', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = InventoryWriteOffRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid write-off payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/inventory/write-off',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextReq: CanonicalFarmPlanRequest = {
            ...base,
            inventoryWriteOffs: [...(base.inventoryWriteOffs || []), d.writeOff]
          };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/inventory/write-off');
    }
  });

  app.post('/api/plan/actuals', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const idempotencyKey = extractRequiredIdempotencyKey(req);
      const parsed = ActualsRecordRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid actuals payload', details: parsed.error.issues });
      }
      const uid = req.actor!.uid;
      const d = parsed.data;
      const payloadHash = computeCanonicalPayloadHash(d);

      const outcome = await gateway.store.executeIdempotentPlanMutation({
        uid,
        endpoint: '/api/plan/actuals',
        idempotencyKey,
        payloadHash,
        expectedPlanVersion: d.expectedPlanVersion,
        mutator: async (current, nextVersion) => {
          const base = ensureBaseRequestState(current?.requestState || null);
          const nextReq: CanonicalFarmPlanRequest = {
            ...base,
            actuals: [...(base.actuals || []), d.actual]
          };
          const planId = current?.activePlanId || `plan_${uid}_${Date.now()}`;
          const plan = await finalizeComputedPlan(nextReq, planId, nextVersion);
          return {
            requestState: nextReq,
            planResponse: plan,
            responseBody: { plan, requestState: nextReq, planId: plan.planId, planVersion: plan.planVersion }
          };
        }
      });
      return res.status(outcome.statusCode).json({ ...outcome.responseBody, idempotentReplay: outcome.replayed });
    } catch (err: any) {
      return handlePlanError(err, res, '/api/plan/actuals');
    }
  });

  app.get('/api/reference/haveri-taluks', (_req: Request, res: Response) => {
    return res.json({
      district: 'Haveri',
      taluks: TALUK_ZONE_PROVENANCE_REGISTRY
    });
  });

  // -------------------------------------------------------------
  // 5. POST /api/report/generate
  // -------------------------------------------------------------
  app.post('/api/report/generate', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { diagnosis, profile } = req.body;
      const dName = diagnosis?.diagnosis?.nameEn || 'No active diagnosis selected';
      const dConf =
        typeof diagnosis?.modelConfidence === 'number'
          ? `${Math.round(diagnosis.modelConfidence * 100)}% (AI-Estimated, Uncalibrated)`
          : 'N/A';

      const reportHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/><title>Tree of Life - Krishi Report</title></head>
<body style="font-family: monospace; padding: 24px;">
  <h2>TREE OF LIFE // KRISHI OS REPORT</h2>
  <div>Farmer: ${profile?.name || 'Ramesh Gowda'} • ${profile?.district || 'Haveri'}</div>
  <hr/>
  <h3>1. CROP PATHOLOGY RECORD</h3>
  <div>Condition: ${dName}</div>
  <div>Confidence: ${dConf}</div>
  <div>Calibration Status: ${diagnosis?.calibrationStatus || 'UNCALIBRATED'}</div>
  <h3>2. APMC BENCHMARK</h3>
  <div>Haveri Mandi Spot Rate: ₹2,180/qtl • GOI MSP: ₹2,183/qtl</div>
</body>
</html>`;

      return res.json({ html: reportHtml, generatedAt: new Date().toISOString() });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  // -------------------------------------------------------------
  // 6. Authoritative Reference Data & Governance Endpoints
  // -------------------------------------------------------------
  app.get('/api/reference/all', async (req: Request, res: Response) => {
    try {
      const reg = await registry.listAllRegistryRecords();
      const approvedMap: Record<string, any> = {};
      for (const rec of reg.approved) {
        approvedMap[rec.id] = rec;
      }
      return res.json({
        referenceVersion: reg.referenceVersion,
        treatments: approvedMap,
        candidateTreatments: reg.candidatesAndRetired,
        varieties: SEED_VARIETIES,
        cropBudgets: SEED_CROP_BUDGETS,
        msp: SEED_MSP,
        millPayments: SEED_MILL_PAYMENTS,
        kccTerms: SEED_KCC_TERMS
      });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  // Governance Approval Endpoint: ONLY TREATMENT_APPROVER or ADMIN allowed (ordinary EXPERT_REVIEW gets 403!)
  app.post(
    '/api/admin/treatments/:id/verify',
    authMiddleware,
    requirePermission('TREATMENT_APPROVER'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const parsed = TreatmentApprovalSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'Invalid treatment approval payload',
            details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
          });
        }
        const updated = await registry.updateApprovalStatus({
          treatmentId: req.params.id,
          action: parsed.data.action,
          actorUid: req.actor!.uid,
          actorRole: req.actor!.role,
          phiDays: parsed.data.phiDays,
          reiHours: parsed.data.reiHours,
          verificationNote: parsed.data.verificationNote
        });
        return res.json({
          status: 'UPDATED',
          referenceVersion: await registry.getReferenceVersion(),
          treatment: updated
        });
      } catch (err: any) {
        const msg = String(err.message || '');
        if (msg.startsWith('TREATMENT_NOT_FOUND')) {
          return res.status(404).json({ error: msg });
        }
        if (msg.startsWith('INCOMPLETE_')) {
          return res.status(400).json({ error: msg });
        }
        return res.status(500).json({ error: scrubSensitiveMessage(msg) });
      }
    }
  );

  // -------------------------------------------------------------
  // 6b. Expert Case Queue & Clinical Verdict Endpoints
  // -------------------------------------------------------------
  app.get('/api/expert/cases', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const cases = await gateway.store.listExpertCases(req.actor!);
      return res.json({
        totalInQueue: cases.filter(c => c.status === 'pending').length,
        verifiedCount: cases.filter(c => c.status === 'verified').length,
        cluster: 'HAVERI',
        cases
      });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  app.post('/api/expert/submit', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = ExpertSubmitSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid expert case submission',
          details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
        });
      }
      const d = parsed.data;
      const newCase = {
        id: `CASE-${Date.now().toString().slice(-6)}`,
        diagnosisId: d.diagnosisId,
        farmerUid: req.actor!.uid,
        farmerName: d.farmerName || 'Registered Farmer',
        village: d.village || 'Devihosur',
        taluk: d.taluk || 'Haveri',
        district: d.district,
        crop: d.crop,
        variety: d.variety,
        acres: d.acres,
        preliminaryDiagnosis: d.diagnosis?.nameEn || 'Unverified Condition',
        confidence: d.diagnosis?.confidence || 0,
        status: 'pending' as const,
        urgency: (d.diagnosis?.confidence || 0) < 0.7 ? ('high' as const) : ('medium' as const),
        submittedAt: new Date().toISOString(),
        leafAngles: d.leafAngles || ['upper', 'canopy', 'underside'],
        imageHashes: d.imageHashes || [],
        proposedRx: d.proposedRx || 'Pending UAS agronomist protocol verification',
        consentGiven: d.consentGiven,
        evaluationConsent: d.evaluationConsent,
        verdict: null
      };

      await gateway.store.saveExpertCase(newCase);
      return res.json({ status: 'ENQUEUED', case: newCase });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  app.post(
    '/api/expert/verdict',
    authMiddleware,
    requirePermission('EXPERT_REVIEW'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const parsed = ExpertVerdictSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'Invalid expert verdict payload',
            details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
          });
        }
        const d = parsed.data;
        const status = d.verdict === 'REJECT' ? 'rejected' : 'verified';
        const updated = await gateway.store.updateExpertCaseVerdict(
          d.caseId,
          status,
          {
            action: d.verdict,
            verdictDiseaseName: d.verdictDiseaseName,
            recommendedTreatmentIds: d.recommendedTreatmentIds,
            notes: d.notes,
            reviewerUid: req.actor!.uid,
            verifiedAt: new Date().toISOString()
          },
          req.actor!
        );
        return res.json({ status: 'VERIFIED', case: updated });
      } catch (err: any) {
        const msg = String(err.message || '');
        if (msg.startsWith('CASE_NOT_FOUND')) {
          return res.status(404).json({ error: msg });
        }
        if (msg.includes('FORBIDDEN')) {
          return res.status(403).json({ error: 'Forbidden: expert review permission required.' });
        }
        return res.status(500).json({ error: scrubSensitiveMessage(msg) });
      }
    }
  );

  // -------------------------------------------------------------
  // 7. Mandi Data & Alerts Endpoints
  // -------------------------------------------------------------
  app.get('/api/mandi/latest', (req: Request, res: Response) => {
    if (fs.existsSync(DEMO_STORE_FILE)) {
      try {
        const data = JSON.parse(fs.readFileSync(DEMO_STORE_FILE, 'utf8'));
        return res.json(data);
      } catch {
        // Fallback below
      }
    }
    return res.json({
      latest: {
        haveri_paddy: {
          docId: 'haveri_paddy',
          marketName: 'Haveri APMC',
          commodity: 'Paddy (IR-64 / Sona Masoori)',
          modalPrice: 2180,
          prevModal: 2140,
          delta: 40,
          pctChange: 1.8,
          arrivals: 420,
          arrivalsUnit: 'Bags (75kg)',
          date: new Date().toISOString().split('T')[0],
          source: 'Krishi Marata Vahini (KSAMB)'
        },
        byadgi_paddy: {
          docId: 'byadgi_paddy',
          marketName: 'Byadgi APMC',
          commodity: 'Paddy',
          modalPrice: 2210,
          prevModal: 2145,
          delta: 65,
          pctChange: 3.0,
          arrivals: 310,
          arrivalsUnit: 'Bags',
          isTopRate: true,
          source: 'Krishi Marata Vahini (KSAMB)'
        }
      },
      meta: {
        lastRunAt: new Date().toISOString(),
        status: 'ok',
        mode: 'snapshot',
        source: 'Krishi Marata Vahini (KSAMB)',
        rows: 8,
        marketsReporting: 5
      },
      logs: []
    });
  });

  app.get('/api/alerts/:district', (req: Request, res: Response) => {
    return res.json([
      {
        id: 'alert_weather_1',
        type: 'weather',
        severity: 'urgent',
        timeAgoEn: '15 mins ago',
        timeAgoKn: '15 ನಿಮಿಷಗಳ ಹಿಂದೆ',
        titleEn: 'Heavy Pre-Monsoon Showers Expected in Haveri (42mm rain)',
        titleKn: 'ಹಾವೇರಿಯಲ್ಲಿ ಭಾರಿ ಮುಂಗಾರು ಪೂರ್ವ ಮಳೆ ನಿರೀಕ್ಷೆ (42 ಮಿ.ಮೀ ಮಳೆ)',
        bodyEn:
          'IMD radar shows convective cloud bands moving over Haveri and Byadgi. Postpone chemical sprays until tomorrow afternoon to avoid rain wash.',
        bodyKn:
          'ಹಾವೇರಿ ಮತ್ತು ಬ್ಯಾಡಗಿ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಭಾರಿ ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆಯಿದೆ. ಔಷಧ ಸಿಂಪಡಣೆಯನ್ನು ನಾಳೆಗೆ ಮುಂದೂಡಿ.',
        audioKannadaUrl: null
      },
      {
        id: 'alert_pest_1',
        type: 'pest',
        severity: 'warning',
        timeAgoEn: '3 hours ago',
        timeAgoKn: '3 ಗಂಟೆಗಳ ಹಿಂದೆ',
        titleEn: 'Rice Blast Cluster Reported in Byadgi / Hirekerur Paddy Belt',
        titleKn: 'ಬ್ಯಾಡಗಿ / ಹಿರೇಕೆರೂರು ಭತ್ತದ ಬೆಲ್ಟ್‌ನಲ್ಲಿ ಬೆಂಕಿ ರೋಗದ ಹರಡುವಿಕೆ',
        bodyEn:
          'UAS agronomists report humid microclimates accelerating blast sporulation on susceptible BPT-5204 nursery beds.',
        bodyKn: 'ಬಿಪಿಟಿ-5204 ಸಸಿಮಡಿಗಳಲ್ಲಿ ಬೆಂಕಿ ರೋಗ ಹರಡುವ ಸಾಧ್ಯತೆ ಹೆಚ್ಚಿದೆ. ಬೆಳೆ ಪರೀಕ್ಷಿಸಿ.',
        audioKannadaUrl: null
      }
    ]);
  });

  app.get('/api/ops/stats', (req: Request, res: Response) => {
    const avgLatency =
      opsTelemetry.latencies.length > 0
        ? Math.round(opsTelemetry.latencies.reduce((a, b) => a + b, 0) / opsTelemetry.latencies.length)
        : 0;
    const cacheRate =
      opsTelemetry.geminiCallsToday > 0
        ? Math.round((opsTelemetry.cacheHits / opsTelemetry.geminiCallsToday) * 100)
        : 0;

    return res.json({
      geminiCallsToday: opsTelemetry.geminiCallsToday,
      cacheHitRatePct: cacheRate,
      averageLatencyMs: avgLatency,
      currentModel: opsTelemetry.liveModel,
      liveModel: opsTelemetry.liveModel,
      planningModel: opsTelemetry.planningModel,
      visionModel: opsTelemetry.visionModel,
      fallbackModel: sanitizeModel(process.env.GEMINI_MODEL_FALLBACK, 'gemini-3.5-flash-lite'),
      lastErrors: opsTelemetry.lastErrors.slice(0, 10),
      serverTime: new Date().toISOString()
    });
  });

  // -------------------------------------------------------------
  // 10. User Data Export & Privacy Wipe
  // -------------------------------------------------------------
  app.get('/api/user/export', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.actor!.uid;
    const diagnoses = await gateway.store.listDiagnoses(uid, 100);
    return res.json({
      exportedAt: new Date().toISOString(),
      uid,
      diagnoses,
      privacyCommitment: 'Tree of Life stores image SHA-256 digests and deletes private scan payloads on request.'
    });
  });

  app.delete('/api/user/delete', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.actor!.uid;
    const deletedCount = await gateway.store.deleteUserDiagnoses(uid);
    return res.json({
      status: 'DELETED',
      deletedDiagnosesCount: deletedCount,
      message: 'All stored diagnosis logs and follow-ups for this user have been deleted.'
    });
  });

  app.get(['/', '/api/health'], (_req: Request, res: Response) => {
    return res.json({
      service: 'Tree of Life Krishi Backend',
      status: 'ok',
      webClientUrl: 'http://localhost:3000',
      endpoints: ['/api/health', '/api/mandi/latest', '/api/reference/all', '/api/diagnose', '/api/ops/stats'],
      serverTime: new Date().toISOString()
    });
  });

  return app;
}

const RESERVED_PLATFORM_PORTS = new Set([3000, 8000, 8080]);

export function resolveServerPort(env: NodeJS.ProcessEnv = process.env): number {
  const parseValidPort = (raw: string | undefined): number | null => {
    if (!raw) return null;
    const parsed = Number(raw.trim());
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) return null;
    return parsed;
  };

  const explicitApiPort = parseValidPort(env.API_PORT);
  if (explicitApiPort !== null) {
    return explicitApiPort;
  }

  const envPort = parseValidPort(env.PORT);
  if (envPort !== null && !RESERVED_PLATFORM_PORTS.has(envPort)) {
    return envPort;
  }

  return 3001;
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectExecution) {
  const PORT = resolveServerPort(process.env);
  const app = createApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[API SERVER] Tree of Life Krishi Backend running on http://localhost:${PORT}`);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[API SERVER] Port ${PORT} is already in use. Stop the conflicting process or set API_PORT to an available port.`
      );
    } else {
      console.error(`[API SERVER] Failed to start server on port ${PORT}:`, err);
    }
    process.exit(1);
  });
}
