import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const ScenarioCompareScreen: React.FC = () => {
  const { appliedScenario, setAppliedScenario } = useApp();
  const navigate = useNavigate();

  const handleApply = (scenarioId: string) => {
    setAppliedScenario(scenarioId);
    navigate('/plan');
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden">
      
      {/* TOP HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/plan')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">SCENARIO_SIMULATOR.EXE</h1>
            <p className="text-[10px] text-[#666] font-mono">Solve ₹12,400 July Deficit</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-mono text-[10px] font-bold rounded">
          3 MODELS
        </span>
      </div>

      {/* CONTENT SCROLL VIEW */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
        
        {/* DEFICIT BANNER */}
        <div className="p-3 bg-pastel-pink border-2 border-ink rounded-xl shadow-sticker flex items-start gap-2.5">
          <span className="material-symbols-outlined text-ink text-[22px] mt-0.5">warning</span>
          <div>
            <div className="font-headline font-bold text-xs text-ink">July Cash Shortfall: -₹12,400</div>
            <p className="text-[11px] text-ink/90 font-body mt-0.5 leading-snug">
              Kharif fertilizer outlays exceed current savings. Select a scenario to model liquidity impact:
            </p>
          </div>
        </div>

        {/* SCENARIO A: KCC DRAWDOWN */}
        <div className={`p-4 bg-white border-2 border-ink rounded-xl shadow-sticker transition-all ${
          appliedScenario === 'scenario_a' ? 'ring-2 ring-hot-coral' : ''
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="font-headline font-extrabold text-sm text-ink flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-pastel-mint border border-ink text-ink flex items-center justify-center font-mono text-xs font-bold">A</span>
              KCC Credit Drawdown
            </span>
            <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-mono text-[10px] font-bold rounded">
              RECOMMENDED
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 my-2 text-center">
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">AMOUNT</div>
              <div className="font-bold text-xs text-ink mt-0.5">+₹15,000</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">INTEREST</div>
              <div className="font-bold text-xs text-ink mt-0.5">4% p.a.</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">REPAY DUE</div>
              <div className="font-bold text-xs text-[#2E7D32] mt-0.5">NOV 2026</div>
            </div>
          </div>

          <p className="text-xs text-[#555] font-body leading-relaxed">
            Draw ₹15,000 from sanctioned Haveri DCC Bank limit. 3% prompt subvention reduces base 7% rate to 4% post paddy harvest.
          </p>

          <button
            onClick={() => handleApply('scenario_a')}
            className="mt-3 w-full py-2 bg-pastel-mint border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink shadow-sticker-sm hover:translate-y-0.5 active:translate-y-1 transition-all"
          >
            {appliedScenario === 'scenario_a' ? '✓ Currently Applied' : 'Select Scenario A →'}
          </button>
        </div>

        {/* SCENARIO B: TOMATO INTERCROP */}
        <div className={`p-4 bg-white border-2 border-ink rounded-xl shadow-sticker transition-all ${
          appliedScenario === 'scenario_b' ? 'ring-2 ring-hot-coral' : ''
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="font-headline font-extrabold text-sm text-ink flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-pastel-butter border border-ink text-ink flex items-center justify-center font-mono text-xs font-bold">B</span>
              Quick Tomato Intercrop
            </span>
            <span className="px-2 py-0.5 bg-pastel-butter border border-ink text-ink font-mono text-[10px] font-bold rounded">
              HIGH UPSIDE
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 my-2 text-center">
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">EST. REVENUE</div>
              <div className="font-bold text-xs text-ink mt-0.5">+₹18,500</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">SEED COST</div>
              <div className="font-bold text-xs text-ink mt-0.5">₹3,200</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">HARVEST IN</div>
              <div className="font-bold text-xs text-ink mt-0.5">65 DAYS</div>
            </div>
          </div>

          <p className="text-xs text-[#555] font-body leading-relaxed">
            Plant tomato seedlings in sugarcane furrows before full canopy closure. Generates liquidity before cane cutting.
          </p>

          <button
            onClick={() => handleApply('scenario_b')}
            className="mt-3 w-full py-2 bg-cream border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink shadow-sticker-sm hover:bg-pastel-butter/40 active:translate-y-1 transition-all"
          >
            {appliedScenario === 'scenario_b' ? '✓ Currently Applied' : 'Select Scenario B →'}
          </button>
        </div>

        {/* SCENARIO C: DAIRY COOPERATIVE ADVANCE */}
        <div className={`p-4 bg-white border-2 border-ink rounded-xl shadow-sticker transition-all ${
          appliedScenario === 'scenario_c' ? 'ring-2 ring-hot-coral' : ''
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="font-headline font-extrabold text-sm text-ink flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-pastel-lavender border border-ink text-ink flex items-center justify-center font-mono text-xs font-bold">C</span>
              Dairy Co-op Advance
            </span>
            <span className="px-2 py-0.5 bg-pastel-lavender border border-ink text-ink font-mono text-[10px] font-bold rounded">
              0% INTEREST
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 my-2 text-center">
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">ADVANCE</div>
              <div className="font-bold text-xs text-ink mt-0.5">+₹12,000</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">DEDUCTION</div>
              <div className="font-bold text-xs text-ink mt-0.5">₹10/L milk</div>
            </div>
            <div className="p-2 bg-cream border border-ink rounded">
              <div className="text-[9px] text-[#666]">TIMELINE</div>
              <div className="font-bold text-xs text-ink mt-0.5">4 MONTHS</div>
            </div>
          </div>

          <p className="text-xs text-[#555] font-body leading-relaxed">
            Request advance against daily milk supplies to Haveri Milk Union. Repaid through daily deductions with zero bank debt.
          </p>

          <button
            onClick={() => handleApply('scenario_c')}
            className="mt-3 w-full py-2 bg-cream border-2 border-ink rounded-lg font-mono font-bold text-xs text-ink shadow-sticker-sm hover:bg-pastel-butter/40 active:translate-y-1 transition-all"
          >
            {appliedScenario === 'scenario_c' ? '✓ Currently Applied' : 'Select Scenario C →'}
          </button>
        </div>

      </div>

      {/* FOOTER */}
      <div className="p-3 bg-cream border-t-2 border-ink">
        <button
          onClick={() => handleApply('scenario_a')}
          className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all"
        >
          <span>Apply Scenario A to Farm Plan</span>
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
        </button>
      </div>

    </div>
  );
};
