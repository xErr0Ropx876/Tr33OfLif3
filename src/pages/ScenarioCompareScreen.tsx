import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { createIdempotencyKey, planApi } from '../lib/apiClient';
import { formatPaiseInr } from '../lib/money';

export const ScenarioCompareScreen: React.FC = () => {
  const { lang, planRequest, canonicalPlan, appliedScenario, applyScenarioCanonical } = useApp();
  const navigate = useNavigate();

  const [previews, setPreviews] = useState<any[]>(canonicalPlan?.scenarios || []);
  const [loading, setLoading] = useState<boolean>(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchLivePreviews = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const results: any[] = [];
        for (const candidateScenarioId of ['scenario_a', 'scenario_b', 'scenario_c'] as const) {
          const res = await planApi.previewScenarios(
            { ...planRequest, candidateScenarioId },
            createIdempotencyKey(`prev_${candidateScenarioId}`)
          );
          if (res?.card) results.push(res.card);
        }
        if (active && results.length > 0) setPreviews(results);
      } catch (err: any) {
        if (active && canonicalPlan?.scenarios?.length) {
          setPreviews(canonicalPlan.scenarios);
        } else if (active) {
          setErrorMsg(err?.message || 'Unable to compute live scenario previews right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchLivePreviews();
    return () => {
      active = false;
    };
  }, [planRequest, canonicalPlan?.scenarios]);

  const handleApply = async (scenarioId: 'scenario_a' | 'scenario_b' | 'scenario_c') => {
    setApplyingId(scenarioId);
    setErrorMsg(null);
    try {
      await applyScenarioCanonical(scenarioId);
      navigate('/plan');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply scenario');
    } finally {
      setApplyingId(null);
    }
  };

  const worstPeriodLabel = canonicalPlan?.cashFlowForecast?.worstPeriodLabel;
  const worstPeriodNet = canonicalPlan?.cashFlowForecast?.worstPeriodNetCashPaise;

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden">
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/plan')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">SCENARIO_SIMULATOR.EXE</h1>
            <p className="text-[10px] text-[#666] font-mono">
              Standardized 3-Slot Live Models (A · B · C)
            </p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-mono text-[10px] font-bold rounded">
          {loading ? 'CALC...' : '3 MODELS'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
        {errorMsg && (
          <div className="p-2.5 bg-pastel-pink border-2 border-ink rounded-xl text-[11px] font-bold text-ink">
            {errorMsg}
          </div>
        )}

        {/* LIVE LIQUIDITY CONTEXT BANNER */}
        <div className="p-3 bg-pastel-pink/50 border-2 border-ink rounded-xl shadow-sticker space-y-1">
          <div className="font-headline font-bold text-xs text-ink">
            {worstPeriodLabel
              ? `Tightest Period: ${worstPeriodLabel} (${formatPaiseInr(worstPeriodNet, { showPlus: true })})`
              : 'Simulate Capital, Intercropping & Dairy Options'}
          </div>
          <p className="text-[11px] text-ink/90 font-body leading-snug">
            All three scenarios use live deterministic backend math. Financing scenarios (A &amp; C) improve monthly cash flow without distorting crop-cycle margins.
          </p>
        </div>

        {previews.map((card: any) => {
          const isApplied = appliedScenario === card.id;
          const badgeColor =
            card.badge === 'A'
              ? 'bg-pastel-mint'
              : card.badge === 'B'
              ? 'bg-pastel-butter'
              : 'bg-pastel-lavender';
          return (
            <div
              key={card.id}
              className={`p-4 bg-white border-2 border-ink rounded-xl shadow-sticker space-y-2.5 ${
                isApplied ? 'ring-2 ring-hot-coral' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-headline font-extrabold text-sm text-ink flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full ${badgeColor} border border-ink text-ink flex items-center justify-center font-mono text-xs font-bold`}
                  >
                    {card.badge}
                  </span>
                  <span>{lang === 'kn' ? card.titleKn : card.titleEn}</span>
                </span>
                <span className="px-1.5 py-0.5 bg-cream border border-ink text-ink text-[9px] font-bold rounded shrink-0">
                  {card.solvesLiquidityGap ? 'CLOSES GAP' : 'BUFFER'}
                </span>
              </div>

              <div className="text-[9px] text-[#555] font-bold">
                RULE VERSION: {card.regulatoryVersionLabel}
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                <div className="p-2 bg-cream border border-ink rounded">
                  <div className="text-[8px] text-[#666]">CAPITAL / DRAW</div>
                  <div className="font-bold text-ink mt-0.5">
                    {formatPaiseInr(card.capitalRequiredOrAdvancePaise)}
                  </div>
                </div>
                <div className="p-2 bg-cream border border-ink rounded">
                  <div className="text-[8px] text-[#666]">WORST CASH Δ</div>
                  <div className="font-bold text-ink mt-0.5">
                    {formatPaiseInr(card.worstPeriodCashDeltaPaise, { showPlus: true })}
                  </div>
                </div>
                <div className="p-2 bg-cream border border-ink rounded">
                  <div className="text-[8px] text-[#666]">CYCLE MARGIN Δ</div>
                  <div className="font-bold text-ink mt-0.5">
                    {formatPaiseInr(card.cropCycleMarginDeltaPaise, { showPlus: true })}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#444] font-body leading-relaxed">
                {lang === 'kn' ? card.descriptionKn : card.descriptionEn}
              </p>

              {Array.isArray(card.caveats) && card.caveats.length > 0 && (
                <div className="p-2 bg-cream border border-ink rounded text-[9px] text-[#555] space-y-0.5">
                  {card.caveats.map((cav: string, i: number) => (
                    <div key={i}>• {cav}</div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={applyingId !== null}
                onClick={() => handleApply(card.id)}
                className={`w-full py-2.5 border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink shadow-sticker-sm ${
                  isApplied ? 'bg-pastel-mint' : 'bg-cream hover:bg-pastel-butter/50'
                }`}
              >
                {applyingId === card.id
                  ? 'Applying Authoritatively...'
                  : isApplied
                  ? `✓ Currently Applied (${card.badge})`
                  : `Apply Scenario ${card.badge} →`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
