import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/apiClient';

export const ExpertConsentDialog: React.FC = () => {
  const { lang, profile, capture, latestDiagnosis, t } = useApp();
  const navigate = useNavigate();

  const [clinicalConsent, setClinicalConsent] = useState<boolean>(true);
  const [evaluationConsent, setEvaluationConsent] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const confPct =
    latestDiagnosis?.modelConfidence != null
      ? `${Math.round(latestDiagnosis.modelConfidence * 100)}% AI-Estimated`
      : 'Unscored';

  const handleConfirm = async () => {
    if (!clinicalConsent || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await apiRequest('/api/expert/submit', {
        method: 'POST',
        body: {
          diagnosisId: latestDiagnosis?.diagnosisId,
          crop: latestDiagnosis?.crop || capture.selectedCrop || 'paddy',
          variety: latestDiagnosis?.varietyGuess?.name || capture.selectedVariety || 'Unknown',
          acres: profile.acres,
          district: profile.district,
          farmerName: profile.name,
          village: profile.village,
          taluk: profile.taluk,
          diagnosis: {
            nameEn: latestDiagnosis?.diagnosis?.nameEn || latestDiagnosis?.diagnosticStatus || 'Unverified Condition',
            confidence: latestDiagnosis?.modelConfidence ?? 0.5
          },
          proposedRx:
            latestDiagnosis?.treatments?.[0]?.nameEn || 'Pending UAS agronomist protocol verification',
          leafAngles: ['upper', 'canopy', 'underside'],
          imageHashes: latestDiagnosis?.imageQuality?.imageHashes || [],
          consentGiven: true,
          evaluationConsent
        }
      });
      navigate('/expert');
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not submit expert review request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-ink/40 relative justify-end p-0 font-mono select-none">
      <div className="bg-cream border-t-2 border-x-2 border-ink rounded-t-2xl p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.3)] space-y-3.5 max-h-[95%] overflow-y-auto">
        <div className="w-12 h-1 bg-ink rounded-full mx-auto mb-1"></div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-pastel-butter border border-ink rounded font-bold text-[10px] text-ink">
          <span className="material-symbols-outlined text-[15px] text-ink">verified_user</span>
          <span>VERIFIED PATHOLOGIST TRIAGE</span>
        </div>

        <div>
          <h2 className="font-headline font-extrabold text-base text-ink leading-tight">
            {lang === 'kn' ? 'ತಜ್ಞರಿಗೆ ಕಳುಹಿಸುವುದೇ?' : 'Send to a UAS Agronomist?'}
          </h2>
          <p className="text-[11px] text-[#666] font-body mt-1 leading-relaxed">
            {lang === 'kn'
              ? 'ಯುಎಎಸ್ ಧಾರವಾಡ / ಕೆವಿಕೆ ತಜ್ಞರು ನಿಮ್ಮ ಬೆಳೆ ಮಾದರಿಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.'
              : 'A verified UAS Dharwad / KVK agricultural reviewer will inspect your diagnosis record.'}
          </p>
        </div>

        {/* PRIVACY PROTOCOL */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden text-xs">
          <div className="p-2 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>DATA DISCLOSURE SPECIFICATION</span>
            <span className="px-1.5 bg-white border border-ink text-[9px] rounded">AUDIT V2</span>
          </div>
          <div className="p-3 space-y-1.5 text-[11px]">
            <div>• Crop &amp; Variety: {latestDiagnosis?.crop || capture.selectedCrop} / {capture.selectedVariety}</div>
            <div>• AI Preliminary Signal: {latestDiagnosis?.diagnosis?.nameEn || 'N/A'} ({confPct})</div>
            <div className="text-[#C62828] font-bold">• Land Survey #, RTC &amp; Raw Unconsented Training: NEVER shared automatically</div>
          </div>
        </section>

        {/* SEPARATE CONSENT CONTROLS */}
        <section className="border-2 border-ink rounded-xl bg-white p-3 space-y-2.5 text-[11px]">
          <label className="flex items-start gap-2 cursor-pointer font-bold">
            <input
              type="checkbox"
              checked={clinicalConsent}
              onChange={e => setClinicalConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Required: Share this diagnosis record &amp; specimen references with an assigned UAS specialist for triage.
            </span>
          </label>

          <label className="flex items-start gap-2 cursor-pointer text-[#444] font-body border-t pt-2">
            <input
              type="checkbox"
              checked={evaluationConsent}
              onChange={e => setEvaluationConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>{t('eval_consent_label')}</span>
          </label>
        </section>

        {submitError && (
          <div className="p-2 bg-pastel-pink border border-ink rounded text-[11px] text-hot-coral font-bold">
            {submitError}
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            onClick={handleConfirm}
            disabled={!clinicalConsent || isSubmitting}
            className={`w-full py-3 border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker ${
              clinicalConsent && !isSubmitting ? 'bg-hot-coral text-cream' : 'bg-gray-300 text-gray-500'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">lock</span>
            <span>{isSubmitting ? 'SUBMITTING...' : lang === 'kn' ? 'ಅನುಮತಿಸಿ & ಕಳುಹಿಸಿ' : 'ALLOW & SEND TO EXPERT'}</span>
          </button>

          <button
            onClick={() => navigate('/diagnosis/latest')}
            className="w-full py-2.5 bg-white text-ink border-2 border-ink rounded-lg font-mono font-bold text-xs"
          >
            {lang === 'kn' ? 'ರದ್ದುಮಾಡಿ (ಹಿಂತಿರುಗಿ)' : 'CANCEL & RETURN TO REPORT'}
          </button>
        </div>
      </div>
    </div>
  );
};
