import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/apiClient';

export const DiagnosisResultScreen: React.FC = () => {
  const { lang, latestDiagnosis, setLatestDiagnosis, t, planRequest, commitPlanMutation } = useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [addedExpense, setAddedExpense] = useState<boolean>(false);
  const [rxExpenseError, setRxExpenseError] = useState<string | null>(null);

  useEffect(() => {
    if (id && id !== 'latest' && latestDiagnosis?.diagnosisId !== id) {
      apiRequest(`/api/diagnoses/${encodeURIComponent(id)}`)
        .then(res => {
          if (res?.diagnosisId) setLatestDiagnosis(res);
        })
        .catch(() => {});
    }
  }, [id, latestDiagnosis?.diagnosisId, setLatestDiagnosis]);

  const data = latestDiagnosis;

  if (!data) {
    return (
      <div className="flex-1 flex flex-col bg-cream p-6 items-center justify-center text-center space-y-4 font-mono">
        <span className="material-symbols-outlined text-[48px] text-ink">science</span>
        <h2 className="font-headline font-bold text-base text-ink">{t('diag_empty_title')}</h2>
        <p className="text-xs text-[#555]">{t('diag_empty_sub')}</p>
        <div className="flex gap-2">
          <button
            onClick={() => navigate('/scan')}
            className="px-4 py-2.5 bg-hot-coral text-cream border-2 border-ink rounded-lg font-bold text-xs shadow-sticker"
          >
            {t('btn_rescan')}
          </button>
          <button
            onClick={() => navigate('/history')}
            className="px-4 py-2.5 bg-pastel-lavender text-ink border-2 border-ink rounded-lg font-bold text-xs shadow-sticker"
          >
            {t('diag_history_link')}
          </button>
        </div>
      </div>
    );
  }

  const isFollowUp = Boolean(data.comparisonStatus);
  const status = data.diagnosticStatus || (isFollowUp ? 'FOLLOW_UP_COMPLETED' : 'AI_DIAGNOSIS_COMPLETED');
  const diag = data.diagnosis;
  const confPct = data.modelConfidence != null ? Math.round(data.modelConfidence * 100) : null;
  const treatments: any[] = Array.isArray(data.treatments) ? data.treatments : [];
  const rejectedTreatments: any[] = Array.isArray(data.rejectedTreatments) ? data.rejectedTreatments : [];
  const econ = data.economics;
  const visualEvidence: any[] = Array.isArray(data.visualEvidence) ? data.visualEvidence : [];
  const differentials: any[] = Array.isArray(data.differentials) ? data.differentials : [];
  const limitations: string[] = Array.isArray(data.limitations) ? data.limitations : [];

  const playVoiceAdvisory = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    let text = '';
    if (status === 'NOT_A_PLANT') {
      text =
        lang === 'kn'
          ? 'ಚಿತ್ರದಲ್ಲಿ ಬೆಳೆ ಎಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಹತ್ತಿರದಿಂದ ಸ್ಪಷ್ಟವಾದ ಬೆಳೆ ಎಲೆಯ ಫೋಟೋ ತೆಗೆಯಿರಿ.'
          : 'No plant foliage was detected in the uploaded images. Please capture close-up photos of your crop leaves.';
    } else if (isFollowUp) {
      text =
        lang === 'kn'
          ? `ಮುಂದುವರಿದ ಹೋಲಿಕೆ ಸ್ಥಿತಿ: ${data.comparisonStatus}. ${data.summaryKn || data.summaryEn}`
          : `Follow-up status is ${data.comparisonStatus}. ${data.summaryEn}`;
    } else if (diag) {
      const rxText =
        treatments.length > 0
          ? lang === 'kn'
            ? `ಶಿಫಾರಸು: ${treatments[0].nameKn || treatments[0].nameEn}, ${treatments[0].dosagePerAcre}.`
            : `Verified protocol: ${treatments[0].nameEn}, ${treatments[0].dosagePerAcre}. Pre-harvest interval: ${treatments[0].phiDays ?? 'N/A'} days.`
          : lang === 'kn'
          ? 'ತಜ್ಞರ ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲು ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ.'
          : 'Escalation to a UAS agricultural specialist is recommended before chemical application.';
      text =
        lang === 'kn'
          ? `${diag.nameKn || diag.nameEn}. AI ಅಂದಾಜು ವಿಶ್ವಾಸ ${confPct ?? 0} ಶೇಕಡ. ${rxText}`
          : `${diag.nameEn}. AI-estimated confidence is ${confPct ?? 0} percent, uncalibrated. ${rxText}`;
    } else {
      text =
        lang === 'kn'
          ? 'AI ರೋಗ ಪತ್ತೆ ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ತಜ್ಞರ ಸಲಹೆ ಪಡೆಯಿರಿ.'
          : 'AI diagnosis is unavailable. Please retry or consult a UAS agronomist.';
    }

    const ut = new SpeechSynthesisUtterance(text);
    ut.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    ut.rate = 0.95;
    ut.onstart = () => setIsPlayingAudio(true);
    ut.onend = () => setIsPlayingAudio(false);
    window.speechSynthesis.speak(ut);
  };

  const handleAddRxExpense = async () => {
    const cost = econ?.treatmentExpenditure?.amountInr;
    if (!cost || cost <= 0 || addedExpense) return;
    setRxExpenseError(null);
    const todayIso = new Date().toISOString().slice(0, 10);
    const amountPaise = String(Math.round(Math.abs(Number(cost)) * 100));
    const matchedCycle = (planRequest?.cropCycles || []).find(
      (c: any) => String(c.cropName || '').toLowerCase() === String(data.crop || '').toLowerCase()
    );
    try {
      await commitPlanMutation('/api/plan/expenses/upsert', {
        expense: {
          expenseId: `rx_${data.diagnosisId || Date.now()}`,
          cropCycleId: matchedCycle?.cropCycleId || planRequest?.cropCycles?.[0]?.cropCycleId || null,
          category: 'TREATMENT_RX',
          description: `Rx: ${treatments[0]?.nameEn || diag?.nameEn || 'Crop Treatment'} (${data.acres || econ?.acres || 1} acres)`,
          expenseDate: todayIso,
          paymentDate: todayIso,
          amountPaise,
          treatmentId: treatments[0]?.id || null
        }
      });
      setAddedExpense(true);
    } catch (err: any) {
      setRxExpenseError(err?.message || 'Unable to post Rx expense to Farm Plan.');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden">
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">DIAGNOSIS_REPORT.SYS</h1>
            <p className="text-[10px] text-[#666] font-mono">
              {data.crop?.toUpperCase()} • {data.varietyGuess?.name || 'Unknown Variety'}
            </p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-pink border border-ink text-ink font-mono text-[10px] font-bold rounded">
          {isFollowUp ? data.comparisonStatus : (diag?.severity || status).toUpperCase()}
        </span>
      </div>

      {/* SCROLLABLE BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* STATUS & CONFIDENCE INTEGRITY BANNER */}
        <section className="border-2 border-ink rounded-xl bg-white p-4 shadow-sticker space-y-2.5">
          <div className="flex items-center justify-between border-b pb-2 font-mono text-xs flex-wrap gap-1.5">
            <span className="text-hot-coral font-bold flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">
                {status === 'NOT_A_PLANT' ? 'hide_image' : status === 'AI_DIAGNOSIS_UNAVAILABLE' ? 'cloud_off' : 'biotech'}
              </span>
              {status}
            </span>
            {confPct !== null && (
              <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-bold rounded text-[10px]">
                {confPct}% {t('ai_estimated_confidence')}
              </span>
            )}
          </div>

          {isFollowUp ? (
            <>
              <h2 className="font-headline font-extrabold text-base text-ink">
                Follow-Up Comparison: {data.comparisonStatus}
              </h2>
              <p className="text-xs text-[#444] font-body leading-relaxed">
                {lang === 'kn' ? data.summaryKn || data.summaryEn : data.summaryEn}
              </p>
              {Array.isArray(data.captureCaveats) && data.captureCaveats.length > 0 && (
                <div className="p-2 bg-pastel-butter/40 border border-ink rounded text-[10px] font-mono space-y-0.5">
                  <strong>Capture Caveats:</strong>
                  {data.captureCaveats.map((c: string, idx: number) => (
                    <div key={idx}>• {c}</div>
                  ))}
                </div>
              )}
              <div className="p-2 bg-pastel-pink/40 border border-ink rounded text-[10px] font-mono text-ink">
                {data.nonCausalDisclaimer}
              </div>
            </>
          ) : status === 'NOT_A_PLANT' ? (
            <>
              <h2 className="font-headline font-extrabold text-base text-ink">{t('status_not_a_plant')}</h2>
              <p className="text-xs text-[#444] font-body">{data.nonPlantReason}</p>
              <button
                onClick={() => navigate('/scan')}
                className="w-full py-2.5 bg-hot-coral text-cream border-2 border-ink rounded-lg font-mono font-bold text-xs"
              >
                Capture Crop Foliage Photos Again
              </button>
            </>
          ) : diag ? (
            <>
              <h2 className="font-headline font-extrabold text-base text-ink leading-tight">{diag.nameEn}</h2>
              <div className="text-xs font-bold text-[#444]">
                {diag.nameKn} {diag.pathogen ? `• ${diag.pathogen}` : ''}
              </div>
              <p className="text-xs text-[#555] font-body leading-relaxed">{diag.reasoning}</p>
            </>
          ) : (
            <>
              <h2 className="font-headline font-extrabold text-base text-ink">{t('status_unavailable')}</h2>
              <p className="text-xs text-[#555] font-body">
                No fabricated pathology is shown. Retry with clear daylight photos or escalate to a UAS expert.
              </p>
            </>
          )}

          {/* SCIENTIFIC CALIBRATION NOTICE */}
          <div className="p-2 bg-cream border border-ink rounded text-[10px] font-mono text-[#444]">
            <strong>Calibration Status:</strong> {data.calibrationStatus || 'UNCALIBRATED'} (Calibrated Probability:{' '}
            {data.calibratedProbability === null || data.calibratedProbability === undefined ? 'null' : data.calibratedProbability})
            {' — '}
            {t('calibration_uncalibrated')}
          </div>

          <button
            onClick={playVoiceAdvisory}
            className="w-full py-2.5 px-3 bg-pastel-butter border-2 border-ink rounded-lg flex items-center justify-center gap-2 font-mono text-xs font-bold text-ink shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px] text-hot-coral">
              {isPlayingAudio ? 'volume_up' : 'volume_mute'}
            </span>
            <span>{isPlayingAudio ? 'Playing...' : t('voice_listen')}</span>
          </button>
        </section>

        {/* SYMPTOM VISUAL EVIDENCE */}
        {visualEvidence.length > 0 && (
          <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker space-y-2 font-mono text-xs">
            <div className="font-bold text-ink">ANGLE-LINKED VISUAL EVIDENCE</div>
            {visualEvidence.map((ev, i) => (
              <div key={i} className="p-2 bg-cream border border-ink rounded text-[11px] space-y-0.5">
                <div className="flex justify-between font-bold">
                  <span>{ev.symptom} ({ev.plantPart})</span>
                  <span className="px-1.5 bg-pastel-mint border border-ink rounded text-[9px] uppercase">{ev.angle}</span>
                </div>
                <div className="text-[#444] font-body">{ev.description}</div>
                <div className="text-[9px] text-[#666]">
                  Type: {ev.observationType} • Strength: {ev.strength} • Extent: {ev.extent}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* DIFFERENTIAL DIAGNOSES */}
        {differentials.length > 0 && (
          <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker space-y-2 font-mono text-xs">
            <div className="font-bold text-ink">DIFFERENTIAL CANDIDATES ({differentials.length})</div>
            {data.differentialSummary && <div className="text-[11px] text-[#444] font-body">{data.differentialSummary}</div>}
            {differentials.map((cand, i) => (
              <div key={i} className="p-2 bg-pastel-butter/30 border border-ink rounded text-[11px]">
                <div className="flex justify-between font-bold">
                  <span>{cand.commonName} ({cand.scientificName})</span>
                  <span>{Math.round((cand.modelConfidence || 0) * 100)}%</span>
                </div>
                <div className="text-[#555] font-body mt-0.5">{cand.reasoning}</div>
              </div>
            ))}
          </section>
        )}

        {/* ECONOMICS BALANCE SHEET (SEPARATED & UNAVAILABLE-SAFE) */}
        {econ && (
          <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 p-4 shadow-sticker space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between font-bold text-ink">
              <span>ECONOMIC IMPACT BREAKDOWN</span>
              <span className="text-[10px] text-[#555]">{econ.acres} ACRES</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2 bg-white border border-ink rounded-lg">
                <div className="text-[9px] text-[#666]">{t('econ_expenditure')}</div>
                <div className="font-headline font-bold text-xs text-ink mt-0.5">
                  {econ.treatmentExpenditure?.status === 'AVAILABLE'
                    ? `₹${econ.treatmentExpenditure.amountInr?.toLocaleString('en-IN')}`
                    : t('econ_unavailable')}
                </div>
              </div>
              <div className="p-2 bg-white border border-ink rounded-lg">
                <div className="text-[9px] text-[#666]">{t('econ_risk')}</div>
                <div className="font-headline font-bold text-xs text-hot-coral mt-0.5">
                  {econ.estimatedCropValueAtRisk?.status === 'AVAILABLE'
                    ? `₹${econ.estimatedCropValueAtRisk.amountInr?.toLocaleString('en-IN')}`
                    : t('econ_unavailable')}
                </div>
              </div>
              <div className="p-2 bg-white border border-ink rounded-lg">
                <div className="text-[9px] text-[#666]">{t('econ_protected')}</div>
                <div className="font-headline font-bold text-xs text-ink mt-0.5">
                  {econ.potentialValueProtected?.status === 'AVAILABLE'
                    ? `₹${econ.potentialValueProtected.amountInr?.toLocaleString('en-IN')}`
                    : t('econ_unavailable')}
                </div>
              </div>
              <div className="p-2 bg-white border border-ink rounded-lg">
                <div className="text-[9px] text-[#666]">{t('econ_savings')}</div>
                <div className="font-headline font-bold text-xs text-[#1B5E20] mt-0.5">
                  {econ.estimatedNetSavings?.status === 'AVAILABLE'
                    ? `₹${econ.estimatedNetSavings.amountInr?.toLocaleString('en-IN')}`
                    : t('econ_unavailable')}
                </div>
              </div>
            </div>

            {econ.priceValidation && (
              <div className="p-2 bg-cream border border-ink rounded text-[10px] text-[#444]">
                <strong>APMC Price Status ({econ.priceValidation.priceStatus}):</strong>{' '}
                {econ.priceValidation.marketName} • Source: {econ.priceValidation.priceSource} •{' '}
                {econ.priceValidation.reason || `₹${econ.priceValidation.modalPricePerQuintal}/qtl`}
              </div>
            )}
          </section>
        )}

        {/* AUTHORITATIVE VERIFIED TREATMENTS (ZERO UNVERIFIED CANDIDATES) */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker space-y-2.5 font-mono text-xs">
          <div className="font-bold text-ink flex items-center justify-between">
            <span>VERIFIED TREATMENT REGISTRY ({treatments.length})</span>
            <span className="text-[9px] px-1.5 py-0.5 bg-pastel-mint border border-ink rounded">
              {data.referenceVersion || 'SYNCED'}
            </span>
          </div>

          {treatments.length > 0 ? (
            treatments.map(rx => (
              <div key={rx.id} className="p-2.5 bg-pastel-butter/30 border border-ink rounded-lg space-y-1 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span>{lang === 'kn' ? rx.nameKn || rx.nameEn : rx.nameEn}</span>
                  <span className="uppercase text-[9px] px-1.5 bg-white border border-ink rounded">{rx.type}</span>
                </div>
                <div><strong>Active Ingredient:</strong> {rx.activeIngredient} ({rx.formulation})</div>
                <div><strong>Dosage:</strong> {rx.dosagePerAcre} • <strong>Method:</strong> {rx.applicationMethod}</div>
                <div><strong>Interval:</strong> {rx.applicationInterval}</div>
                <div className="flex gap-3 text-[10px] font-bold text-[#C62828]">
                  <span>{t('phi_label')}: {rx.phiDays ?? 'N/A'} days</span>
                  <span>{t('rei_label')}: {rx.reiHours ?? 'N/A'} hrs</span>
                </div>
                <div className="text-[10px] text-[#444]">{lang === 'kn' ? rx.precautionKn : rx.precautionEn}</div>
                <div className="text-[9px] text-[#666]">Source: {rx.source} • Verified: {rx.lastVerifiedDate}</div>
              </div>
            ))
          ) : (
            <div className="p-2.5 bg-pastel-pink/40 border border-ink rounded-lg text-[11px]">
              No production-verified chemical protocol matches this crop/condition. Escalate to a UAS Dharwad agronomist before applying sprays.
            </div>
          )}

          {rejectedTreatments.length > 0 && (
            <div className="p-2 bg-cream border border-ink rounded text-[10px] text-[#666]">
              <strong>Filtered Candidates ({rejectedTreatments.length}):</strong>{' '}
              {rejectedTreatments.map(r => `${r.id} [${r.reason}]`).join(', ')}
            </div>
          )}
        </section>

        {/* LIMITATIONS */}
        {limitations.length > 0 && (
          <section className="p-3 bg-white border border-ink rounded-xl text-[10px] font-mono text-[#555] space-y-1">
            <div className="font-bold text-ink">DIAGNOSTIC LIMITATIONS &amp; CAVEATS</div>
            {limitations.map((l, idx) => (
              <div key={idx}>• {l}</div>
            ))}
          </section>
        )}

        {/* ACTION BUTTONS */}
        <div className="space-y-2 pt-1 font-headline text-xs font-bold">
          {data.diagnosisId && !isFollowUp && status !== 'NOT_A_PLANT' && (
            <button
              onClick={() => navigate(`/scan?followUpOf=${encodeURIComponent(data.diagnosisId)}`)}
              className="w-full py-2.5 bg-pastel-lavender border-2 border-ink rounded-lg text-ink flex items-center justify-center gap-2 shadow-sticker"
            >
              <span className="material-symbols-outlined text-[18px]">compare</span>
              <span>{t('followup_btn')}</span>
            </button>
          )}

          <button
            onClick={() => navigate('/expert/consent')}
            className="w-full py-2.5 bg-pastel-peach border-2 border-ink rounded-lg text-ink flex items-center justify-center gap-2 shadow-sticker"
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
            <span>Escalate to UAS Dharwad Specialist Queue</span>
          </button>

          {rxExpenseError && (
            <div className="p-2.5 bg-pastel-pink border-2 border-ink rounded-lg text-[11px] font-mono font-bold text-ink">
              {rxExpenseError}
            </div>
          )}

          {econ?.treatmentExpenditure?.status === 'AVAILABLE' && econ.treatmentExpenditure.amountInr > 0 && (
            <button
              onClick={handleAddRxExpense}
              disabled={addedExpense}
              className="w-full py-2.5 bg-pastel-mint border-2 border-ink rounded-lg text-ink flex items-center justify-center gap-2 shadow-sticker"
            >
              <span className="material-symbols-outlined text-[18px]">calendar_month</span>
              <span>
                {addedExpense
                  ? 'Added Rx Expense to Farm Plan'
                  : `Add ₹${econ.treatmentExpenditure.amountInr} Rx Expense to 12-Month Plan`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
