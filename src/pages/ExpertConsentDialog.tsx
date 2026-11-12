import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const ExpertConsentDialog: React.FC = () => {
  const { lang } = useApp();
  const navigate = useNavigate();

  const handleConfirm = () => {
    alert(lang === 'kn' ? 'ಪ್ರಕರಣವನ್ನು ಯುಎಎಸ್ ಧಾರವಾಡ ತಜ್ಞರ ಸರದಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.' : 'Case escalated to UAS Dharwad Specialist Queue.');
    navigate('/expert');
  };

  return (
    <div className="flex-1 flex flex-col bg-ink/40 relative justify-end p-0 font-mono select-none">
      
      {/* BOTTOM SHEET MODAL */}
      <div className="bg-cream border-t-2 border-x-2 border-ink rounded-t-2xl p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.3)] space-y-3.5 max-h-[95%] overflow-y-auto">
        
        {/* Drag Handle */}
        <div className="w-12 h-1 bg-ink rounded-full mx-auto mb-1"></div>

        {/* VERIFIED PATHOLOGIST TRIAGE BADGE */}
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-pastel-butter border border-ink rounded font-bold text-[10px] text-ink">
          <span className="material-symbols-outlined text-[15px] text-ink">verified_user</span>
          <span>VERIFIED PATHOLOGIST TRIAGE</span>
        </div>

        {/* Title */}
        <div>
          <h2 className="font-headline font-extrabold text-base text-ink leading-tight">
            {lang === 'kn' ? 'ತಜ್ಞರಿಗೆ ಕಳುಹಿಸುವುದೇ?' : 'Send to an expert?'}
          </h2>
          <p className="text-[11px] text-[#666] font-body mt-1 leading-relaxed">
            {lang === 'kn'
              ? 'ಕೃಷಿ ವಿಜ್ಞಾನಿಗಳು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ತುರ್ತು ಪ್ರಕರಣಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡಲಾಗುತ್ತದೆ.'
              : 'A verified UAS Dharwad scientist will inspect your specimen. Urgent outbreaks are prioritized.'}
          </p>
        </div>

        {/* WINDOW 1: PRIVACY PROTOCOL */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden text-xs">
          <div className="p-2 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>PRIVACY_PROTOCOL.DAT</span>
            <span className="px-1.5 py-0.2 bg-white border border-ink text-[9px] rounded">
              CONFIDENTIAL
            </span>
          </div>

          <div className="p-3 space-y-2.5">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-ink text-[18px] mt-0.5">lock</span>
              <div>
                <strong className="text-ink text-[11px]">Direct Expert Delivery:</strong>
                <p className="text-[11px] text-[#555] font-body mt-0.5">
                  Shared only with the matched UAS expert. Not used for training or external ads.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-ink text-[18px] mt-0.5">visibility_off</span>
              <div>
                <strong className="text-ink text-[11px]">Automatic Expiry:</strong>
                <p className="text-[11px] text-[#555] font-body mt-0.5">
                  Case access expires automatically after diagnosis review is delivered.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* WINDOW 2: DATA DISCLOSURE */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden text-xs">
          <div className="p-2 bg-pastel-lavender border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>DATA DISCLOSURE SPECIFICATION</span>
            <span className="px-1.5 py-0.2 bg-white border border-ink text-[9px] rounded">
              AUDIT V2
            </span>
          </div>

          <div className="p-3 space-y-1.5">
            <div className="p-1.5 bg-pastel-mint/30 border border-ink rounded flex items-center gap-2">
              <span className="material-symbols-outlined text-[#1B5E20] text-[16px]">check_circle</span>
              <span className="text-ink text-[11px]">Leaf specimen photos &amp; angle telemetry</span>
            </div>
            <div className="p-1.5 bg-pastel-mint/30 border border-ink rounded flex items-center gap-2">
              <span className="material-symbols-outlined text-[#1B5E20] text-[16px]">check_circle</span>
              <span className="text-ink text-[11px]">AI preliminary analysis signals &amp; 94% score</span>
            </div>
            <div className="p-1.5 bg-pastel-pink/50 border border-ink rounded flex items-center gap-2">
              <span className="material-symbols-outlined text-[#C62828] text-[16px]">cancel</span>
              <span className="text-[#C62828] font-bold text-[11px]">Name, phone, land survey # (NEVER)</span>
            </div>
          </div>
        </section>

        {/* ACTION BUTTONS */}
        <div className="space-y-2 pt-1">
          <button
            onClick={handleConfirm}
            className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">lock</span>
            <span>{lang === 'kn' ? 'ಅನುಮತಿಸಿ & ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ' : 'ALLOW & SEND TO EXPERT'}</span>
          </button>

          <button
            onClick={() => navigate('/diagnosis/latest')}
            className="w-full py-2.5 bg-white text-ink border-2 border-ink rounded-lg font-mono font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:bg-cream transition-all"
          >
            <span>{lang === 'kn' ? 'ರದ್ದುಮಾಡಿ (ಹಿಂತಿರುಗಿ)' : 'CANCEL & RETURN TO REPORT'}</span>
          </button>
        </div>

      </div>

    </div>
  );
};
