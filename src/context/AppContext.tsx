import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import enTranslations from '../i18n/en.json';
import knTranslations from '../i18n/kn.json';
import { auth, getAuthToken } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  offlineStore,
  type PendingScanItem,
  type StoredDiagnosisRecord,
  type PlanSyncState,
  type StoredPlanDraftRecord
} from '../lib/offlineStore';
import { apiRequest, createIdempotencyKey, planApi, alertsApi, ApiHttpError } from '../lib/apiClient';
import { parsePaiseBigInt } from '../lib/money';

export interface UserProfile {
  name: string;
  village: string;
  taluk: string;
  district: string;
  acres: number;
  crops: string[];
}

export interface CaptureState {
  upperImage: string | null;
  canopyImage: string | null;
  undersideImage: string | null;
  selectedVariety: string;
  varietySource: 'ai' | 'ocr' | 'registry' | 'skipped';
  selectedCrop: string;
  seedTagData?: Record<string, any> | null;
  farmerReportedSymptoms?: string;
  growthStage?: string;
  followUpOfId?: string | null;
  treatmentAppliedNote?: string;
  daysSinceLastScan?: number;
}

export interface AppContextType {
  lang: 'en' | 'kn';
  setLang: (lang: 'en' | 'kn') => void;
  toggleLang: () => void;
  t: (key: string) => string;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  role: 'farmer' | 'expert';
  setRole: (r: 'farmer' | 'expert') => void;
  toggleRole: () => void;
  profile: UserProfile;
  setProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  capture: CaptureState;
  setCapture: React.Dispatch<React.SetStateAction<CaptureState>>;
  latestDiagnosis: any | null;
  setLatestDiagnosis: (diag: any) => void;
  diagnosisHistory: StoredDiagnosisRecord[];
  pendingScans: PendingScanItem[];
  refreshOfflineState: () => Promise<void>;
  appliedScenario: string | null;
  setAppliedScenario: (s: string | null) => void;
  activities: any[];
  addActivity: (act: any) => void;
  planRequest: any;
  canonicalPlan: any | null;
  planSyncState: PlanSyncState;
  planLoading: boolean;
  planError: string | null;
  pendingPlanOpsCount: number;
  pendingMergeConflict: {
    localDraft: StoredPlanDraftRecord;
    cloudPlan: any | null;
  } | null;
  refreshPlanFromServer: () => Promise<void>;
  savePlanGenerate: (nextRequest: any) => Promise<any>;
  loadSampleTemplate: () => Promise<any>;
  updatePlanOptions: (patch: {
    horizonMode?: 'ROLLING_12M' | 'APR_MAR';
    forecastMode?: 'CONSERVATIVE' | 'BASE' | 'OPTIMISTIC';
    taluk?: string | null;
    openingCashBalancePaise?: string | null;
    appliedScenarioId?: 'scenario_a' | 'scenario_b' | 'scenario_c' | null;
    minimumReservePaise?: string | null;
    waterCapacityLitresPerDay?: number | null;
    familyLabourPersonDaysPerMonth?: number | null;
    kccBankCategory?: 'COMMERCIAL_BANK' | 'SMALL_FINANCE_BANK' | 'REGIONAL_RURAL_BANK' | 'RURAL_COOPERATIVE_BANK';
  }) => Promise<any>;
  applyScenarioCanonical: (scenarioId: 'scenario_a' | 'scenario_b' | 'scenario_c', kccCustomTerms?: any) => Promise<any>;
  commitPlanMutation: (endpoint: string, payload: any, optimisticRequestPatch?: any) => Promise<any>;
  flushPlanQueue: () => Promise<void>;
  confirmMergePlan: (strategy: 'USE_LOCAL_DRAFT' | 'KEEP_CLOUD_PLAN' | 'MERGE_ACTIVITIES_AND_RECORDS') => Promise<void>;
  alerts: any[];
  alertsSourceStatus: Record<string, any> | null;
  alertsThresholds: Record<string, any> | null;
  alertsLoading: boolean;
  alertsError: string | null;
  refreshAlerts: (forceRefresh?: boolean) => Promise<void>;
  readAlertIds: Set<string>;
  markAlertRead: (id: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  unreadAlertCount: number;
  mandiFlash: boolean;
  triggerMandiFlash: () => void;
  mandiData: any;
  setMandiData: (data: any) => void;
  firebaseUser: User | null;
  authToken: string | null;
}

const AppContext = createContext<AppContextType | null>(null);

function createEmptyPlanRequest(profile: UserProfile): any {
  return {
    horizonMode: 'ROLLING_12M',
    forecastMode: 'BASE',
    appliedScenarioId: null,
    farmProfile: {
      farmerName: profile.name,
      district: profile.district || 'Haveri',
      taluk: profile.taluk || null,
      village: profile.village || null,
      openingCashBalancePaise: null,
      minimumReservePaise: null,
      waterCapacityLitresPerDay: null,
      familyLabourPersonDaysPerMonth: null,
      bankCategory: 'COMMERCIAL_BANK'
    },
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

function hasAnyFarmRecords(req: any): boolean {
  if (!req) return false;
  return Boolean(
    (req.cropCycles && req.cropCycles.length > 0) ||
      (req.activities && req.activities.length > 0) ||
      (req.directExpenses && req.directExpenses.length > 0) ||
      (req.inputPurchases && req.inputPurchases.length > 0) ||
      (req.openingInventoryLots && req.openingInventoryLots.length > 0) ||
      (req.harvestEvents && req.harvestEvents.length > 0) ||
      (req.cropSales && req.cropSales.length > 0) ||
      req.farmProfile?.openingCashBalancePaise
  );
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<'en' | 'kn'>('en');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [role, setRole] = useState<'farmer' | 'expert'>('farmer');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>({
    name: 'Ramesh Gowda',
    village: 'Devihosur',
    taluk: 'Haveri',
    district: 'Haveri',
    acres: 0,
    crops: []
  });

  const [capture, setCapture] = useState<CaptureState>({
    upperImage: null,
    canopyImage: null,
    undersideImage: null,
    selectedVariety: 'BPT-5204 (Samba Mahsuri)',
    varietySource: 'ai',
    selectedCrop: 'paddy',
    seedTagData: null,
    farmerReportedSymptoms: '',
    growthStage: '',
    followUpOfId: null,
    treatmentAppliedNote: '',
    daysSinceLastScan: undefined
  });

  const [latestDiagnosis, setLatestDiagnosisState] = useState<any | null>(null);
  const [diagnosisHistory, setDiagnosisHistory] = useState<StoredDiagnosisRecord[]>([]);
  const [pendingScans, setPendingScans] = useState<PendingScanItem[]>([]);

  // Canonical 12-Month Farm Plan state (starts empty — never invents baseline income!)
  const [planRequest, setPlanRequest] = useState<any>(() => createEmptyPlanRequest(profile));
  const [canonicalPlan, setCanonicalPlan] = useState<any | null>(null);
  const [planSyncState, setPlanSyncState] = useState<PlanSyncState>('LOCAL_DRAFT');
  const [planLoading, setPlanLoading] = useState<boolean>(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [pendingPlanOpsCount, setPendingPlanOpsCount] = useState<number>(0);
  const [pendingMergeConflict, setPendingMergeConflict] = useState<{
    localDraft: StoredPlanDraftRecord;
    cloudPlan: any | null;
  } | null>(null);

  const [appliedScenario, setAppliedScenarioState] = useState<string | null>(null);

  // Derived compatibility list for HomeScreen status capsule & zero-hardcoding guarantees
  const activities = React.useMemo(() => {
    const cycles: any[] = (planRequest?.cropCycles || []).map((c: any) => ({
      id: c.cropCycleId,
      type: 'crop',
      name: c.cropName,
      variety: c.variety || '',
      area: c.acres ? `${c.acres} acres` : '',
      cropCycleId: c.cropCycleId,
      monthlyEstimate: 0
    }));
    const rawActs: any[] = (planRequest?.activities || []).map((a: any) => {
      const inf = parsePaiseBigInt(a.expectedInflowPaise) ?? 0n;
      const out = parsePaiseBigInt(a.expectedOutflowPaise) ?? 0n;
      const estInr = Number((inf - out) / 100n);
      return {
        id: a.id,
        type: String(a.type || 'CROP').toLowerCase(),
        name: a.name,
        variety: a.variety || '',
        area: a.acres ? `${a.acres} acres` : '',
        monthlyEstimate: Number.isSafeInteger(estInr) ? estInr : 0
      };
    });
    return [...cycles, ...rawActs];
  }, [planRequest]);

  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertsSourceStatus, setAlertsSourceStatus] = useState<Record<string, any> | null>(null);
  const [alertsThresholds, setAlertsThresholds] = useState<Record<string, any> | null>(null);
  const [alertsLoading, setAlertsLoading] = useState<boolean>(false);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [readAlertIds, setReadAlertIds] = useState<Set<string>>(new Set());
  const [mandiFlash, setMandiFlash] = useState<boolean>(false);
  const [mandiData, setMandiData] = useState<any>(null);

  const refreshOfflineState = useCallback(async () => {
    try {
      const [hist, pend, draft, planOps] = await Promise.all([
        offlineStore.listHistory(),
        offlineStore.listPendingScans(),
        offlineStore.getPlanDraft('active_plan_draft'),
        offlineStore.listPendingPlanOperations()
      ]);
      setDiagnosisHistory(hist);
      setPendingScans(pend);
      setPendingPlanOpsCount(planOps.length);
      if (draft) {
        setPlanRequest(draft.requestPayload || createEmptyPlanRequest(profile));
        if (draft.cachedResponse) {
          setCanonicalPlan(draft.cachedResponse);
          setAppliedScenarioState(draft.cachedResponse.appliedScenarioId || null);
        }
        setPlanSyncState(draft.syncState);
      }
    } catch {
      // IndexedDB unavailable in restricted environments
    }
  }, [profile]);

  const persistLocalDraft = useCallback(
    async (nextReq: any, nextPlan: any | null, syncState: PlanSyncState, uid: string | null) => {
      try {
        await offlineStore.savePlanDraft({
          draftKey: 'active_plan_draft',
          ownerUid: uid,
          syncState,
          planVersion: nextPlan?.planVersion ?? null,
          updatedAt: new Date().toISOString(),
          requestPayload: nextReq,
          cachedResponse: nextPlan
        });
        const ops = await offlineStore.listPendingPlanOperations();
        setPendingPlanOpsCount(ops.length);
      } catch {
        // Best-effort offline cache
      }
    },
    []
  );

  const savePlanGenerate = useCallback(
    async (nextRequest: any) => {
      setPlanLoading(true);
      setPlanError(null);
      const enriched = {
        ...nextRequest,
        expectedPlanVersion: canonicalPlan?.planVersion ?? nextRequest?.expectedPlanVersion ?? null
      };
      setPlanRequest(enriched);
      const uid = firebaseUser?.uid || null;

      const idempKey = createIdempotencyKey('plan_gen');
      try {
        const res = await planApi.generatePlan(enriched, idempKey);
        const plan = res?.plan || res;
        const reqOut = res?.requestState || enriched;
        setPlanRequest(reqOut);
        setCanonicalPlan(plan);
        setAppliedScenarioState(plan?.appliedScenarioId || null);
        setPlanSyncState('AUTHORITATIVE_SYNCED');
        await persistLocalDraft(reqOut, plan, 'AUTHORITATIVE_SYNCED', uid);
        return plan;
      } catch (err: any) {
        if (err instanceof ApiHttpError && err.status >= 400 && err.status < 500) {
          setPlanError(err.message || `HTTP ${err.status}`);
          throw err;
        }
        // Network/offline: keep local draft and queue authoritative generate op
        await offlineStore.enqueuePlanOperation({
          clientOperationId: idempKey,
          endpoint: '/api/plan/generate',
          method: 'POST',
          payload: enriched,
          createdAt: new Date().toISOString()
        });
        setPlanSyncState('PENDING_CALCULATION');
        setPlanError(err?.message || 'Offline — saved to queue for recalculation when online');
        await persistLocalDraft(enriched, canonicalPlan, 'PENDING_CALCULATION', uid);
        return canonicalPlan;
      } finally {
        setPlanLoading(false);
      }
    },
    [canonicalPlan, firebaseUser?.uid, persistLocalDraft]
  );

  const refreshPlanFromServer = useCallback(async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const localDraft = await offlineStore.getPlanDraft('active_plan_draft');
      const res = await planApi.getCurrentPlan();
      const cloudPlan = res?.plan || null;
      const cloudReq = res?.requestState || null;

      // Detect pre-sign-in offline local draft vs cloud conflict cleanly
      if (
        firebaseUser?.uid &&
        localDraft &&
        localDraft.ownerUid === null &&
        localDraft.syncState !== 'AUTHORITATIVE_SYNCED' &&
        hasAnyFarmRecords(localDraft.requestPayload)
      ) {
        setPendingMergeConflict({ localDraft, cloudPlan });
        if (cloudPlan) {
          setCanonicalPlan(cloudPlan);
          setPlanRequest(cloudReq || createEmptyPlanRequest(profile));
          setAppliedScenarioState(cloudPlan.appliedScenarioId || null);
          setPlanSyncState('AUTHORITATIVE_SYNCED');
        }
        return;
      }

      if (cloudPlan) {
        setCanonicalPlan(cloudPlan);
        setPlanRequest(cloudReq || createEmptyPlanRequest(profile));
        setAppliedScenarioState(cloudPlan.appliedScenarioId || null);
        setPlanSyncState('AUTHORITATIVE_SYNCED');
        await persistLocalDraft(cloudReq || planRequest, cloudPlan, 'AUTHORITATIVE_SYNCED', firebaseUser?.uid || null);
      } else {
        setCanonicalPlan(null);
        setPlanSyncState(hasAnyFarmRecords(planRequest) ? 'LOCAL_DRAFT' : 'AUTHORITATIVE_SYNCED');
      }
    } catch (err: any) {
      if (canonicalPlan) {
        setPlanSyncState('CACHED_FORECAST');
      }
      setPlanError(err?.message || null);
    } finally {
      setPlanLoading(false);
    }
  }, [canonicalPlan, firebaseUser?.uid, persistLocalDraft, planRequest, profile]);

  const loadSampleTemplate = useCallback(async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const tmpl = await planApi.getSampleTemplate();
      const templateReq = tmpl?.template || tmpl;
      if (templateReq) {
        return await savePlanGenerate({
          ...templateReq,
          horizonMode: planRequest?.horizonMode || 'ROLLING_12M',
          forecastMode: planRequest?.forecastMode || 'BASE'
        });
      }
      return null;
    } catch (err: any) {
      setPlanError(err?.message || 'Failed to load Haveri sample template');
      throw err;
    } finally {
      setPlanLoading(false);
    }
  }, [planRequest?.forecastMode, planRequest?.horizonMode, savePlanGenerate]);

  const updatePlanOptions = useCallback(
    async (patch: {
      horizonMode?: 'ROLLING_12M' | 'APR_MAR';
      forecastMode?: 'CONSERVATIVE' | 'BASE' | 'OPTIMISTIC';
      taluk?: string | null;
      openingCashBalancePaise?: string | null;
      appliedScenarioId?: 'scenario_a' | 'scenario_b' | 'scenario_c' | null;
      minimumReservePaise?: string | null;
      waterCapacityLitresPerDay?: number | null;
      familyLabourPersonDaysPerMonth?: number | null;
      kccBankCategory?: 'COMMERCIAL_BANK' | 'SMALL_FINANCE_BANK' | 'REGIONAL_RURAL_BANK' | 'RURAL_COOPERATIVE_BANK';
    }) => {
      const nextReq = {
        ...planRequest,
        ...(patch.horizonMode !== undefined ? { horizonMode: patch.horizonMode } : {}),
        ...(patch.forecastMode !== undefined ? { forecastMode: patch.forecastMode } : {}),
        ...(patch.appliedScenarioId !== undefined ? { appliedScenarioId: patch.appliedScenarioId } : {}),
        ...(patch.kccBankCategory !== undefined ? { kccBankCategory: patch.kccBankCategory } : {}),
        farmProfile: {
          ...(planRequest?.farmProfile || { district: profile.district || 'Haveri' }),
          ...(patch.taluk !== undefined ? { taluk: patch.taluk } : {}),
          ...(patch.openingCashBalancePaise !== undefined
            ? { openingCashBalancePaise: patch.openingCashBalancePaise }
            : {}),
          ...(patch.minimumReservePaise !== undefined ? { minimumReservePaise: patch.minimumReservePaise } : {}),
          ...(patch.waterCapacityLitresPerDay !== undefined
            ? { waterCapacityLitresPerDay: patch.waterCapacityLitresPerDay }
            : {}),
          ...(patch.familyLabourPersonDaysPerMonth !== undefined
            ? { familyLabourPersonDaysPerMonth: patch.familyLabourPersonDaysPerMonth }
            : {})
        }
      };
      return savePlanGenerate(nextReq);
    },
    [planRequest, profile.district, savePlanGenerate]
  );

  const applyScenarioCanonical = useCallback(
    async (scenarioId: 'scenario_a' | 'scenario_b' | 'scenario_c', kccCustomTerms?: any) => {
      const idempKey = createIdempotencyKey('scen_apply');
      setPlanLoading(true);
      setPlanError(null);
      try {
        const res = await planApi.applyScenario(
          {
            scenarioId,
            expectedPlanVersion: canonicalPlan?.planVersion ?? undefined,
            ...(kccCustomTerms ? { kccCustomTerms } : {})
          },
          idempKey
        );
        const plan = res?.plan || res;
        const reqOut = res?.requestState || { ...planRequest, appliedScenarioId: scenarioId };
        setPlanRequest(reqOut);
        setCanonicalPlan(plan);
        setAppliedScenarioState(scenarioId);
        setPlanSyncState('AUTHORITATIVE_SYNCED');
        await persistLocalDraft(reqOut, plan, 'AUTHORITATIVE_SYNCED', firebaseUser?.uid || null);
        return plan;
      } catch (err: any) {
        if (err instanceof ApiHttpError && err.status >= 400 && err.status < 500) {
          setPlanError(err.message);
          throw err;
        }
        await offlineStore.enqueuePlanOperation({
          clientOperationId: idempKey,
          endpoint: '/api/plan/scenarios/apply',
          method: 'POST',
          payload: {
            scenarioId,
            expectedPlanVersion: canonicalPlan?.planVersion ?? undefined,
            ...(kccCustomTerms ? { kccCustomTerms } : {})
          },
          createdAt: new Date().toISOString()
        });
        const nextReq = { ...planRequest, appliedScenarioId: scenarioId };
        setPlanRequest(nextReq);
        setAppliedScenarioState(scenarioId);
        setPlanSyncState('PENDING_CALCULATION');
        await persistLocalDraft(nextReq, canonicalPlan, 'PENDING_CALCULATION', firebaseUser?.uid || null);
        return canonicalPlan;
      } finally {
        setPlanLoading(false);
      }
    },
    [canonicalPlan, firebaseUser?.uid, persistLocalDraft, planRequest]
  );

  const commitPlanMutation = useCallback(
    async (endpoint: string, payload: any, optimisticRequestPatch?: any) => {
      const idempKey = createIdempotencyKey('plan_op');
      const body = {
        ...payload,
        ...(canonicalPlan?.planVersion != null ? { expectedPlanVersion: canonicalPlan.planVersion } : {})
      };
      setPlanLoading(true);
      setPlanError(null);
      try {
        const res = await apiRequest(endpoint, { method: 'POST', body, idempotencyKey: idempKey });
        const plan = res?.plan || res;
        const reqOut = res?.requestState || optimisticRequestPatch || planRequest;
        setPlanRequest(reqOut);
        if (plan?.planId) {
          setCanonicalPlan(plan);
          setAppliedScenarioState(plan.appliedScenarioId || null);
        }
        setPlanSyncState('AUTHORITATIVE_SYNCED');
        await persistLocalDraft(reqOut, plan, 'AUTHORITATIVE_SYNCED', firebaseUser?.uid || null);
        return res;
      } catch (err: any) {
        // Propagate 4xx validation / batch recall / expiry / stock shortage / version conflict cleanly to UI!
        if (err instanceof ApiHttpError && err.status >= 400 && err.status < 500) {
          setPlanError(err.message || `HTTP ${err.status}`);
          throw err;
        }
        // Network or 5xx transient error -> enqueue in offline store with deterministic clientOperationId
        await offlineStore.enqueuePlanOperation({
          clientOperationId: idempKey,
          endpoint,
          method: 'POST',
          payload: body,
          createdAt: new Date().toISOString()
        });
        const nextReq = optimisticRequestPatch || planRequest;
        setPlanRequest(nextReq);
        setPlanSyncState('PENDING_CALCULATION');
        await persistLocalDraft(nextReq, canonicalPlan, 'PENDING_CALCULATION', firebaseUser?.uid || null);
        setPlanError(err?.message || 'Queued offline for sync when connection returns');
        return { queuedOffline: true, clientOperationId: idempKey };
      } finally {
        setPlanLoading(false);
      }
    },
    [canonicalPlan, firebaseUser?.uid, persistLocalDraft, planRequest]
  );

  const flushPlanQueue = useCallback(async () => {
    const result = await offlineStore.flushPlanOperationsQueue(async op => {
      const res = await apiRequest(op.endpoint, {
        method: op.method,
        body: op.payload,
        idempotencyKey: op.clientOperationId
      });
      if (res?.plan?.planId) {
        setCanonicalPlan(res.plan);
        setAppliedScenarioState(res.plan.appliedScenarioId || null);
      }
      if (res?.requestState) {
        setPlanRequest(res.requestState);
      }
      return res;
    });
    const remaining = await offlineStore.listPendingPlanOperations();
    setPendingPlanOpsCount(remaining.length);
    if (remaining.length === 0 && result.synced.length > 0) {
      setPlanSyncState('AUTHORITATIVE_SYNCED');
      await persistLocalDraft(planRequest, canonicalPlan, 'AUTHORITATIVE_SYNCED', firebaseUser?.uid || null);
    } else if (result.failed.length > 0) {
      setPlanSyncState('SYNC_FAILED');
    }
  }, [canonicalPlan, firebaseUser?.uid, persistLocalDraft, planRequest]);

  const confirmMergePlan = useCallback(
    async (strategy: 'USE_LOCAL_DRAFT' | 'KEEP_CLOUD_PLAN' | 'MERGE_ACTIVITIES_AND_RECORDS') => {
      if (!pendingMergeConflict) return;
      const key = createIdempotencyKey('plan_merge');
      setPlanLoading(true);
      try {
        const res = await planApi.mergeLocalDraft(
          {
            mergeStrategy: strategy,
            localPlan: pendingMergeConflict.localDraft.requestPayload,
            expectedPlanVersion: pendingMergeConflict.cloudPlan?.planVersion ?? null
          },
          key
        );
        const plan = res?.plan || null;
        const reqOut = res?.requestState || createEmptyPlanRequest(profile);
        setPlanRequest(reqOut);
        setCanonicalPlan(plan);
        setAppliedScenarioState(plan?.appliedScenarioId || null);
        setPlanSyncState('AUTHORITATIVE_SYNCED');
        setPendingMergeConflict(null);
        await persistLocalDraft(reqOut, plan, 'AUTHORITATIVE_SYNCED', firebaseUser?.uid || null);
      } finally {
        setPlanLoading(false);
      }
    },
    [firebaseUser?.uid, pendingMergeConflict, persistLocalDraft, profile]
  );

  const setAppliedScenario = (s: string | null) => {
    setAppliedScenarioState(s);
    if (s === 'scenario_a' || s === 'scenario_b' || s === 'scenario_c') {
      applyScenarioCanonical(s).catch(() => {});
    }
  };

  const addActivity = (act: any) => {
    const startDate = act.startDate || new Date().toISOString().slice(0, 10);
    const mappedType =
      act.type === 'crop'
        ? 'CROP'
        : act.type === 'dairy'
        ? 'DAIRY'
        : act.type === 'livestock'
        ? 'LIVESTOCK'
        : act.type === 'equip'
        ? 'EQUIPMENT'
        : String(act.type || 'CROP').toUpperCase();

    const est = typeof act.monthlyEstimate === 'number' ? act.monthlyEstimate : 0;
    const newAct = {
      id: act.id || `act_${Date.now()}`,
      type: mappedType,
      name: act.name,
      variety: act.variety || undefined,
      acres: typeof act.acres === 'number' ? act.acres : undefined,
      startDate,
      endDate: act.endDate || null,
      harvestDate: act.harvestDate || null,
      recurrence: act.recurrence || 'ONE_TIME',
      expectedInflowPaise: act.expectedInflowPaise ?? (est > 0 ? String(Math.round(est * 100)) : '0'),
      expectedOutflowPaise: act.expectedOutflowPaise ?? (est < 0 ? String(Math.round(Math.abs(est) * 100)) : '0')
    };
    const nextReq = {
      ...planRequest,
      activities: [newAct, ...(planRequest?.activities || [])]
    };
    savePlanGenerate(nextReq).catch(() => {});
  };

  const setLatestDiagnosis = useCallback(
    (diag: any) => {
      setLatestDiagnosisState(diag);
      if (diag && diag.diagnosisId) {
        offlineStore.saveAuthoritativeDiagnosis(diag).then(() => refreshOfflineState()).catch(() => {});
      }
    },
    [refreshOfflineState]
  );

  const toggleLang = () => setLang(l => (l === 'en' ? 'kn' : 'en'));
  const toggleRole = () => setRole(r => (r === 'farmer' ? 'expert' : 'farmer'));

  const t = (key: string): string => {
    const dict = lang === 'kn' ? (knTranslations as any) : (enTranslations as any);
    return dict[key] || (enTranslations as any)[key] || key;
  };

  const refreshAlerts = useCallback(
    async (forceRefresh = false) => {
      const dist = profile.district || 'Haveri';
      setAlertsLoading(true);
      setAlertsError(null);
      try {
        const res = forceRefresh
          ? await alertsApi.refreshAlerts({ district: dist })
          : await alertsApi.listAlerts({ district: dist, limit: 50 });
        const list = Array.isArray(res?.alerts) ? res.alerts : [];
        setAlerts(list);
        setAlertsSourceStatus(res?.sourceStatus || null);
        setAlertsThresholds(res?.thresholds || null);
        const serverRead = new Set<string>(list.filter((a: any) => a?.isRead).map((a: any) => String(a.id)));
        setReadAlertIds(serverRead);
      } catch (err: any) {
        setAlertsError(err?.message || 'Unable to load alerts.');
      } finally {
        setAlertsLoading(false);
      }
    },
    [profile.district]
  );

  const markAlertRead = useCallback(async (id: string) => {
    setReadAlertIds(prev => new Set([...prev, id]));
    setAlerts(prev => prev.map(a => (a.id === id ? { ...a, isRead: true } : a)));
    try {
      await alertsApi.markRead(id);
    } catch {
      // Optimistic local state remains until next sync
    }
  }, []);

  const markAllAlertsRead = useCallback(async () => {
    const ids = alerts.map(a => String(a.id));
    setReadAlertIds(new Set(ids));
    setAlerts(prev => prev.map(a => ({ ...a, isRead: true })));
    try {
      await alertsApi.markAllRead(profile.district || 'Haveri', ids);
    } catch {
      // Retry on next sync
    }
  }, [alerts, profile.district]);

  const unreadAlertCount = alerts.filter(a => !readAlertIds.has(a.id) && !a.isRead).length;

  const triggerMandiFlash = () => {
    setMandiFlash(true);
    setTimeout(() => setMandiFlash(false), 1200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async user => {
      setFirebaseUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setAuthToken(token);
        } catch {}
      }
    });

    getAuthToken().then(token => {
      if (token) setAuthToken(token);
    }).catch(() => {});

    refreshOfflineState();
    refreshPlanFromServer();

    // Flush queued offline operations when browser regains connectivity
    const handleOnline = () => {
      flushPlanQueue().catch(() => {});
    };
    window.addEventListener('online', handleOnline);

    // Hydrate remote diagnosis history read-through cache when online
    apiRequest<{ diagnoses: any[] }>('/api/diagnoses/history')
      .then(async res => {
        if (Array.isArray(res?.diagnoses)) {
          for (const d of res.diagnoses) {
            await offlineStore.saveAuthoritativeDiagnosis(d);
          }
          await refreshOfflineState();
        }
      })
      .catch(() => {});

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, [flushPlanQueue, refreshOfflineState, refreshPlanFromServer]);

  useEffect(() => {
    const fetchMandi = async () => {
      try {
        const res = await fetch('/api/mandi/latest');
        if (res.ok) {
          const data = await res.json();
          setMandiData(data);
        }
      } catch {}
    };
    fetchMandi();
    const interval = setInterval(fetchMandi, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        darkMode,
        setDarkMode,
        role,
        setRole,
        toggleRole,
        profile,
        setProfile,
        capture,
        setCapture,
        latestDiagnosis,
        setLatestDiagnosis,
        diagnosisHistory,
        pendingScans,
        refreshOfflineState,
        appliedScenario,
        setAppliedScenario,
        activities,
        addActivity,
        planRequest,
        canonicalPlan,
        planSyncState,
        planLoading,
        planError,
        pendingPlanOpsCount,
        pendingMergeConflict,
        refreshPlanFromServer,
        savePlanGenerate,
        loadSampleTemplate,
        updatePlanOptions,
        applyScenarioCanonical,
        commitPlanMutation,
        flushPlanQueue,
        confirmMergePlan,
        alerts,
        alertsSourceStatus,
        alertsThresholds,
        alertsLoading,
        alertsError,
        refreshAlerts,
        readAlertIds,
        markAlertRead,
        markAllAlertsRead,
        unreadAlertCount,
        mandiFlash,
        triggerMandiFlash,
        mandiData,
        setMandiData,
        firebaseUser,
        authToken
      }}
    >
      <div className={darkMode ? 'dark' : ''}>{children}</div>
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
