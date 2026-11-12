import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const DiagnosisResultScreen: React.FC = () => {
  const { lang, latestDiagnosis } = useApp();
  const navigate = useNavigate();
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  // Fallback realistic values if direct navigation
  const diag = latestDiagnosis?.diagnosis || {
    nameEn: 'Rice Blast (Magnaporthe oryzae)',
    nameKn: 'ಭತ್ತದ ಬೆಂಕಿ ರೋಗ (Rice Blast)',
    confidence: 0.94,
    severity: 'moderate'
  };

  const econ = latestDiagnosis?.economics || {
    yieldAtRiskPct: 35,
    yieldAtRiskAmount: 13400,
    treatmentCostTotal: 1800,
    netProtectedAmount: 11600,
    modalPricePerQuintal: 2180
  };

  const playVoiceAdvisory = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const text = lang === 'kn'
      ? "ರಮೇಶ್ ಅವರೇ, ನಿಮ್ಮ ಭತ್ತದ ಬೆಳೆಗೆ ಬೆಂಕಿ ರೋಗ ತಗುಲಿದೆ. ಪ್ರತಿ ಎಕರೆಗೆ 120 ಗ್ರಾಂ ಟ್ರೈಸೈಕ್ಲಜೋಲ್ 75 ಡಬ್ಲ್ಯೂಪಿ ಔಷಧಿಯನ್ನು 200 ಲೀಟರ್ ನೀರಿನಲ್ಲಿ ಬೆರೆಸಿ ಸಂಜೆ 4 ರಿಂದ 6 ರೊಳಗೆ ಸಿಂಪಡಿಸಿ."
      : "Ramesh, rice blast pathogen is confirmed at 94% confidence. Apply Tricyclazole 75 WP at 120 grams per acre in 200 liters of water between 4 PM and 6 PM.";

    const ut = new SpeechSynthesisUtterance(text);
    ut.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    ut.rate = 0.95;
    ut.onstart = () => setIsPlayingAudio(true);
    ut.onend = () => setIsPlayingAudio(false);
    window.speechSynthesis.speak(ut);
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden">
      
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">DIAGNOSIS_REPORT.SYS</h1>
            <p className="text-[10px] text-[#666] font-mono">Specimen Verified • 94% Match</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-pink border border-ink text-ink font-mono text-[10px] font-bold rounded">
          MODERATE
        </span>
      </div>

      {/* SCROLLABLE BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        
        {/* PATHOGEN IDENTITY CARD */}
        <section className="border-2 border-ink rounded-xl bg-white p-4 shadow-sticker">
          <div className="flex items-center justify-between border-b pb-2 mb-2 font-mono text-xs">
            <span className="text-hot-coral font-bold flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">coronavirus</span>
              FUNGAL PATHOGEN IDENTIFIED
            </span>
            <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-bold rounded text-[10px]">
              94% CONFIDENCE
            </span>
          </div>

          <h2 className="font-headline font-extrabold text-base text-ink leading-tight">
            {diag.nameEn}
          </h2>
          <div className="text-xs font-bold text-[#444] mt-0.5">
            {diag.nameKn} • BPT-5204 (Samba Mahsuri)
          </div>

          <p className="mt-2 text-xs text-[#555] font-body leading-relaxed">
            Spindle-shaped lesions with grayish centers and brown margins detected on upper third of leaf blades. Weather conditions in Haveri (RH &gt; 85%) favor rapid spore proliferation.
          </p>

          {/* AUDIO ADVISORY BUTTON */}
          <button
            onClick={playVoiceAdvisory}
            className="mt-3 w-full py-2.5 px-3 bg-pastel-butter border-2 border-ink rounded-lg flex items-center justify-center gap-2 font-mono text-xs font-bold text-ink shadow-sticker-sm hover:bg-pastel-butter/80 active:translate-y-0.5 transition-all"
          >
            <span className="material-symbols-outlined text-[18px] text-hot-coral">
              {isPlayingAudio ? 'volume_up' : 'volume_mute'}
            </span>
            <span>{isPlayingAudio ? 'ಧ್ವನಿ ಸಲಹೆ ನುಡಿಯುತ್ತಿದೆ...' : 'ಧ್ವನಿ ಸಲಹೆ ಕೇಳಿ (Play Audio Advisory - Kannada)'}</span>
          </button>
        </section>

        {/* FINANCIAL IMPACT: ECONOMIC BALANCE SHEET */}
        <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 p-4 shadow-sticker">
          <div className="flex items-center justify-between font-mono text-xs text-ink font-bold mb-2">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
              ECONOMIC BALANCE SHEET
            </span>
            <span className="text-[10px] text-[#555]">3 ACRES ESTIMATE</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center my-2.5 font-mono">
            <div className="p-2 bg-white border border-ink rounded-lg">
              <div className="text-[9px] text-[#666]">YIELD AT RISK</div>
              <div className="font-headline font-bold text-xs text-hot-coral mt-0.5">-{econ.yieldAtRiskPct}%</div>
              <div className="text-[9px] text-[#777]">₹{econ.yieldAtRiskAmount.toLocaleString('en-IN')}</div>
            </div>
            <div className="p-2 bg-white border border-ink rounded-lg">
              <div className="text-[9px] text-[#666]">RX SPRAY COST</div>
              <div className="font-headline font-bold text-xs text-ink mt-0.5">₹{econ.treatmentCostTotal.toLocaleString('en-IN')}</div>
              <div className="text-[9px] text-[#777]">₹600 / acre</div>
            </div>
            <div className="p-2 bg-pastel-mint border-2 border-ink rounded-lg shadow-sticker-sm">
              <div className="text-[9px] font-bold text-ink">NET SAVED</div>
              <div className="font-headline font-extrabold text-xs text-[#1B5E20] mt-0.5">+₹{econ.netProtectedAmount.toLocaleString('en-IN')}</div>
              <div className="text-[8px] font-bold text-ink">PROTECTED</div>
            </div>
          </div>

          <div className="p-2 bg-cream border border-ink rounded text-[10px] font-mono text-[#444]">
            <strong>APMC BENCHMARK:</strong> Haveri Mandi paddy spot is ₹{econ.modalPricePerQuintal}/qtl. Early intervention preserves Grade-A milling quality.
          </div>
        </section>

        {/* PRESCRIPTION DOSAGE PROTOCOL */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker space-y-2.5">
          <div className="font-mono text-xs font-bold text-ink flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#2E7D32]">medication</span>
              PRESCRIPTION PROTOCOL (Rx)
            </span>
            <span className="text-[9px] px-1.5 py-0.5 bg-pastel-mint border border-ink rounded font-bold">
              KAU / UAS RECOM.
            </span>
          </div>

          {/* Chemical Option */}
          <div className="p-2.5 bg-pastel-butter/30 border border-ink rounded-lg font-mono text-xs">
            <div className="flex items-center justify-between font-bold">
              <span className="text-ink">Tricyclazole 75 WP</span>
              <span className="text-hot-coral text-[10px]">Chemical Option</span>
            </div>
            <div className="text-[11px] text-[#555] mt-1 space-y-0.5">
              <div><strong>Dosage:</strong> 120 grams per acre in 200 liters water.</div>
              <div><strong>Window:</strong> Spray 4:00 PM - 6:00 PM (avoid rain within 4h).</div>
            </div>
          </div>

          {/* Bio Option */}
          <div className="p-2.5 bg-pastel-mint/30 border border-ink rounded-lg font-mono text-xs">
            <div className="flex items-center justify-between font-bold">
              <span className="text-ink">Pseudomonas fluorescens 0.5% WP</span>
              <span className="text-[#2E7D32] text-[10px]">Bio / Organic</span>
            </div>
            <div className="text-[11px] text-[#555] mt-1">
              <strong>Dosage:</strong> 1 kg per acre mixed in 200L water.
            </div>
          </div>

          {/* Required Verification Disclaimer */}
          <div className="text-[10px] text-[#777] font-mono italic">
            * Confirm with local KVK / Agriculture Officer before spraying.
          </div>
        </section>

        {/* ACTION BUTTONS */}
        <div className="space-y-2 pt-1">
          <button
            onClick={() => navigate('/expert/consent')}
            className="w-full py-2.5 bg-pastel-peach border-2 border-ink rounded-lg font-headline font-bold text-xs text-ink flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
            <span>Escalate to UAS Dharwad Specialist Queue</span>
          </button>

          <button
            onClick={() => navigate('/plan')}
            className="w-full py-2.5 bg-pastel-mint border-2 border-ink rounded-lg font-headline font-bold text-xs text-ink flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            <span>Add ₹{econ.treatmentCostTotal} Rx Expense to 12-Month Plan</span>
          </button>
        </div>

      </div>

    </div>
  );
};
