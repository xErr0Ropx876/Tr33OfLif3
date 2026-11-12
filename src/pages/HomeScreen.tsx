import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const HomeScreen: React.FC = () => {
  const { lang, t, profile, mandiData, mandiFlash } = useApp();
  const navigate = useNavigate();

  const haveriRate = mandiData?.latest?.haveri_paddy?.modalPrice || 2180;
  const haveriDelta = mandiData?.latest?.haveri_paddy?.delta || 40;
  const byadgiRate = mandiData?.latest?.byadgi_paddy?.modalPrice || 2210;

  return (
    <div className="p-4 space-y-4">
      
      {/* 1. KRISHI_PROFILE.SYS CARD */}
      <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-ink/20 font-mono text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
            <span className="font-bold text-ink ml-1">{t('profile_title')}</span>
          </div>
          <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-bold rounded text-[10px]">
            ONLINE
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-pastel-peach border-2 border-ink flex items-center justify-center text-ink shadow-sticker-sm">
              <span className="material-symbols-outlined text-[26px]">agriculture</span>
            </div>
            <div>
              <h2 className="font-headline font-extrabold text-sm text-ink leading-tight">
                {lang === 'kn' ? `ನಮಸ್ಕಾರ, ${profile.name}` : `Namaskara, ${profile.name}`}
              </h2>
              <p className="font-mono text-xs text-[#555] mt-0.5">
                {profile.district} Cluster • {profile.acres} Acres ({profile.crops.join(' & ')})
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/settings')}
            className="w-8 h-8 rounded-lg bg-pastel-lavender border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
            title="App Settings"
          >
            <span className="material-symbols-outlined text-[18px]">settings</span>
          </button>
        </div>
      </section>

      {/* 2. SCAN & PLAN DUAL ACTION CARDS */}
      <div className="grid grid-cols-2 gap-3">
        {/* Scan Leaf */}
        <button
          onClick={() => navigate('/scan')}
          className="p-3.5 bg-pastel-pink border-2 border-ink rounded-xl shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all text-left flex flex-col justify-between"
        >
          <div className="w-10 h-10 rounded-lg bg-white border border-ink flex items-center justify-center text-ink mb-2 shadow-sticker-sm">
            <span className="material-symbols-outlined text-[22px]">photo_camera</span>
          </div>
          <div>
            <div className="font-headline font-extrabold text-sm text-ink leading-tight">
              {t('action_scan_title')}
            </div>
            <p className="text-[11px] text-[#555] font-body mt-1 leading-snug">
              {t('action_scan_sub')}
            </p>
          </div>
        </button>

        {/* 12-Mo Farm Plan */}
        <button
          onClick={() => navigate('/plan')}
          className="p-3.5 bg-pastel-mint border-2 border-ink rounded-xl shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all text-left flex flex-col justify-between"
        >
          <div className="w-10 h-10 rounded-lg bg-white border border-ink flex items-center justify-center text-ink mb-2 shadow-sticker-sm">
            <span className="material-symbols-outlined text-[22px]">calendar_month</span>
          </div>
          <div>
            <div className="font-headline font-extrabold text-sm text-ink leading-tight">
              {t('action_plan_title')}
            </div>
            <p className="text-[11px] text-[#555] font-body mt-1 leading-snug">
              {t('action_plan_sub')}
            </p>
          </div>
        </button>
      </div>

      {/* 3. DIAGNOSIS_LOG.DAT */}
      <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-ink/20 font-mono text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
            <span className="font-bold text-ink ml-1">{t('diag_title')}</span>
          </div>
          <span className="px-2 py-0.5 bg-pastel-peach border border-ink text-ink font-bold rounded text-[10px]">
            {t('diag_moderate')}
          </span>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-headline font-extrabold text-sm text-ink">
              {t('diag_pathogen')}
            </h3>
            <p className="font-mono text-xs text-[#555] mt-0.5">
              {t('diag_variety')}
            </p>
          </div>
          <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-mono font-bold text-xs rounded">
            {t('diag_match')}
          </span>
        </div>

        {/* Prescription Highlight Box */}
        <div className="mt-3 p-2.5 bg-cream border border-ink rounded-lg flex items-center gap-2.5 font-mono text-xs">
          <span className="material-symbols-outlined text-[20px] text-hot-coral">medication</span>
          <span className="font-bold text-ink">{t('diag_rx')}</span>
        </div>

        {/* Buttons */}
        <div className="grid grid-cols-2 gap-2 mt-3 font-mono text-xs font-bold">
          <button
            onClick={() => navigate('/diagnosis/latest')}
            className="py-2.5 bg-pastel-butter border border-ink rounded-lg text-ink shadow-sticker-sm hover:translate-y-0.5 flex items-center justify-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">visibility</span>
            <span>{t('btn_view_diagnosis')}</span>
          </button>
          <button
            onClick={() => navigate('/scan')}
            className="py-2.5 bg-pastel-mint border border-ink rounded-lg text-ink shadow-sticker-sm hover:translate-y-0.5 flex items-center justify-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">photo_camera</span>
            <span>{t('btn_rescan')}</span>
          </button>
        </div>
      </section>

      {/* 4. CASH_FLOW_PULSE.EXE */}
      <section className="border-2 border-ink rounded-xl bg-pastel-pink/50 p-3.5 shadow-sticker">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-ink/20 font-mono text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
            <span className="font-bold text-ink ml-1">{t('cash_title')}</span>
          </div>
          <span className="px-2 py-0.5 bg-hot-coral text-cream font-bold rounded text-[10px]">
            {t('cash_deficit_badge')}
          </span>
        </div>

        <h3 className="font-headline font-bold text-xs text-ink">
          {t('cash_notice_title')}
        </h3>
        <p className="text-xs text-ink/90 font-body mt-1 leading-relaxed">
          {t('cash_notice_body')}
        </p>

        <button
          onClick={() => navigate('/scenarios')}
          className="mt-3 w-full py-2.5 bg-pastel-lavender border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5 active:translate-y-1 transition-all"
        >
          {t('btn_simulate_scenarios')}
        </button>
      </section>

      {/* 5. APMC_PULSE.DAT */}
      <section
        className={`border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker transition-colors duration-500 ${
          mandiFlash ? 'ring-2 ring-hot-coral' : ''
        }`}
      >
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-ink/20 font-mono text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
            <span className="font-bold text-ink ml-1">{t('apmc_title')}</span>
          </div>
          <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-bold rounded text-[10px]">
            {t('apmc_badge')}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <h3 className="font-headline font-extrabold text-sm text-ink">
              {t('apmc_paddy_name')}
            </h3>
            <span className="font-mono text-xs font-bold text-ink">
              ₹{haveriRate}/qtl <span className="text-[#2E7D32]">(+₹{haveriDelta})</span>
            </span>
          </div>
          <p className="text-xs text-[#555] font-mono">
            {t('apmc_msp')}
          </p>
        </div>

        {/* 3-Column Mandi Comparison Strip */}
        <div className="grid grid-cols-3 gap-2 my-3 text-center font-mono">
          <div className="p-2 bg-cream border border-ink rounded-lg">
            <div className="text-[10px] text-[#666]">HAVERI</div>
            <div className="font-bold text-xs text-ink mt-0.5">₹{haveriRate}</div>
            <div className="text-[9px] text-[#2E7D32] font-bold">+₹{haveriDelta}</div>
          </div>
          <div className="p-2 bg-pastel-mint border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[10px] text-ink font-bold">BYADGI</div>
            <div className="font-bold text-xs text-[#1B5E20] mt-0.5">₹{byadgiRate}</div>
            <div className="text-[9px] text-ink font-bold">TOP RATE</div>
          </div>
          <div className="p-2 bg-cream border border-ink rounded-lg">
            <div className="text-[10px] text-[#666]">RANEBENNUR</div>
            <div className="font-bold text-xs text-ink mt-0.5">₹2,150</div>
            <div className="text-[9px] text-hot-coral font-bold">-₹30</div>
          </div>
        </div>

        <button
          onClick={() => navigate('/market')}
          className="w-full py-2.5 bg-white border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:bg-cream active:translate-y-0.5 transition-all"
        >
          {t('btn_view_mandis')}
        </button>
      </section>

    </div>
  );
};
