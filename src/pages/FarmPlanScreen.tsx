import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  computeBarHeightPercent,
  formatPaiseInr,
  parsePaiseBigInt,
  rupeesInputToPaiseStr
} from '../lib/money';
import { PlanTraceDrawer } from '../components/PlanTraceDrawer';
import { PlanInventoryAndCyclesPanel } from '../components/PlanInventoryAndCyclesPanel';

const HAVERI_TALUKS = [
  'Haveri',
  'Byadagi',
  'Hirekerur',
  'Ranebennur',
  'Savanur',
  'Shiggaon',
  'Rattihalli',
  'Hangal'
];

export const FarmPlanScreen: React.FC = () => {
  const {
    lang,
    t,
    profile,
    planRequest,
    canonicalPlan,
    planSyncState,
    planLoading,
    planError,
    pendingPlanOpsCount,
    pendingMergeConflict,
    loadSampleTemplate,
    updatePlanOptions,
    commitPlanMutation,
    flushPlanQueue,
    confirmMergePlan
  } = useApp();
  const navigate = useNavigate();

  const [activeView, setActiveView] = useState<'CASH_FLOW' | 'ACCRUAL' | 'CROP_CYCLES'>('CASH_FLOW');
  const [openingCashInput, setOpeningCashInput] = useState<string>(
    planRequest?.farmProfile?.openingCashBalancePaise
      ? (BigInt(planRequest.farmProfile.openingCashBalancePaise) / 100n).toString(10)
      : ''
  );
  const [traceModal, setTraceModal] = useState<{ title: string; traceIds: string[] } | null>(null);
  const [showProvenanceDetails, setShowProvenanceDetails] = useState<boolean>(false);

  const horizonMode: 'ROLLING_12M' | 'APR_MAR' = planRequest?.horizonMode || 'ROLLING_12M';
  const forecastMode: 'CONSERVATIVE' | 'BASE' | 'OPTIMISTIC' = planRequest?.forecastMode || 'BASE';
  const currentTaluk = planRequest?.farmProfile?.taluk ?? profile.taluk ?? '';

  const cashPeriods: any[] = canonicalPlan?.cashFlowForecast?.periods || [];
  const accrualPeriods: any[] = canonicalPlan?.monthlyAccrualActivity?.periods || [];
  const cropCycles: any[] = canonicalPlan?.cropCycleProfitability?.cycles || [];

  const maxAbsMovement = useMemo(() => {
    let maxVal = 0n;
    for (const p of cashPeriods) {
      const v = parsePaiseBigInt(p.totalCashMovementPaise) ?? 0n;
      const absV = v < 0n ? -v : v;
      if (absV > maxVal) maxVal = absV;
    }
    return maxVal;
  }, [cashPeriods]);

  const handleSaveOpeningCash = async (clear = false) => {
    if (clear) {
      setOpeningCashInput('');
      await updatePlanOptions({ openingCashBalancePaise: null }).catch(() => {});
      return;
    }
    const paiseStr = rupeesInputToPaiseStr(openingCashInput);
    await updatePlanOptions({ openingCashBalancePaise: paiseStr }).catch(() => {});
  };

  const handleExportJson = () => {
    const backup = {
      exportTime: new Date().toISOString(),
      farmer: profile,
      planRequest,
      canonicalPlan
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tree-of-life-farm-plan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isEmptyOrInsufficient =
    !canonicalPlan || canonicalPlan.completeness === 'INSUFFICIENT_DATA';

  return (
    <div className="p-4 space-y-4">
      {/* PRE-SIGN-IN OFFLINE MERGE CONFLICT DIALOG */}
      {pendingMergeConflict && (
        <section className="p-3.5 bg-pastel-butter border-2 border-ink rounded-xl shadow-sticker space-y-2 font-mono text-xs">
          <div className="font-bold text-ink">OFFLINE DRAFT VS CLOUD MERGE REQUIRED</div>
          <p className="text-[11px] font-body text-ink">{t('plan_merge_prompt')}</p>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => confirmMergePlan('MERGE_ACTIVITIES_AND_RECORDS')}
              className="py-2 bg-pastel-mint border-2 border-ink rounded-lg font-bold text-[10px]"
            >
              Merge Offline Draft + Cloud Records (Recommended)
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => confirmMergePlan('USE_LOCAL_DRAFT')}
                className="py-1.5 bg-white border border-ink rounded font-bold text-[10px]"
              >
                Use Local Draft Only
              </button>
              <button
                type="button"
                onClick={() => confirmMergePlan('KEEP_CLOUD_PLAN')}
                className="py-1.5 bg-white border border-ink rounded font-bold text-[10px]"
              >
                Keep Cloud Plan
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TOP CONTROLS: HORIZON, SENSITIVITY, TALUK, OPENING CASH & SYNC STATE */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center gap-1.5 font-bold text-ink truncate">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink shrink-0" />
            <span className="truncate">FARM_ENGINE_V2.SYS</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {canonicalPlan?.completeness && (
              <span className="px-1.5 py-0.5 bg-white border border-ink rounded text-[9px] font-bold">
                {canonicalPlan.completeness}
              </span>
            )}
            <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink rounded text-[9px] font-bold">
              {planSyncState}
            </span>
          </div>
        </div>

        <div className="p-3 space-y-2.5 font-mono text-xs">
          {/* Horizon Mode Toggle + Sensitivity Mode */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-[9px] text-[#555] font-bold mb-1">HORIZON</div>
              <div className="flex border border-ink rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => updatePlanOptions({ horizonMode: 'ROLLING_12M' }).catch(() => {})}
                  className={`flex-1 py-1.5 text-[10px] font-bold ${
                    horizonMode === 'ROLLING_12M' ? 'bg-pastel-mint text-ink' : 'bg-cream text-[#555]'
                  }`}
                >
                  {t('plan_horizon_rolling')}
                </button>
                <button
                  type="button"
                  onClick={() => updatePlanOptions({ horizonMode: 'APR_MAR' }).catch(() => {})}
                  className={`flex-1 py-1.5 text-[10px] font-bold border-l border-ink ${
                    horizonMode === 'APR_MAR' ? 'bg-pastel-mint text-ink' : 'bg-cream text-[#555]'
                  }`}
                >
                  {t('plan_horizon_aprmar')}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[9px] text-[#555] font-bold mb-1">SENSITIVITY</div>
              <div className="flex border border-ink rounded overflow-hidden">
                {(['CONSERVATIVE', 'BASE', 'OPTIMISTIC'] as const).map((m, idx) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updatePlanOptions({ forecastMode: m }).catch(() => {})}
                    className={`flex-1 py-1.5 text-[9px] font-bold ${idx > 0 ? 'border-l border-ink' : ''} ${
                      forecastMode === m ? 'bg-pastel-peach text-ink' : 'bg-cream text-[#555]'
                    }`}
                  >
                    {m === 'CONSERVATIVE' ? 'LOW' : m === 'OPTIMISTIC' ? 'HIGH' : 'BASE'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Taluk Selector + Optional Opening Cash */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[9px] text-[#555] font-bold mb-1">HAVERI TALUK</label>
              <select
                value={currentTaluk}
                onChange={e =>
                  updatePlanOptions({ taluk: e.target.value ? e.target.value : null }).catch(() => {})
                }
                className="w-full px-2 py-1.5 bg-cream border border-ink rounded text-[11px] font-bold text-ink"
              >
                <option value="">(Blank — Uncertain Zone)</option>
                {HAVERI_TALUKS.map(tk => (
                  <option key={tk} value={tk}>
                    {tk}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[9px] text-[#555] font-bold mb-1">OPENING CASH (OPTIONAL ₹)</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={openingCashInput}
                  onChange={e => setOpeningCashInput(e.target.value)}
                  placeholder="Unknown"
                  className="flex-1 min-w-0 px-2 py-1.5 bg-cream border border-ink rounded text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleSaveOpeningCash(false)}
                  className="px-2 py-1 bg-pastel-butter border border-ink rounded text-[9px] font-bold"
                >
                  Set
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveOpeningCash(true)}
                  title="Clear opening cash to mark UNAVAILABLE"
                  className="px-1.5 py-1 bg-white border border-ink rounded text-[9px] font-bold"
                >
                  ×
                </button>
              </div>
            </div>
          </div>

          {pendingPlanOpsCount > 0 && (
            <div className="p-2 bg-pastel-butter/70 border border-ink rounded flex items-center justify-between text-[10px]">
              <span>{pendingPlanOpsCount} offline queued operations waiting for sync</span>
              <button
                type="button"
                onClick={() => flushPlanQueue().catch(() => {})}
                className="px-2 py-1 bg-white border border-ink rounded font-bold"
              >
                Sync Now
              </button>
            </div>
          )}

          {planError && (
            <div className="p-2 bg-pastel-pink border border-ink rounded text-[10px] font-bold text-ink">
              {planError}
            </div>
          )}
        </div>
      </section>

      {/* TALUK ZONE PROVENANCE & CALENDAR BOUNDARY */}
      {canonicalPlan?.locationResolution && (
        <section className="p-3 bg-white border-2 border-ink rounded-xl shadow-sticker font-mono text-[10px] space-y-1">
          <div className="flex items-center justify-between font-bold text-ink">
            <span>
              ZONE PROVENANCE: {canonicalPlan.locationResolution.zoneResolutionStatus}
            </span>
            <button
              type="button"
              onClick={() => setShowProvenanceDetails(s => !s)}
              className="underline text-[9px]"
            >
              {showProvenanceDetails ? 'Hide Citations' : 'Inspect 12-Field Citations'}
            </button>
          </div>
          {canonicalPlan.locationResolution.verificationWarning && (
            <p className="font-body text-[11px] text-[#444] leading-snug">
              {canonicalPlan.locationResolution.verificationWarning}
            </p>
          )}
          <div className="text-[9px] text-[#555]">
            Auto-Attach Sowing Calendar:{' '}
            <strong>{String(canonicalPlan.locationResolution.zoneCalendarAutoAttached)}</strong>
          </div>
          {showProvenanceDetails && (
            <div className="space-y-1.5 pt-1 border-t border-ink/20">
              {(canonicalPlan.locationResolution.records || []).map((rec: any, idx: number) => (
                <div key={idx} className="p-2 bg-cream border border-ink rounded text-[9px] space-y-0.5">
                  <div className="font-bold text-ink">
                    {rec.classificationSystem} · {rec.zoneCode} ({rec.zoneName})
                  </div>
                  <div>Status: {rec.verificationStatus} · Effective: {rec.effectivePeriod}</div>
                  <div>Source: {rec.sourceOrganisation} — {rec.sourceDocument} ({rec.sourceEdition})</div>
                  <div>Published: {rec.publicationDate} · Verified: {rec.verificationDate}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* GUIDED ZERO-STATE SETUP WHEN NO REAL FARM DATA IS ENTERED */}
      {isEmptyOrInsufficient && (
        <section className="p-4 bg-pastel-mint/40 border-2 border-ink rounded-xl shadow-sticker space-y-3">
          <div className="font-headline font-extrabold text-sm text-ink">{t('plan_empty_title')}</div>
          <p className="text-xs font-body text-ink/90 leading-relaxed">{t('plan_empty_sub')}</p>
          <div className="grid grid-cols-1 gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => navigate('/plan/add')}
              className="w-full py-2.5 bg-hot-coral text-cream border-2 border-ink rounded-lg font-bold shadow-sticker-sm"
            >
              + Add Real Crop Cycle, Livestock, Input or Expense
            </button>
            <button
              type="button"
              onClick={() => loadSampleTemplate().catch(() => {})}
              disabled={planLoading}
              className="w-full py-2.5 bg-white text-ink border-2 border-ink rounded-lg font-bold shadow-sticker-sm hover:bg-pastel-butter"
            >
              {planLoading ? 'Loading Canonical Engine...' : t('plan_load_template')}
            </button>
          </div>
        </section>
      )}

      {/* MAIN CANONICAL FORECAST SECTION (3 DISTINCT SWITCHABLE VIEWS) */}
      {canonicalPlan && (
        <>
          {/* ADD RECORD & MISSING INPUTS STRIP */}
          <div className="flex gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => navigate('/plan/add')}
              className="flex-1 py-2.5 bg-pastel-butter border-2 border-ink rounded-lg font-bold text-ink shadow-sticker-sm flex items-center justify-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">add_circle</span>
              <span>Add Record / Activity</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/scenarios')}
              className="flex-1 py-2.5 bg-pastel-lavender border-2 border-ink rounded-lg font-bold text-ink shadow-sticker-sm flex items-center justify-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">analytics</span>
              <span>Scenarios (A / B / C)</span>
            </button>
          </div>

          {canonicalPlan.missingInputs?.length > 0 && (
            <section className="p-3 bg-pastel-pink/40 border-2 border-ink rounded-xl font-mono text-[10px] space-y-1">
              <div className="font-bold text-ink">
                MISSING INPUTS AFFECTING COMPLETENESS ({canonicalPlan.completeness}):
              </div>
              {canonicalPlan.missingInputs.map((m: string, idx: number) => (
                <div key={idx}>• {m}</div>
              ))}
            </section>
          )}

          {/* VIEW SWITCHER TABS */}
          <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] font-bold">
            {(
              [
                ['CASH_FLOW', t('plan_view_cash')],
                ['ACCRUAL', t('plan_view_accrual')],
                ['CROP_CYCLES', t('plan_view_cycles')]
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveView(key)}
                className={`py-2 px-1 border-2 border-ink rounded-lg ${
                  activeView === key ? 'bg-hot-coral text-cream shadow-sticker-sm' : 'bg-white text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: MONTHLY CASH MOVEMENT */}
          {activeView === 'CASH_FLOW' && (
            <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
              <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-ink">MONTHLY_CASH_MOVEMENT.EXE</span>
                <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold">
                  {canonicalPlan.cashFlowForecast.liquidityGapStatus}
                </span>
              </div>

              <div className="p-3.5 space-y-3 font-mono text-xs">
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="p-2 bg-cream border border-ink rounded">
                    <div className="text-[#555]">OPENING CASH</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatPaiseInr(canonicalPlan.cashFlowForecast.openingCashBalancePaise)}
                    </div>
                  </div>
                  <div className="p-2 bg-cream border border-ink rounded">
                    <div className="text-[#555]">CLOSING CASH</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatPaiseInr(canonicalPlan.cashFlowForecast.closingCashBalancePaise)}
                    </div>
                  </div>
                  <div className="p-2 bg-cream border border-ink rounded">
                    <div className="text-[#555]">NET 12M MOVEMENT</div>
                    <div className="font-bold text-ink mt-0.5">
                      {formatPaiseInr(canonicalPlan.cashFlowForecast.netHorizonCashMovementPaise, {
                        showPlus: true
                      })}
                    </div>
                  </div>
                  <div className="p-2 bg-cream border border-ink rounded">
                    <div className="text-[#555]">LIQUIDITY GAP</div>
                    <div className="font-bold text-hot-coral mt-0.5">
                      {canonicalPlan.cashFlowForecast.liquidityGapStatus === 'UNKNOWN'
                        ? 'UNKNOWN (No opening cash)'
                        : formatPaiseInr(canonicalPlan.cashFlowForecast.liquidityGapPaise)}
                    </div>
                  </div>
                </div>

                {/* Rolling Period Bar Chart */}
                <div className="h-28 flex items-end justify-between gap-1 pt-3 border-b-2 border-ink font-mono text-[8px] text-[#666]">
                  {cashPeriods.map((p: any) => {
                    const moveBig = parsePaiseBigInt(p.totalCashMovementPaise) ?? 0n;
                    const isDeficit = moveBig < 0n;
                    const heightPct = computeBarHeightPercent(p.totalCashMovementPaise, maxAbsMovement);
                    return (
                      <button
                        type="button"
                        key={p.key}
                        onClick={() => setTraceModal({ title: p.label, traceIds: p.traceEventIds || [] })}
                        title={`${p.label}: ${formatPaiseInr(p.totalCashMovementPaise, { showPlus: true })}`}
                        className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                      >
                        <div
                          className={`w-full rounded-t border border-ink ${
                            isDeficit ? 'bg-hot-coral' : 'bg-pastel-mint'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                        <span className={`font-bold ${isDeficit ? 'text-hot-coral' : ''}`}>
                          {p.shortTag}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[9px] text-[#555]">
                  Tap any period bar or row below to inspect underlying cash receipts &amp; payments.
                </div>

                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                  {cashPeriods.map((p: any) => (
                    <button
                      type="button"
                      key={p.key}
                      onClick={() => setTraceModal({ title: p.label, traceIds: p.traceEventIds || [] })}
                      className="w-full text-left p-2 bg-cream border border-ink rounded flex items-center justify-between text-[10px] hover:bg-pastel-butter/40"
                    >
                      <div>
                        <div className="font-bold text-ink">{p.label}</div>
                        <div className="text-[9px] text-[#555]">
                          In: {formatPaiseInr(p.operatingInflowsPaise)} · Out: {formatPaiseInr(p.operatingOutflowsPaise)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-ink">
                          {formatPaiseInr(p.totalCashMovementPaise, { showPlus: true })}
                        </div>
                        <div className="text-[9px] text-[#555]">
                          Close: {formatPaiseInr(p.closingCashPaise)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: MONTHLY ACCRUAL ACTIVITY */}
          {activeView === 'ACCRUAL' && (
            <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
              <div className="p-2.5 bg-pastel-peach border-b-2 border-ink flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-ink">MONTHLY_ACCRUAL_ACTIVITY</span>
                <span className="text-[10px] font-bold">
                  Net: {formatPaiseInr(canonicalPlan.monthlyAccrualActivity.netAccrualOperatingResultPaise, { showPlus: true })}
                </span>
              </div>
              <div className="p-3 space-y-2 font-mono text-[10px] max-h-80 overflow-y-auto">
                {accrualPeriods.map((p: any) => (
                  <button
                    type="button"
                    key={p.key}
                    onClick={() => setTraceModal({ title: `Accrual · ${p.label}`, traceIds: p.traceEventIds || [] })}
                    className="w-full text-left p-2.5 bg-cream border border-ink rounded-lg space-y-1 hover:bg-pastel-butter/30"
                  >
                    <div className="flex items-center justify-between font-bold text-ink">
                      <span>{p.label}</span>
                      <span>{formatPaiseInr(p.netAccrualOperatingActivityPaise, { showPlus: true })}</span>
                    </div>
                    <div className="text-[#444]">
                      Rev: {formatPaiseInr(p.recognizedRevenuePaise)} · Input Consumed:{' '}
                      {formatPaiseInr(p.inputConsumptionExpensePaise)} · Deprec:{' '}
                      {formatPaiseInr(p.depreciationExpensePaise)}
                    </div>
                    {p.seasonalTimingNote && (
                      <div className="p-1.5 bg-pastel-butter/60 border border-ink rounded text-[9px] text-ink">
                        {p.seasonalTimingNote}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* TAB 3: CROP-CYCLE PROFITABILITY (ISOLATED BY cropCycleId) */}
          {activeView === 'CROP_CYCLES' && (
            <section className="space-y-2.5 font-mono text-xs">
              <div className="p-2.5 bg-pastel-lavender/40 border-2 border-ink rounded-xl text-[10px] text-ink font-body">
                <strong>Disclaimer:</strong> {canonicalPlan.cropCycleProfitability.disclaimer}
              </div>

              {cropCycles.length === 0 ? (
                <div className="p-3 bg-white border-2 border-ink rounded-xl text-[11px] text-[#555]">
                  No crop cycles added yet. Add a crop cycle in Add Activity.
                </div>
              ) : (
                cropCycles.map((c: any) => (
                  <div
                    key={c.cropCycleId}
                    className="p-3 bg-white border-2 border-ink rounded-xl shadow-sticker space-y-1.5 text-[10px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline font-extrabold text-xs text-ink">
                        {c.cropName.toUpperCase()} {c.variety ? `(${c.variety})` : ''}
                      </span>
                      <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink rounded text-[9px] font-bold">
                        {c.cycleStatus}
                      </span>
                    </div>
                    <div className="text-[#555]">
                      Sown: {c.sowingDate} · Acres: {c.acres ?? 'Unset'} · Completeness: {c.completeness}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <div className="p-1.5 bg-cream border border-ink rounded">
                        Recognized Sales: <strong>{formatPaiseInr(c.recognizedGrossSalesPaise)}</strong>
                      </div>
                      <div className="p-1.5 bg-cream border border-ink rounded">
                        Inputs + Labour + Mkt:{' '}
                        <strong>
                          {formatPaiseInr(
                            (
                              (parsePaiseBigInt(c.inputConsumptionCostPaise) ?? 0n) +
                              (parsePaiseBigInt(c.directLabourCostPaise) ?? 0n) +
                              (parsePaiseBigInt(c.harvestCostPaise) ?? 0n) +
                              (parsePaiseBigInt(c.itemizedMarketingCostPaise?.totalMarketingPaise) ?? 0n) +
                              (parsePaiseBigInt(c.otherDirectCropExpensesPaise) ?? 0n)
                            ).toString(10)
                          )}
                        </strong>
                      </div>
                      <div className="p-1.5 bg-pastel-mint/50 border border-ink rounded">
                        Gross Margin: <strong>{formatPaiseInr(c.grossMarginBeforeDepreciationPaise)}</strong>
                      </div>
                      <div className="p-1.5 bg-pastel-butter/60 border border-ink rounded">
                        Net Margin (post-Deprec {formatPaiseInr(c.allocatedDepreciationPaise)}):{' '}
                        <strong>{formatPaiseInr(c.netMarginAfterDepreciationPaise)}</strong>
                      </div>
                    </div>
                    <div className="text-[9px] text-[#555] pt-0.5">
                      {c.excludedItemsDisclosure?.note} (CAPEX excluded:{' '}
                      {formatPaiseInr(c.excludedItemsDisclosure?.capitalExpenditureExcludedPaise)}, Loans excluded:{' '}
                      {formatPaiseInr(c.excludedItemsDisclosure?.loanPrincipalRepaymentsExcludedPaise)}, Household excluded:{' '}
                      {formatPaiseInr(c.excludedItemsDisclosure?.householdWithdrawalsExcludedPaise)})
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTraceModal({
                          title: `Cycle: ${c.cropName}`,
                          traceIds: c.traceEventIds || []
                        })
                      }
                      className="underline font-bold text-ink text-[10px]"
                    >
                      Inspect Cycle Transactions ({c.traceEventIds?.length || 0}) →
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {/* GEMINI ADVISOR INSIGHT (EXPLANATORY ONLY — ZERO MUTATED MATH) */}
          {canonicalPlan.geminiGuidance && (
            <section className="p-3.5 bg-white border-2 border-ink rounded-xl shadow-sticker space-y-2">
              <div className="flex items-center justify-between font-mono text-xs font-bold text-ink">
                <span>AI_FARM_ADVISOR ({canonicalPlan.geminiGuidance.status})</span>
              </div>
              <p className="text-xs font-body text-ink leading-relaxed">
                {lang === 'kn'
                  ? canonicalPlan.geminiGuidance.summaryKn
                  : canonicalPlan.geminiGuidance.summaryEn}
              </p>
              <ul className="space-y-1 text-[11px] font-body text-[#444]">
                {(lang === 'kn'
                  ? canonicalPlan.geminiGuidance.priorityActionsKn
                  : canonicalPlan.geminiGuidance.priorityActionsEn
                ).map((act: string, idx: number) => (
                  <li key={idx}>• {act}</li>
                ))}
              </ul>
              <div className="text-[9px] font-mono text-[#666]">
                {canonicalPlan.geminiGuidance.disclaimer}
              </div>
            </section>
          )}

          {/* STORED PRODUCE, FEFO INPUTS, RECEIVABLES/PAYABLES, FEASIBILITY & ACTUALS */}
          <PlanInventoryAndCyclesPanel
            plan={canonicalPlan}
            onCommitMutation={(endpoint, payload) => commitPlanMutation(endpoint, payload)}
            onOpenTrace={(title, traceIds) => setTraceModal({ title, traceIds })}
          />
        </>
      )}

      {/* EXPORT JSON BACKUP */}
      <button
        type="button"
        onClick={handleExportJson}
        className="w-full py-3 bg-white border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink flex items-center justify-center gap-2 shadow-sticker hover:bg-cream"
      >
        <span className="material-symbols-outlined text-[18px]">download</span>
        <span>EXPORT CANONICAL PLAN BACKUP (JSON)</span>
      </button>

      {traceModal && (
        <PlanTraceDrawer
          title={traceModal.title}
          traceEventIds={traceModal.traceIds}
          allEvents={canonicalPlan?.ledgerTraceIndex?.events || []}
          onClose={() => setTraceModal(null)}
        />
      )}
    </div>
  );
};
