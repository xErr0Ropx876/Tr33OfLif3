import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const OnboardingFlow: React.FC = () => {
  const { lang, setLang, setProfile } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(1);
  const [name, setName] = useState<string>('Ramesh Gowda');
  const [village, setVillage] = useState<string>('Devihosur');
  const [taluk, setTaluk] = useState<string>('Haveri');
  const [district, setDistrict] = useState<string>('Haveri');
  const [acres, setAcres] = useState<string>('3');

  const handleFinish = () => {
    setProfile({
      name,
      village,
      taluk,
      district,
      acres: parseFloat(acres) || 3,
      crops: ['Paddy (BPT-5204)', 'Sugarcane (Co-86032)']
    });
    navigate('/');
  };

  return (
    <div className="flex-1 flex flex-col bg-cream p-5 justify-between font-mono select-none">
      
      {/* HEADER */}
      <div className="text-center space-y-1">
        <div className="w-12 h-12 rounded-xl bg-pastel-mint border-2 border-ink flex items-center justify-center text-ink mx-auto shadow-sticker-sm">
          <span className="material-symbols-outlined text-[28px]">nature</span>
        </div>
        <h1 className="font-headline font-extrabold text-lg text-ink">Tree of Life</h1>
        <p className="text-xs text-[#555]">ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ • Farmer Onboarding</p>
      </div>

      {/* STEP 1: LANGUAGE SELECTION */}
      {step === 1 && (
        <div className="space-y-4 my-auto">
          <div className="p-3 bg-white border-2 border-ink rounded-xl shadow-sticker text-center">
            <h2 className="font-headline font-bold text-sm text-ink mb-1">Choose Language / ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ</h2>
            <p className="text-xs text-[#666] font-body">Select your preferred language for voice and agronomy advice.</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => {
                setLang('kn');
                setStep(2);
              }}
              className="p-4 bg-pastel-mint border-2 border-ink rounded-xl font-headline font-bold text-sm text-ink shadow-sticker hover:translate-y-0.5"
            >
              ಕನ್ನಡ (Kannada)
            </button>
            <button
              onClick={() => {
                setLang('en');
                setStep(2);
              }}
              className="p-4 bg-pastel-butter border-2 border-ink rounded-xl font-headline font-bold text-sm text-ink shadow-sticker hover:translate-y-0.5"
            >
              English
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: PROFILE DETAILS */}
      {step === 2 && (
        <div className="space-y-3 my-auto">
          <div className="p-3 bg-white border-2 border-ink rounded-xl shadow-sticker space-y-2.5">
            <h2 className="font-headline font-bold text-xs text-ink">
              {lang === 'kn' ? 'ನಿಮ್ಮ ಕೃಷಿ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ' : 'Enter Your Farm Profile'}
            </h2>

            <div>
              <label className="block text-[11px] font-bold text-ink mb-0.5">Farmer Name</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-cream border border-ink rounded text-xs focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-ink mb-0.5">Village</label>
                <input
                  type="text"
                  value={village}
                  onChange={e => setVillage(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-cream border border-ink rounded text-xs focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-ink mb-0.5">District</label>
                <input
                  type="text"
                  value={district}
                  onChange={e => setDistrict(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-cream border border-ink rounded text-xs focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-ink mb-0.5">Total Landholding (Acres)</label>
              <input
                type="number"
                value={acres}
                onChange={e => setAcres(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-cream border border-ink rounded text-xs focus:outline-none"
              />
            </div>
          </div>

          <button
            onClick={handleFinish}
            className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all"
          >
            <span>{lang === 'kn' ? 'ಪ್ರಾರಂಭಿಸಿ (Get Started)' : 'Get Started'}</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      )}

      {/* FOOTER */}
      <div className="text-[10px] text-[#777] text-center">
        Tree of Life • Zero cloud harvesting • Stored locally
      </div>

    </div>
  );
};
