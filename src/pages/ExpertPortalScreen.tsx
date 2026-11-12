import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export const ExpertPortalScreen: React.FC = () => {
  const navigate = useNavigate();
  const [verdictStatus, setVerdictStatus] = useState<string | null>(null);

  const handleAction = (status: string) => {
    setVerdictStatus(status);
    setTimeout(() => {
      alert(`Agronomist verdict recorded: ${status}`);
    }, 100);
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono select-none">
      
      {/* HEADER */}
      <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-white border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-bold text-xs text-ink">AGRONOMIST_PORTAL.EXE</h1>
            <p className="text-[10px] text-[#666]">UAS Dharwad Extension Service</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-ink text-cream text-[10px] font-bold rounded">
          SPECIALIST
        </span>
      </div>

      {/* CONTENT SCROLL */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        
        {/* STATS STRIP */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">IN QUEUE</div>
            <div className="font-bold text-sm text-hot-coral mt-0.5">4 CASES</div>
          </div>
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">VERIFIED TODAY</div>
            <div className="font-bold text-sm text-[#1B5E20] mt-0.5">12 CASES</div>
          </div>
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">CLUSTER</div>
            <div className="font-bold text-sm text-ink mt-0.5">HAVERI</div>
          </div>
        </div>

        {/* ACTIVE CASE REVIEW CARD */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-pink border-b-2 border-ink flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-ink">
              <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
              <span>CASE #CAS-2026-HVR-0891</span>
            </div>
            <span className="px-2 py-0.5 bg-white border border-ink text-ink text-[9px] font-bold rounded">
              PRIORITY
            </span>
          </div>

          <div className="p-3.5 space-y-3">
            
            {/* Farmer Info */}
            <div className="flex items-center justify-between">
              <div>
                <div className="font-headline font-bold text-xs text-ink">Ramesh Gowda</div>
                <div className="text-[10px] text-[#555]">Devihosur, Haveri • 3 Acres (BPT-5204)</div>
              </div>
              <a
                href="tel:9845012345"
                className="w-8 h-8 rounded-lg bg-pastel-mint border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
                title="Call farmer directly"
              >
                <span className="material-symbols-outlined text-[16px]">call</span>
              </a>
            </div>

            {/* AI Diagnosis Telemetry */}
            <div className="p-2.5 bg-cream border border-ink rounded-lg space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink">AI Model Estimate:</span>
                <span className="px-1.5 py-0.2 bg-pastel-mint border border-ink text-ink font-bold rounded text-[9px]">
                  94% CONFIDENCE
                </span>
              </div>
              <div className="font-headline font-bold text-xs text-hot-coral">
                Rice Blast (Magnaporthe oryzae)
              </div>
              <p className="text-[10px] text-[#666] font-body">
                Spindle lesions verified across upper blade. Farmer reports onset 4 days ago after 42mm rain.
              </p>
            </div>

            {/* Specialist Verification Buttons */}
            <div className="space-y-1.5 pt-1">
              <button
                onClick={() => handleAction('VERIFIED_TRICYCLAZOLE_RX')}
                className={`w-full py-2 border-2 border-ink rounded-lg font-bold text-ink flex items-center justify-center gap-1.5 shadow-sticker-sm hover:translate-y-0.5 ${
                  verdictStatus === 'VERIFIED_TRICYCLAZOLE_RX' ? 'bg-pastel-mint ring-2 ring-ink' : 'bg-pastel-mint'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">verified</span>
                <span>Confirm &amp; Issue Tricyclazole Rx</span>
              </button>

              <button
                onClick={() => handleAction('MODIFIED_DOSAGE')}
                className="w-full py-2 bg-pastel-butter border-2 border-ink rounded-lg font-bold text-ink flex items-center justify-center gap-1.5 shadow-sticker-sm hover:translate-y-0.5"
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                <span>Modify Treatment Dosage / Chemical</span>
              </button>

              <button
                onClick={() => handleAction('FLAGGED_FALSE_POSITIVE')}
                className="w-full py-2 bg-white border-2 border-ink rounded-lg font-bold text-hot-coral flex items-center justify-center gap-1.5 shadow-sticker-sm hover:bg-pastel-pink/30"
              >
                <span className="material-symbols-outlined text-[16px]">cancel</span>
                <span>Reject / Flag False Positive</span>
              </button>
            </div>

          </div>
        </section>

        {/* UAS DHARWAD PROTOCOL NOTE */}
        <div className="p-3 bg-pastel-lavender/40 border-2 border-ink rounded-xl shadow-sticker space-y-1">
          <div className="font-bold text-ink flex items-center gap-1.5 text-[11px]">
            <span className="material-symbols-outlined text-[16px]">menu_book</span>
            <span>UAS DHARWAD PROTOCOL (2026)</span>
          </div>
          <p className="text-[11px] text-[#444] font-body leading-relaxed">
            When blast severity index exceeds 20% in seedling stage, prioritize Tricyclazole 75 WP or Kasugamycin 3% SL. Recommend avoiding excessive urea top-dressing.
          </p>
        </div>

      </div>

    </div>
  );
};
