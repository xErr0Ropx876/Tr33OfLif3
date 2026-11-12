import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const AddActivityScreen: React.FC = () => {
  const { lang, addActivity } = useApp();
  const navigate = useNavigate();

  const [selectedType, setSelectedType] = useState<'crop' | 'livestock' | 'dairy' | 'equip'>('crop');
  const [name, setName] = useState<string>('Tomato (Hybrid)');
  const [variety, setVariety] = useState<string>('Shivam / Abhinav');
  const [area, setArea] = useState<string>('0.5 acre · Kharif 2026');
  const [sowMonth, setSowMonth] = useState<string>('June 2026');
  const [harvestMonth, setHarvestMonth] = useState<string>('August 2026');
  const [monthlyEstimate, setMonthlyEstimate] = useState<string>('12000');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newAct = {
      id: `act_${Date.now()}`,
      type: selectedType,
      name,
      variety,
      area,
      sowMonth,
      harvestMonth,
      monthlyEstimate: parseInt(monthlyEstimate, 10) || 12000
    };
    addActivity(newAct);
    navigate('/plan');
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono select-none">
      
      {/* HEADER */}
      <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/plan')}
            className="w-8 h-8 rounded bg-white border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-bold text-xs text-ink">
              {lang === 'kn' ? 'ಹೊಸ ಚಟುವಟಿಕೆ ಸೇರಿಸಿ' : 'Add Farm Activity'}
            </h1>
            <p className="text-[10px] text-[#666]">Crop, Livestock or Dairy</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-white border border-ink text-ink text-[10px] font-bold rounded">
          PLAN +
        </span>
      </div>

      {/* FORM BODY */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        
        {/* TYPE SELECTOR PILLS */}
        <div className="grid grid-cols-4 gap-1.5 text-center font-bold">
          {(['crop', 'livestock', 'dairy', 'equip'] as const).map(t => (
            <button
              type="button"
              key={t}
              onClick={() => setSelectedType(t)}
              className={`py-2 rounded border uppercase text-[10px] ${
                selectedType === t
                  ? 'bg-pastel-mint border-2 border-ink shadow-sticker-sm text-ink'
                  : 'bg-white border-ink text-[#555] hover:bg-cream'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* RETRO WINDOW FORM */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>ACTIVITY_ENTRY.FORM</span>
            <span className="px-2 py-0.5 bg-pastel-butter border border-ink rounded text-[9px]">
              NEW RECORD
            </span>
          </div>

          <div className="p-3.5 space-y-3">
            <div>
              <label className="block font-bold text-ink mb-1 text-[11px]">Activity / Crop Name</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
              />
            </div>

            <div>
              <label className="block font-bold text-ink mb-1 text-[11px]">Variety / Breed</label>
              <input
                type="text"
                value={variety}
                onChange={e => setVariety(e.target.value)}
                className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
              />
            </div>

            <div>
              <label className="block font-bold text-ink mb-1 text-[11px]">Area / Units</label>
              <input
                type="text"
                value={area}
                onChange={e => setArea(e.target.value)}
                className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-ink mb-1 text-[11px]">Sow Month</label>
                <input
                  type="text"
                  value={sowMonth}
                  onChange={e => setSowMonth(e.target.value)}
                  className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-ink mb-1 text-[11px]">Harvest Month</label>
                <input
                  type="text"
                  value={harvestMonth}
                  onChange={e => setHarvestMonth(e.target.value)}
                  className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-ink mb-1 text-[11px]">Expected Net Monthly Revenue (₹)</label>
              <input
                type="number"
                value={monthlyEstimate}
                onChange={e => setMonthlyEstimate(e.target.value)}
                className="w-full px-3 py-2 bg-cream border-2 border-ink rounded-lg text-ink focus:outline-none shadow-sticker-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all mt-3"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              <span>{lang === 'kn' ? 'ಯೋಜನೆಗೆ ಉಳಿಸಿ' : 'Save to Farm Plan'}</span>
            </button>
          </div>
        </section>

      </form>

    </div>
  );
};
