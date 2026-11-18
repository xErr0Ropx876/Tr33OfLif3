import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { CapsuleActionCard } from '../components/CapsuleComponents';

export const HomeScreen: React.FC = () => {
  const {
    lang,
    t,
    profile,
    activities,
    mandiData,
    mandiFlash,
    latestDiagnosis,
    diagnosisHistory,
    pendingScans,
    setLatestDiagnosis,
    firebaseUser
  } = useApp();
  const navigate = useNavigate();

  const activeDiag = latestDiagnosis || diagnosisHistory[0]?.payload || null;
  const diagTitle = activeDiag?.diagnosis
    ? lang === 'kn'
      ? activeDiag.diagnosis.nameKn || activeDiag.diagnosis.nameEn
      : activeDiag.diagnosis.nameEn
    : t('diag_empty_title');
  const diagStatusBadge = activeDiag
    ? String(activeDiag.diagnosis?.severity || activeDiag.diagnosticStatus || 'READY').toUpperCase()
    : pendingScans.length > 0
    ? `${pendingScans.length} ${t('pending_badge')}`
    : t('status_no_scan');
  const modelConfPct = activeDiag?.modelConfidence != null ? Math.round(activeDiag.modelConfidence * 100) : null;
  const primaryRx = activeDiag?.treatments?.[0] || null;

  // Live APMC state with zero hardcoded numbers
  const mandiEntries = Object.values(mandiData?.latest || {}) as any[];
  const primaryMandi = mandiData?.latest?.haveri_paddy || mandiEntries[0] || null;
  const marketPriceText = primaryMandi?.modalPrice != null ? `₹${primaryMandi.modalPrice}` : t('econ_unavailable');
  const marketDeltaText =
    primaryMandi?.delta != null
      ? `${primaryMandi.delta >= 0 ? '+' : ''}₹${primaryMandi.delta}`
      : null;
  const marketTimestamp = primaryMandi?.scrapedAt
    ? new Date(primaryMandi.scrapedAt).toLocaleDateString()
    : mandiData?.meta?.lastRunAt
    ? new Date(mandiData.meta.lastRunAt).toLocaleDateString()
    : null;
  const marketFreshness = primaryMandi
    ? mandiData?.meta?.mode === 'live'
      ? t('apmc_badge')
      : t('apmc_snapshot_badge')
    : t('econ_unavailable');

  // Live Farm Plan activity budget metrics
  const netMonthlyEstimate = activities.reduce(
    (sum, act) => sum + (typeof act.monthlyEstimate === 'number' ? act.monthlyEstimate : 0),
    0
  );
  const planMetadataBadge =
    activities.length > 0 ? `${activities.length} ${t('active_units_badge')}` : null;
  const cashValueText =
    activities.length > 0
      ? `${t('cash_monthly_prefix')} ${netMonthlyEstimate >= 0 ? '+' : ''}₹${netMonthlyEstimate.toLocaleString('en-IN')}`
      : t('econ_unavailable');

  return (
    <div className="p-4 space-y-4">
      {/* 1. ORIGINAL FARMER PROFILE RETRO CARD */}
      <section className="p-3.5 border-2 border-ink dark:border-[#38433C] rounded-xl bg-white dark:bg-[#252D28] shadow-sticker">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-pastel-peach border-2 border-ink flex items-center justify-center text-ink shrink-0 shadow-sticker-sm">
            <span className="material-symbols-outlined text-[24px]">agriculture</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="font-headline font-bold text-sm text-ink dark:text-cream leading-tight">
                {lang === 'kn' ? `ನಮಸ್ಕಾರ, ${profile.name}` : `Namaskara, ${profile.name}`}
              </h2>
              <span
                className={`px-1.5 py-0.5 border border-ink rounded font-mono text-[9px] font-bold ${
                  navigator.onLine ? 'bg-pastel-mint text-ink' : 'bg-pastel-butter text-ink'
                }`}
              >
                {navigator.onLine ? t('status_online') : t('status_offline')}
              </span>
              {firebaseUser?.email && (
                <span className="px-1.5 py-0.5 border border-ink rounded bg-pastel-peach text-ink font-mono text-[9px] font-bold">
                  {t('auth_verified_badge')}
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-[#555] dark:text-[#C8C3B4] mt-0.5 leading-snug">
              {profile.village}, {profile.district} · {profile.acres} {t('acres_label')} ·{' '}
              {profile.crops.length > 0 ? profile.crops.join(' · ') : t('no_crops_logged')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            title={t('nav_settings')}
            aria-label={t('nav_settings')}
            className="w-10 h-10 rounded-lg bg-pastel-lavender border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5 shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">settings</span>
          </button>
        </div>
      </section>

      {/* 2. ONLY THESE TWO REDESIGNED CYLINDRICAL ACTION CAPSULES */}
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))]">
        <CapsuleActionCard
          title={t('action_scan_title')}
          description={t('action_scan_sub')}
          icon="photo_camera"
          surfaceToneClass="bg-pastel-pink"
          metadataBadge={t('action_scan_badge')}
          onClick={() => navigate('/scan')}
          testId="home-action-scan"
        />

        <CapsuleActionCard
          title={t('action_plan_title')}
          description={t('action_plan_sub')}
          icon="calendar_month"
          surfaceToneClass="bg-pastel-mint"
          metadataBadge={planMetadataBadge}
          onClick={() => navigate('/plan')}
          testId="home-action-plan"
        />
      </div>

      {/* 3. ORIGINAL DIAGNOSIS_LOG.DAT RETRO WINDOW */}
      <section className="border-2 border-ink dark:border-[#38433C] rounded-xl bg-white dark:bg-[#252D28] shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink" />
            <span>DIAGNOSIS_LOG.DAT</span>
          </div>
          <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold text-ink">
            {diagStatusBadge}
          </span>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div>
            <h3 className="font-headline font-bold text-sm text-ink dark:text-cream">{diagTitle}</h3>
            <p className="text-xs text-[#555] dark:text-[#C8C3B4] font-body mt-0.5 leading-snug">
              {activeDiag
                ? `${activeDiag.crop?.toUpperCase() || t('econ_unavailable')} · ${
                    activeDiag.varietyGuess?.name || t('unknown_variety')
                  }`
                : t('diag_empty_sub')}
            </p>
          </div>

          {activeDiag && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              {modelConfPct !== null && (
                <span className="px-2 py-0.5 bg-pastel-mint border border-ink rounded font-bold text-ink">
                  {modelConfPct}% {t('ai_estimated_confidence')}
                </span>
              )}
              {primaryRx ? (
                <span className="px-2 py-0.5 bg-pastel-butter border border-ink rounded font-bold text-ink">
                  {lang === 'kn' ? primaryRx.nameKn || primaryRx.nameEn : primaryRx.nameEn} ({primaryRx.dosagePerAcre})
                </span>
              ) : (
                <span className="px-2 py-0.5 bg-cream border border-ink rounded font-bold text-ink">
                  {activeDiag.needsExpert ? t('status_expert_required') : t('status_completed')}
                </span>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            {activeDiag ? (
              <button
                type="button"
                onClick={() => {
                  setLatestDiagnosis(activeDiag);
                  navigate(`/diagnosis/${activeDiag.diagnosisId || 'latest'}`);
                }}
                className="flex-1 py-2 px-3 bg-pastel-butter border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5 flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">visibility</span>
                <span>{t('btn_view_diagnosis')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/scan')}
                className="flex-1 py-2 px-3 bg-pastel-mint border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5 flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                <span>{t('btn_rescan')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/history')}
              className="flex-1 py-2 px-3 bg-pastel-lavender border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5 flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">history</span>
              <span>
                {t('diag_history_link')} ({pendingScans.length})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 4. ORIGINAL FARM CASH FLOW RETRO WINDOW */}
      <section className="border-2 border-ink dark:border-[#38433C] rounded-xl bg-white dark:bg-[#252D28] shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-peach border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink" />
            <span>CASH_FLOW_PULSE.SYS</span>
          </div>
          <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold text-ink">
            {activities.length > 0 ? `${activities.length} ${t('active_units_badge')}` : t('econ_unavailable')}
          </span>
        </div>

        <div className="p-3.5 space-y-2">
          <div className="font-headline font-bold text-sm text-ink dark:text-cream">{cashValueText}</div>
          <p className="text-xs text-[#555] dark:text-[#C8C3B4] font-body leading-snug">
            {activities.length > 0 ? t('cash_active_body') : t('cash_empty_body')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/scenarios')}
            className="w-full py-2 px-3 bg-pastel-lavender border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            {t('btn_simulate_scenarios')}
          </button>
        </div>
      </section>

      {/* 5. ORIGINAL APMC MARKET RETRO WINDOW */}
      <section
        className={`border-2 border-ink dark:border-[#38433C] rounded-xl bg-white dark:bg-[#252D28] shadow-sticker overflow-hidden transition-all duration-300 ${
          mandiFlash ? 'ring-2 ring-hot-coral' : ''
        }`}
      >
        <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-butter border border-ink" />
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink" />
            <span>APMC_MARKET.DAT</span>
          </div>
          <span className="px-2 py-0.5 bg-white border border-ink rounded text-[10px] font-bold text-ink">
            {marketFreshness}
          </span>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="font-headline font-bold text-sm text-ink dark:text-cream">
                {primaryMandi?.commodity || t('apmc_title_clean')}
              </div>
              <div className="font-mono text-[11px] text-[#555] dark:text-[#C8C3B4]">
                {primaryMandi?.marketName || marketTimestamp || t('apmc_unavailable_note')}
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-base text-ink dark:text-cream">{marketPriceText}</div>
              {primaryMandi?.unit && (
                <div className="text-[10px] text-[#666] dark:text-[#C8C3B4]">{primaryMandi.unit}</div>
              )}
              {marketDeltaText && (
                <span className="inline-block mt-0.5 px-1.5 py-0.2 bg-pastel-butter border border-ink text-ink text-[10px] font-bold rounded">
                  {marketDeltaText}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/market')}
            className="w-full py-2 px-3 bg-pastel-mint border-2 border-ink rounded-lg font-mono text-xs font-bold text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            {t('btn_view_mandis')}
          </button>
        </div>
      </section>
    </div>
  );
};
