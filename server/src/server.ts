import 'dotenv/config';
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
import { MongoAuthoritativeStore } from './mongo-store.js';
import { DualWriteAuthoritativeStore } from './dual-store.js';
import { connectMongo, closeMongo, pingMongo } from './mongo-client.js';
import { resolveDbConfig } from './persistence-utils.js';
import {
  AlertsService,
  DualAlertsMetaStore,
  createFirebaseAlertFcmSender,
  isAlertExpired
} from './alerts-service.js';
import {
  AREA_LOCATION_REGISTRY,
  MARKET_LOCATION_REGISTRY,
  resolveAreaCoordinates,
  resolveMarketLocation
} from './market-registry.js';
import {
  buildNearbyMarketsResponse,
  classifyFreshness,
  coerceHistoricalRecord,
  computeMarketCropTrends,
  type NormalizedHistoricalRecord
} from './market-analytics.js';
import {
  DualReleaseStore,
  ReleaseMetadataSchema,
  ReleaseService,
  createFirebaseFcmSender,
  evaluateUpdateAvailability
} from './release-service.js';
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
  releaseService?: ReleaseService;
  alertsService?: AlertsService;
}) {
  const app = express();
  const gateway = deps?.firebase || firebaseAdmin;
  const registry = deps?.registry || treatmentRegistry;
  const releaseService =
    deps?.releaseService ||
    new ReleaseService({
      store: new DualReleaseStore(gateway.app),
      fcmSender: createFirebaseFcmSender(gateway.app)
    });
  const alertsService =
    deps?.alertsService ||
    new AlertsService({
      store: new DualAlertsMetaStore(gateway.app),
      fcmSender: createFirebaseAlertFcmSender(gateway.app)
    });
  if (
    gateway.store instanceof FirestoreAuthoritativeStore ||
    gateway.store instanceof MongoAuthoritativeStore ||
    gateway.store instanceof DualWriteAuthoritativeStore
  ) {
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
      // Non-blocking upsert so user profiles exist in MongoDB & Firestore even if created via Firebase Auth
      void gateway.store
        .upsertUserProfile(actor.uid, {
          email: actor.email,
          role: actor.role,
          permissions: Array.from(actor.permissions),
          authSource: actor.authSource,
          lastSeenAt: new Date().toISOString()
        })
        .catch(() => {});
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

  // Helper to build ops telemetry snapshot
  function buildOpsTelemetrySnapshot() {
    const avgLatency =
      opsTelemetry.latencies.length > 0
        ? Math.round(opsTelemetry.latencies.reduce((a, b) => a + b, 0) / opsTelemetry.latencies.length)
        : 0;
    const cacheRate =
      opsTelemetry.geminiCallsToday > 0
        ? Math.round((opsTelemetry.cacheHits / opsTelemetry.geminiCallsToday) * 100)
        : 0;
    return {
      geminiCallsToday: opsTelemetry.geminiCallsToday,
      cacheHitRatePct: cacheRate,
      averageLatencyMs: avgLatency,
      currentModel: opsTelemetry.liveModel,
      liveModel: opsTelemetry.liveModel,
      planningModel: opsTelemetry.planningModel,
      visionModel: opsTelemetry.visionModel,
      fallbackModel: sanitizeModel(process.env.GEMINI_MODEL_FALLBACK, 'gemini-3.5-flash-lite'),
      lastErrors: opsTelemetry.lastErrors.slice(0, 10),
      db: gateway.getDbHealth(),
      serverTime: new Date().toISOString()
    };
  }

  // Persist periodic opsTelemetry snapshots (unref'd so tests/CLI exit cleanly)
  const statsIntervalMs = Number(process.env.OPS_STATS_PERSIST_INTERVAL_MS || 5 * 60 * 1000);
  if (statsIntervalMs > 0 && isDirectExecution) {
    const timer = setInterval(() => {
      const snap = buildOpsTelemetrySnapshot();
      void gateway.store
        .recordApiStats({
          timestamp: snap.serverTime,
          geminiCallsToday: snap.geminiCallsToday,
          cacheHitRatePct: snap.cacheHitRatePct,
          averageLatencyMs: snap.averageLatencyMs,
          liveModel: snap.liveModel,
          planningModel: snap.planningModel,
          visionModel: snap.visionModel,
          fallbackModel: snap.fallbackModel,
          lastErrors: snap.lastErrors,
          dbHealth: snap.db
        })
        .catch(() => {});
    }, statsIntervalMs);
    if (typeof timer.unref === 'function') timer.unref();
  }

  // -------------------------------------------------------------
  // 7. Mandi Discovery, Historical Trends & Alerts Endpoints
  // -------------------------------------------------------------
  const mandiQueryCache = new Map<string, { expiresAt: number; payload: any }>();
  const MANDI_CACHE_TTL_MS = Number(process.env.MANDI_QUERY_CACHE_TTL_MS || 60_000);
  const mandiRateWindows = new Map<string, number[]>();
  const MAX_MANDI_REQ_PER_MIN = Number(process.env.MANDI_RATE_LIMIT_PER_MIN || 120);

  function mandiRateLimit(req: Request, res: Response, next: NextFunction) {
    const key = req.ip || 'anon';
    const now = Date.now();
    const recent = (mandiRateWindows.get(key) || []).filter(ts => now - ts < 60_000);
    if (recent.length >= MAX_MANDI_REQ_PER_MIN) {
      return res.status(429).json({ error: 'Too many market requests. Please wait a moment and retry.' });
    }
    recent.push(now);
    mandiRateWindows.set(key, recent);
    next();
  }

  function readFileCacheMandi(): { snapshot: any | null; records: NormalizedHistoricalRecord[] } {
    if (!fs.existsSync(DEMO_STORE_FILE)) return { snapshot: null, records: [] };
    try {
      const data = JSON.parse(fs.readFileSync(DEMO_STORE_FILE, 'utf8'));
      const records: NormalizedHistoricalRecord[] = [];
      for (const raw of Object.values(data?.prices || {})) {
        const coerced = coerceHistoricalRecord(raw);
        if (coerced) records.push(coerced);
      }
      return { snapshot: data, records };
    } catch {
      return { snapshot: null, records: [] };
    }
  }

  async function loadMandiDataset(filter?: {
    marketId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    snapshot: any | null;
    records: NormalizedHistoricalRecord[];
    origin: 'db_live' | 'file_cache' | 'none';
  }> {
    let dbSnapshot: any | null = null;
    let dbRecords: NormalizedHistoricalRecord[] = [];
    try {
      const [snap, rawPrices] = await Promise.all([
        gateway.store.getMandiLatest(),
        gateway.store.listMandiPrices({
          marketId: filter?.marketId,
          startDate: filter?.startDate,
          endDate: filter?.endDate,
          limit: 1000
        })
      ]);
      dbSnapshot = snap;
      for (const r of rawPrices || []) {
        const coerced = coerceHistoricalRecord(r);
        if (coerced) dbRecords.push(coerced);
      }
      if ((dbSnapshot?.latest && Object.keys(dbSnapshot.latest).length > 0) || dbRecords.length > 0) {
        return { snapshot: dbSnapshot, records: dbRecords, origin: 'db_live' };
      }
    } catch (err: any) {
      console.warn(`[MANDI] DB read fallback to local cache: ${scrubSensitiveMessage(err?.message)}`);
    }

    const fileCache = readFileCacheMandi();
    if (fileCache.snapshot || fileCache.records.length > 0) {
      let recs = fileCache.records;
      if (filter?.marketId) {
        recs = recs.filter(r => r.marketId === filter.marketId);
      }
      if (filter?.startDate) {
        recs = recs.filter(r => r.date >= filter.startDate!);
      }
      if (filter?.endDate) {
        recs = recs.filter(r => r.date <= filter.endDate!);
      }
      return { snapshot: fileCache.snapshot, records: recs, origin: 'file_cache' };
    }
    return { snapshot: null, records: [], origin: 'none' };
  }

  app.get('/api/mandi/locations', mandiRateLimit, (_req: Request, res: Response) => {
    const districtsMap = new Map<string, { district: string; districtKn: string; taluks: Map<string, { taluk: string; talukKn: string; villages: Array<{ village: string; villageKn?: string; lat: number; lng: number }> }> }>();
    for (const a of AREA_LOCATION_REGISTRY) {
      if (!districtsMap.has(a.district)) {
        districtsMap.set(a.district, { district: a.district, districtKn: a.districtKn, taluks: new Map() });
      }
      const d = districtsMap.get(a.district)!;
      if (!d.taluks.has(a.taluk)) {
        d.taluks.set(a.taluk, { taluk: a.taluk, talukKn: a.talukKn, villages: [] });
      }
      if (a.village) {
        d.taluks.get(a.taluk)!.villages.push({ village: a.village, villageKn: a.villageKn, lat: a.lat, lng: a.lng });
      }
    }
    return res.json({
      coordinateSource: 'OpenStreetMap / GeoNames WGS84 reference coordinates',
      distanceMethod: 'Haversine great-circle straight-line distance (km)',
      districts: Array.from(districtsMap.values()).map(d => ({
        district: d.district,
        districtKn: d.districtKn,
        taluks: Array.from(d.taluks.values())
      })),
      areas: AREA_LOCATION_REGISTRY,
      markets: MARKET_LOCATION_REGISTRY
    });
  });

  app.get('/api/mandi/nearby', mandiRateLimit, async (req: Request, res: Response) => {
    try {
      const rawRadius = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : 75;
      if (!Number.isFinite(rawRadius) || rawRadius < 5 || rawRadius > 500) {
        return res.status(400).json({ error: 'radiusKm must be a number between 5 and 500.' });
      }
      const radiusKm = Math.round(rawRadius);
      const refresh = String(req.query.refresh || '').toLowerCase() === 'true';

      let centerLat: number | null = null;
      let centerLng: number | null = null;
      let centerLabel = '';
      let centerMode: 'gps' | 'manual' = 'manual';

      if (req.query.lat !== undefined || req.query.lng !== undefined) {
        const lat = Number(req.query.lat);
        const lng = Number(req.query.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          return res.status(400).json({ error: 'Valid lat (-90..90) and lng (-180..180) coordinates are required.' });
        }
        centerLat = lat;
        centerLng = lng;
        centerMode = 'gps';
        centerLabel = `Device Location (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
      } else {
        const district = String(req.query.district || '').trim();
        const taluk = String(req.query.taluk || '').trim();
        const village = String(req.query.village || '').trim();
        if (!district && !taluk && !village) {
          return res.status(400).json({
            error: 'Provide either device coordinates (lat, lng) or a manual location (district, taluk, or village).'
          });
        }
        const resolved = resolveAreaCoordinates({ district, taluk, village });
        if (!resolved) {
          return res.status(404).json({
            error: 'Coordinates unavailable for the selected area. Choose a supported district, taluk, or village.',
            code: 'LOCATION_COORDINATES_UNAVAILABLE'
          });
        }
        centerLat = resolved.lat;
        centerLng = resolved.lng;
        centerMode = 'manual';
        centerLabel = [resolved.village, resolved.taluk, resolved.district].filter(Boolean).join(', ');
      }

      const cacheKey = `nearby:${centerMode}:${centerLat.toFixed(3)}:${centerLng.toFixed(3)}:${radiusKm}`;
      const cached = mandiQueryCache.get(cacheKey);
      if (!refresh && cached && cached.expiresAt > Date.now()) {
        return res.json({ ...cached.payload, cacheHit: true });
      }

      const dataset = await loadMandiDataset();
      const payload = buildNearbyMarketsResponse({
        centerLat,
        centerLng,
        centerLabel,
        centerMode,
        radiusKm,
        registry: MARKET_LOCATION_REGISTRY,
        snapshot: dataset.snapshot,
        historicalRecords: dataset.records,
        origin: dataset.origin
      });

      mandiQueryCache.set(cacheKey, { expiresAt: Date.now() + MANDI_CACHE_TTL_MS, payload });
      return res.json({ ...payload, cacheHit: false });
    } catch (err: any) {
      return res.status(503).json({
        error: 'Unable to load nearby APMC markets.',
        details: scrubSensitiveMessage(err?.message)
      });
    }
  });

  app.get('/api/mandi/markets/:marketId/trends', mandiRateLimit, async (req: Request, res: Response) => {
    try {
      const market = resolveMarketLocation(req.params.marketId);
      if (!market) {
        return res.status(404).json({
          error: `Unknown APMC market '${req.params.marketId}'.`,
          code: 'MARKET_NOT_FOUND'
        });
      }

      const rawStart = req.query.startDate ? String(req.query.startDate).trim() : '';
      const rawEnd = req.query.endDate ? String(req.query.endDate).trim() : '';
      const rawDays = req.query.days ? String(req.query.days).trim() : '';

      let startDate: string | null = null;
      let endDate: string | null = null;

      if (rawStart && !/^\d{4}-\d{2}-\d{2}$/.test(rawStart)) {
        return res.status(400).json({ error: 'startDate must be YYYY-MM-DD.' });
      }
      if (rawEnd && !/^\d{4}-\d{2}-\d{2}$/.test(rawEnd)) {
        return res.status(400).json({ error: 'endDate must be YYYY-MM-DD.' });
      }

      if (rawStart || rawEnd) {
        startDate = rawStart || null;
        endDate = rawEnd || null;
      } else if (rawDays && rawDays.toLowerCase() !== 'all') {
        const days = Number(rawDays);
        if (!Number.isFinite(days) || days < 1 || days > 3650) {
          return res.status(400).json({ error: 'days must be a positive number (1..3650) or "all".' });
        }
        const now = new Date();
        endDate = now.toISOString().split('T')[0];
        const start = new Date(now.getTime() - days * 86_400_000);
        startDate = start.toISOString().split('T')[0];
      }

      const dataset = await loadMandiDataset({
        marketId: market.marketId,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      });

      // Also include matching entries from latest snapshot if missing from historical query
      const combined = [...dataset.records];
      if (dataset.snapshot?.latest) {
        for (const raw of Object.values(dataset.snapshot.latest)) {
          const c = coerceHistoricalRecord(raw);
          if (c && c.marketId === market.marketId) {
            combined.push(c);
          }
        }
      }

      const result = computeMarketCropTrends({
        market,
        startDate,
        endDate,
        records: combined,
        lastUpdatedAt: dataset.snapshot?.meta?.lastRunAt || null,
        origin: dataset.origin,
        metaMode: dataset.snapshot?.meta?.mode || null
      });

      return res.json(result);
    } catch (err: any) {
      return res.status(503).json({
        error: 'Unable to load crop and arrival trends for this market.',
        details: scrubSensitiveMessage(err?.message)
      });
    }
  });

  app.get('/api/mandi/latest', async (_req: Request, res: Response) => {
    try {
      const dbSnapshot = await gateway.store.getMandiLatest();
      if (dbSnapshot && dbSnapshot.latest && Object.keys(dbSnapshot.latest).length > 0) {
        const latestDates = Object.values(dbSnapshot.latest)
          .map((x: any) => String(x?.date || ''))
          .filter(Boolean)
          .sort();
        const freshness = classifyFreshness({
          latestObservationDate: latestDates[latestDates.length - 1] || null,
          lastUpdatedAt: dbSnapshot.meta?.lastRunAt || null,
          origin: 'db_live',
          metaMode: dbSnapshot.meta?.mode || null
        });
        return res.json({ ...dbSnapshot, freshness });
      }
    } catch (err: any) {
      console.warn(`[MANDI] DB read fallback to local cache: ${scrubSensitiveMessage(err?.message)}`);
    }

    if (fs.existsSync(DEMO_STORE_FILE)) {
      try {
        const data = JSON.parse(fs.readFileSync(DEMO_STORE_FILE, 'utf8'));
        const latestDates = Object.values(data?.latest || {})
          .map((x: any) => String(x?.date || ''))
          .filter(Boolean)
          .sort();
        const freshness = classifyFreshness({
          latestObservationDate: latestDates[latestDates.length - 1] || null,
          lastUpdatedAt: data?.meta?.lastRunAt || null,
          origin: 'file_cache',
          metaMode: data?.meta?.mode || 'replay'
        });
        return res.json({ ...data, freshness });
      } catch {
        // Fallback below
      }
    }
    return res.json({
      latest: {},
      meta: {
        lastRunAt: null,
        status: 'unavailable',
        mode: 'unavailable',
        source: 'Unavailable',
        rows: 0,
        marketsReporting: 0
      },
      freshness: classifyFreshness({ latestObservationDate: null, lastUpdatedAt: null, origin: 'none' }),
      logs: []
    });
  });

  // -------------------------------------------------------------
  // 9b. Source-Backed Alerts API (Weather + APMC + User Records)
  // -------------------------------------------------------------
  const alertsRefreshWindows = new Map<string, number[]>();
  function alertsRateLimit(req: Request, res: Response, next: NextFunction) {
    const key = req.ip || 'local';
    const now = Date.now();
    const recent = (alertsRefreshWindows.get(key) || []).filter(t => now - t < 60_000);
    if (recent.length >= 20) {
      return res.status(429).json({ error: 'Too many alert refresh requests. Please retry shortly.' });
    }
    recent.push(now);
    alertsRefreshWindows.set(key, recent);
    next();
  }

  async function loadAlertsContextForUser(uid: string) {
    const [activePlan, diagnoses] = await Promise.all([
      gateway.store.getCurrentPlanState(uid).then(m => m?.latestResponse || null).catch(() => null),
      gateway.store.listDiagnoses(uid, 10).catch(() => [])
    ]);
    return { activePlan, diagnoses };
  }

  app.get('/api/alerts', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const district = String(req.query.district || 'Haveri').trim() || 'Haveri';
      const typeFilter = req.query.type ? String(req.query.type).trim().toLowerCase() : 'all';
      const unreadOnly = String(req.query.unreadOnly || '').toLowerCase() === 'true';
      const includeExpired = String(req.query.includeExpired || '').toLowerCase() === 'true';
      const refresh = String(req.query.refresh || '').toLowerCase() === 'true';
      const limit = req.query.limit !== undefined ? Number(req.query.limit) : 25;
      const offset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

      let liveSourceStatus: any = undefined;
      if (refresh) {
        const dataset = await loadMandiDataset();
        const gen = await alertsService.refreshRegionalAlerts({
          district,
          mandiRecords: dataset.records,
          mandiLastUpdatedAt: dataset.snapshot?.meta?.lastRunAt || null,
          force: true
        });
        liveSourceStatus = gen.sourceStatus;
        // Also sync generated regional alerts into gateway.store so legacy reads stay aligned
        for (const a of gen.alerts) {
          void gateway.store.saveAlert(a).catch(() => {});
        }
      }

      const { activePlan, diagnoses } = await loadAlertsContextForUser(uid);
      const result = await alertsService.listAlertsForUser({
        uid,
        district,
        typeFilter,
        unreadOnly,
        includeExpired,
        limit: Number.isFinite(limit) ? limit : 25,
        offset: Number.isFinite(offset) ? offset : 0,
        activePlan,
        diagnoses,
        liveSourceStatus
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(503).json({
        error: 'Unable to load source-backed alerts.',
        details: scrubSensitiveMessage(err?.message)
      });
    }
  });

  app.post('/api/alerts/refresh', authMiddleware, alertsRateLimit, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const district = String(req.body?.district || req.query.district || 'Haveri').trim() || 'Haveri';
      const lat = req.body?.lat !== undefined ? Number(req.body.lat) : undefined;
      const lng = req.body?.lng !== undefined ? Number(req.body.lng) : undefined;
      const dataset = await loadMandiDataset();
      const gen = await alertsService.refreshRegionalAlerts({
        district,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        mandiRecords: dataset.records,
        mandiLastUpdatedAt: dataset.snapshot?.meta?.lastRunAt || null,
        force: true
      });
      for (const a of gen.alerts) {
        void gateway.store.saveAlert(a).catch(() => {});
      }
      // Deduplicated dry-run-safe push dispatch (only actually sends if SEND_ALERT_NOTIFICATIONS=true)
      const pushSummary = await alertsService.dispatchPushAlerts({
        alerts: gen.alerts,
        dryRun: true
      });
      const { activePlan, diagnoses } = await loadAlertsContextForUser(uid);
      const listing = await alertsService.listAlertsForUser({
        uid,
        district,
        activePlan,
        diagnoses,
        liveSourceStatus: gen.sourceStatus
      });
      return res.json({ ...listing, generatedAt: gen.generatedAt, pushSummary });
    } catch (err: any) {
      return res.status(503).json({
        error: 'Failed to refresh alerts from live sources.',
        details: scrubSensitiveMessage(err?.message)
      });
    }
  });

  app.get('/api/alerts/preferences', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const district = String(req.query.district || 'Haveri').trim() || 'Haveri';
      const prefs = await alertsService.getPreferences(uid, district);
      return res.json(prefs);
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.put('/api/alerts/preferences', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const updated = await alertsService.updatePreferences(uid, req.body || {});
      return res.json(updated);
    } catch (err: any) {
      return res.status(400).json({ error: 'Invalid alert preferences', details: scrubSensitiveMessage(err?.message) });
    }
  });

  app.post('/api/alerts/notifications/register', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const { token, district, optedIn, platform } = req.body || {};
      const record = await alertsService.registerAlertToken({
        uid,
        token: String(token || ''),
        district: String(district || 'Haveri'),
        optedIn: Boolean(optedIn),
        platform: platform === 'web' ? 'web' : 'android'
      });
      return res.json({ status: 'REGISTERED', ...record });
    } catch (err: any) {
      return res.status(400).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.delete('/api/alerts/notifications/token', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const token = req.query.token ? String(req.query.token) : req.body?.token ? String(req.body.token) : undefined;
      const deletedCount = await alertsService.deleteAlertToken(uid, token);
      return res.json({ status: 'OPTED_OUT', deletedCount });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.post('/api/alerts/read-all', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const district = String(req.body?.district || 'Haveri').trim() || 'Haveri';
      const ids = Array.isArray(req.body?.alertIds) ? req.body.alertIds.map(String) : undefined;
      const count = await alertsService.markAllRead(uid, district, ids);
      return res.json({ status: 'READ_ALL', markedCount: count });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.post('/api/alerts/:alertId/read', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      await alertsService.markAlertRead(uid, String(req.params.alertId || ''));
      return res.json({ status: 'READ', alertId: req.params.alertId });
    } catch (err: any) {
      return res.status(400).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  // Backwards-compatible district alerts read (STRICTLY DB-backed; NEVER returns seeded/default fake alerts)
  app.get('/api/alerts/:district', async (req: Request, res: Response) => {
    const district = String(req.params.district || 'Haveri').trim() || 'Haveri';
    const now = new Date();
    try {
      const dbAlerts = await gateway.store.listAlerts(district);
      const valid = (dbAlerts || []).filter(a => !isAlertExpired(a, now));
      return res.json(valid);
    } catch (err: any) {
      console.warn(`[ALERTS] DB read failed for ${district}: ${scrubSensitiveMessage(err?.message)}`);
      return res.status(503).json([]);
    }
  });

  app.get('/api/ops/stats', async (_req: Request, res: Response) => {
    const snap = buildOpsTelemetrySnapshot();
    if (gateway.mongoConfigured) {
      const mongoPing = await pingMongo();
      snap.db.mongo.connected = mongoPing.connected;
    }
    void gateway.store
      .recordApiStats({
        timestamp: snap.serverTime,
        geminiCallsToday: snap.geminiCallsToday,
        cacheHitRatePct: snap.cacheHitRatePct,
        averageLatencyMs: snap.averageLatencyMs,
        liveModel: snap.liveModel,
        planningModel: snap.planningModel,
        visionModel: snap.visionModel,
        fallbackModel: snap.fallbackModel,
        lastErrors: snap.lastErrors,
        dbHealth: snap.db
      })
      .catch(() => {});
    return res.json(snap);
  });

  // -------------------------------------------------------------
  // 10b. Android App Release Metadata & FCM Opt-In Notifications
  // -------------------------------------------------------------
  app.get('/api/app-release/latest', async (req: Request, res: Response) => {
    try {
      const refresh = String(req.query.refresh || '').toLowerCase() === 'true';
      const latest = await releaseService.getLatestRelease(refresh);

      const rawCode = req.query.currentVersionCode;
      const rawName = req.query.currentVersionName;
      const rawSdk = req.query.deviceSdk;
      if (rawCode !== undefined) {
        const currentVersionCode = Number(rawCode);
        const currentVersionName = String(rawName || '0.0.0');
        const deviceSdk = rawSdk !== undefined ? Number(rawSdk) : undefined;
        const evaluation = evaluateUpdateAvailability({
          currentVersionCode: Number.isFinite(currentVersionCode) ? currentVersionCode : 0,
          currentVersionName,
          deviceSdk: deviceSdk !== undefined && Number.isFinite(deviceSdk) ? deviceSdk : undefined,
          latestRelease: latest
        });
        return res.json({ latest, updateEvaluation: evaluation });
      }

      if (!latest) {
        return res.status(404).json({
          error: 'No published app release metadata available yet.',
          latest: null
        });
      }
      return res.json(latest);
    } catch (err: any) {
      return res.status(503).json({
        error: 'Unable to fetch release metadata.',
        details: scrubSensitiveMessage(err?.message)
      });
    }
  });

  app.post('/api/app-release/notifications/register', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const { token, optedIn, appVersionCode, platform } = req.body || {};
      const record = await releaseService.registerNotificationToken({
        uid,
        token: String(token || ''),
        optedIn: Boolean(optedIn),
        appVersionCode: typeof appVersionCode === 'number' ? appVersionCode : undefined,
        platform: platform === 'web' ? 'web' : 'android'
      });
      return res.json({ status: 'REGISTERED', topic: record.topic, optedIn: record.optedIn });
    } catch (err: any) {
      return res.status(400).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.delete('/api/app-release/notifications/token', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const token = req.query.token ? String(req.query.token) : req.body?.token ? String(req.body.token) : undefined;
      const deletedCount = await releaseService.optOutAndDeleteToken(uid, token);
      return res.json({ status: 'OPTED_OUT', deletedCount });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err?.message) });
    }
  });

  app.post(
    '/api/admin/app-release/publish',
    authMiddleware,
    requirePermission('ADMIN'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const parsed = ReleaseMetadataSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'Invalid release metadata payload',
            details: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
          });
        }
        const saved = await releaseService.publishRelease(parsed.data);
        const notify = req.body?.sendNotification === true;
        const notification = notify
          ? await releaseService.notifyOptedInUsers(saved, { dryRun: req.body?.dryRun !== false })
          : null;
        return res.json({ status: 'PUBLISHED', release: saved, notification });
      } catch (err: any) {
        return res.status(400).json({ error: scrubSensitiveMessage(err?.message) });
      }
    }
  );

  // -------------------------------------------------------------
  // 10. User Data Export & Privacy Wipe (All Collections Across Both DBs)
  // -------------------------------------------------------------
  app.get('/api/user/export', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const exportBundle = await gateway.store.exportUserData(uid);
      return res.json({
        exportedAt: new Date().toISOString(),
        uid,
        ...exportBundle,
        privacyCommitment: 'Tree of Life stores image SHA-256 digests and deletes private scan payloads on request.'
      });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  app.delete('/api/user/delete', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = req.actor!.uid;
      const deletedCounts = await gateway.store.deleteAllUserData(uid);
      return res.json({
        status: 'DELETED',
        deletedDiagnosesCount: deletedCounts.diagnoses || 0,
        deletedCounts,
        message: 'All stored user profile, farm plans, inventory, diagnoses, follow-ups, and idempotency records have been deleted.'
      });
    } catch (err: any) {
      return res.status(500).json({ error: scrubSensitiveMessage(err.message) });
    }
  });

  app.get(['/', '/api/health'], async (_req: Request, res: Response) => {
    const dbHealth = gateway.getDbHealth();
    if (gateway.mongoConfigured) {
      const mongoPing = await pingMongo();
      dbHealth.mongo.connected = mongoPing.connected;
    }
    return res.json({
      service: 'Tree of Life Krishi Backend',
      status: 'ok',
      webClientUrl: 'http://localhost:3000',
      db: dbHealth,
      endpoints: [
        '/api/health',
        '/api/mandi/latest',
        '/api/alerts',
        '/api/alerts/Haveri',
        '/api/reference/all',
        '/api/diagnose',
        '/api/ops/stats',
        '/api/user/export'
      ],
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
  const dbCfg = resolveDbConfig(process.env);
  if (dbCfg.mongoUri && (dbCfg.mode === 'mongo' || dbCfg.mode === 'dual')) {
    void connectMongo(dbCfg.mongoUri, dbCfg.mongoDbName).catch(() => {
      // Logged inside connectMongo; server continues cleanly with Firestore / degraded mode
    });
  }
  const alertsScheduler = new AlertsService({
    store: new DualAlertsMetaStore(firebaseAdmin.app),
    fcmSender: createFirebaseAlertFcmSender(firebaseAdmin.app)
  });
  const app = createApp({ alertsService: alertsScheduler });
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[API SERVER] Tree of Life Krishi Backend running on http://localhost:${PORT}`);
    console.log(`[DB CONFIG] mode=${dbCfg.mode} primaryRead=${dbCfg.primaryRead} strict=${dbCfg.dualWriteStrict}`);
  });
  // Periodic idempotent regional alerts refresh (disabled in tests; push remains dry-run unless SEND_ALERT_NOTIFICATIONS=true)
  const alertIntervalMs = Number(process.env.ALERTS_JOB_INTERVAL_MS || 30 * 60_000);
  const runAlertJob = async () => {
    try {
      const districts = String(process.env.ALERTS_DISTRICTS || 'Haveri,Davanagere,Shivamogga,Bagalkot')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const rawPrices = await firebaseAdmin.store.listMandiPrices({ limit: 1000 }).catch(() => []);
      const normalized = (rawPrices || []).map(coerceHistoricalRecord).filter((x): x is NormalizedHistoricalRecord => Boolean(x));
      for (const dist of districts) {
        const res = await alertsScheduler.refreshRegionalAlerts({
          district: dist,
          mandiRecords: normalized,
          force: false
        });
        for (const a of res.alerts) {
          void firebaseAdmin.store.saveAlert(a).catch(() => {});
        }
        await alertsScheduler.dispatchPushAlerts({
          alerts: res.alerts,
          dryRun: process.env.SEND_ALERT_NOTIFICATIONS !== 'true'
        });
      }
    } catch (err: any) {
      console.warn(`[ALERTS JOB] Skipped run: ${scrubSensitiveMessage(err?.message)}`);
    }
  };
  let alertTimer: NodeJS.Timeout | null = null;
  if (process.env.NODE_ENV !== 'test' && Number.isFinite(alertIntervalMs) && alertIntervalMs >= 60_000) {
    alertTimer = setInterval(() => { void runAlertJob(); }, alertIntervalMs);
    alertTimer.unref();
    setTimeout(() => { void runAlertJob(); }, 5000).unref();
  }
  const shutdown = async () => {
    if (alertTimer) clearInterval(alertTimer);
    server.close();
    await closeMongo();
    process.exit(0);
  };
  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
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
