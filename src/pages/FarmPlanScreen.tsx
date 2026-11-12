import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { calculateDeterministicCashFlow } from '../../server/src/cash-flow-engine';

export const FarmPlanScreen: React.FC = () => {
  const { activities, appliedScenario, profile } = useApp();
  const navigate = useNavigate();

  const [cashFlow, setCashFlow] = useState<any>(null);

  useEffect(() => {
    // Deterministic calculation
    const res = calculateDeterministicCashFlow(activities, appliedScenario || undefined);
    setCashFlow(res);
  }, [activities, appliedScenario]);

  const handleExportJson = () => {
    const backup = {
      exportTime: new Date().toISOString(),
      farmer: profile,
      appliedScenario,
      activities,
      cashFlow
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tree-of-life-farm-plan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const months = cashFlow?.months || [];
  const worstDeficit = cashFlow?.worstDeficitAmount || 12400;

  return (
    <div className="p-4 space-y-4">
      
      {/* ACTIVITIES LOG */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-mono font-bold text-xs text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
            <span>YOUR_ACTIVITIES.DAT</span>
          </div>
          <button
            onClick={() => navigate('/plan/add')}
            className="px-2 py-0.5 bg-white hover:bg-pastel-mint border border-ink text-ink font-mono text-[10px] font-bold rounded flex items-center gap-1 shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[12px]">add</span>
            <span>ADD ACTIVITY</span>
          </button>
        </div>

        <div className="p-3.5 space-y-2 font-mono text-xs">
          {activities.map(act => (
            <div key={act.id} className="p-2 bg-cream border border-ink rounded-lg flex items-center justify-between">
              <div>
                <div className="font-headline font-bold text-xs text-ink">{act.name}</div>
                <div className="text-[10px] text-[#666]">
                  {act.area || '1 acre'} • Est. ₹{act.monthlyEstimate?.toLocaleString('en-IN') || '15,000'}
                </div>
              </div>
              <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink text-[9px] font-bold rounded uppercase">
                {act.type}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 12-MONTH CASH FLOW BAR CHART */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span>CASH_FLOW.EXE</span>
          </div>
          <span className={`px-2 py-0.5 border border-ink rounded font-bold text-[10px] ${
            appliedScenario ? 'bg-pastel-mint text-ink' : 'bg-hot-coral text-cream'
          }`}>
            {appliedScenario ? 'SCENARIO ACTIVE' : 'JULY DEFICIT'}
          </span>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between font-mono text-xs mb-1">
            <span className="text-[#555]">12-MONTH TRAJECTORY</span>
            <span className="font-bold text-ink">
              {appliedScenario ? '+₹2,600 (JUL SOLVED)' : `-₹${worstDeficit.toLocaleString('en-IN')} (JUL)`}
            </span>
          </div>

          {/* Bottom-Aligned Bar Chart */}
          <div className="h-28 flex items-end justify-between gap-1 pt-3 border-b-2 border-ink font-mono text-[9px] text-[#666]">
            {months.map((m: any) => {
              const isDeficit = m.net < 0;
              const heightPx = Math.min(85, Math.max(20, Math.abs(m.net) / 400));
              return (
                <div key={m.month} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className={`w-full rounded-t border border-ink transition-all duration-500 ${
                      isDeficit ? 'bg-hot-coral animate-pulse' : 'bg-pastel-mint'
                    }`}
                    style={{ height: `${heightPx}px` }}
                  ></div>
                  <span className={`font-bold ${isDeficit ? 'text-hot-coral' : ''}`}>{m.month}</span>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-[#555] font-body mt-2 leading-tight">
            Fertilizer and weeding outlays peak in July prior to Kharif harvest.
          </p>

          <button
            onClick={() => navigate('/scenarios')}
            className="mt-3 w-full py-2.5 bg-pastel-lavender border-2 border-ink rounded-lg flex items-center justify-center gap-2 font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5 transition-all"
          >
            <span>Simulate 3 Solutions &amp; Scenarios</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      </section>

      {/* ADVISORY FLAGS WITH NON-WRAPPING HORIZONTAL BADGES */}
      <section className="space-y-3">
        <div className="font-mono text-xs font-bold text-ink flex items-center gap-1.5 px-1">
          <span className="material-symbols-outlined text-[16px]">notifications_active</span>
          <span>ADVISORY_FLAGS.SYS</span>
        </div>

        {/* Flag 1: GAP */}
        <div className="p-3.5 bg-pastel-pink/50 border-2 border-ink rounded-xl shadow-sticker">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-headline font-bold text-xs text-ink">[ GAP ] Liquidity gap in July</span>
            <span className="px-2 py-0.5 bg-pastel-pink border-2 border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm whitespace-nowrap flex-shrink-0">
              URGENT
            </span>
          </div>
          <p className="text-xs text-ink/90 font-body leading-relaxed">
            You need ₹12,400 more than expected income. Consider advance milk sale or KCC drawdown.
          </p>
          <button
            onClick={() => navigate('/scenarios')}
            className="mt-2.5 w-full py-2 bg-white border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink text-center block shadow-sticker-sm hover:bg-pastel-butter/40"
          >
            Explore KCC Drawdown &rarr;
          </button>
        </div>

        {/* Flag 2: RISK */}
        <div className="p-3.5 bg-pastel-butter/50 border-2 border-ink rounded-xl shadow-sticker">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-headline font-bold text-xs text-ink">[ RISK ] Concentration risk</span>
            <span className="px-2 py-0.5 bg-pastel-butter border-2 border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm whitespace-nowrap flex-shrink-0">
              PORTFOLIO
            </span>
          </div>
          <p className="text-xs text-ink/90 font-body leading-relaxed">
            65% income depends on sugarcane. Diversify with short pulse crop to reduce mono-harvest risk.
          </p>
          <button
            onClick={() => navigate('/plan/add')}
            className="mt-2.5 w-full py-2 bg-white border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink text-center block shadow-sticker-sm hover:bg-pastel-butter/40"
          >
            Intercropping Guide &rarr;
          </button>
        </div>

        {/* Flag 3: DELAY */}
        <div className="p-3.5 bg-pastel-lavender/40 border-2 border-ink rounded-xl shadow-sticker">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-headline font-bold text-xs text-ink">[ DELAY ] Payment delay advisory</span>
            <span className="px-2 py-0.5 bg-pastel-lavender border-2 border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm whitespace-nowrap flex-shrink-0">
              TIMELINE
            </span>
          </div>
          <p className="text-xs text-ink/90 font-body leading-relaxed">
            Sugarcane mills typically pay 8 months late in Mudhol/Haveri circle. Maintain buffer.
          </p>
          <button
            onClick={() => navigate('/market')}
            className="mt-2.5 w-full py-2 bg-white border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink text-center block shadow-sticker-sm hover:bg-pastel-butter/40"
          >
            APMC Buffer Rule &rarr;
          </button>
        </div>
      </section>

      {/* PRIVACY BADGE */}
      <div className="p-2.5 bg-pastel-mint border-2 border-ink rounded-lg shadow-sticker flex items-center gap-2 text-ink font-mono text-[11px] font-bold">
        <span className="material-symbols-outlined text-[18px]">lock</span>
        <span>STORED LOCALLY • ZERO TELEMETRY HARVESTING</span>
      </div>

      {/* EXPORT JSON BACKUP BUTTON */}
      <button
        onClick={handleExportJson}
        className="w-full py-3 bg-white border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink flex items-center justify-center gap-2 shadow-sticker hover:bg-cream active:translate-y-0.5 transition-all"
      >
        <span className="material-symbols-outlined text-[18px]">download</span>
        <span>EXPORT BACKUP / DOWNLOAD JSON</span>
      </button>

    </div>
  );
};
