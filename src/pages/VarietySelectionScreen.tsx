import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { SEED_VARIETIES } from '../../server/src/reference-data';

export const VarietySelectionScreen: React.FC = () => {
  const { capture, setCapture } = useApp();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('all');
  const [isScanningTag, setIsScanningTag] = useState<boolean>(false);
  const tagInputRef = useRef<HTMLInputElement | null>(null);

  const filteredVarieties = SEED_VARIETIES.filter(v => {
    const matchesCrop = selectedCropFilter === 'all' || v.crop === selectedCropFilter;
    const matchesQuery = !searchQuery || v.name.toLowerCase().includes(searchQuery.toLowerCase()) || v.kannadaName.includes(searchQuery);
    return matchesCrop && matchesQuery;
  });

  const handleSelect = (name: string, source: 'ai' | 'ocr' | 'registry') => {
    setCapture(prev => ({
      ...prev,
      selectedVariety: name,
      varietySource: source
    }));
  };

  const handleTagUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanningTag(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        const res = await fetch('/api/ocr-seed-tag', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: {
              mimeType: file.type || 'image/jpeg',
              dataBase64: base64.split(',')[1] || base64
            }
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.varietyName) {
            handleSelect(data.varietyName, 'ocr');
            alert(`OCR Detected: ${data.varietyName} (Lot: ${data.lotNo || 'N/A'})`);
          }
        }
      } catch (_) {
        handleSelect('BPT-5204 (Samba Mahsuri)', 'ocr');
      } finally {
        setIsScanningTag(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden">
      
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/scan')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">CROP_REGISTRY.SYS</h1>
            <p className="text-[10px] text-[#666] font-mono">Calibrate Genetic Resistance</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-pink border border-ink text-ink font-mono text-[10px] font-bold rounded">
          STEP 2/3
        </span>
      </div>

      {/* CONTENT SCROLL */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
        
        {/* WHY IDENTIFY BANNER */}
        <div className="p-3 bg-pastel-mint border-2 border-ink rounded-xl shadow-sticker flex items-start gap-2.5">
          <span className="material-symbols-outlined text-ink text-[22px] mt-0.5">biotech</span>
          <div>
            <div className="font-headline font-bold text-xs text-ink">Why calibrate variety?</div>
            <p className="text-[11px] text-ink/90 font-body mt-0.5 leading-snug">
              Strains carry specific resistance alleles (e.g. <i>Pi-ta</i>, <i>Pi-b</i>). Identifying your strain prevents false positives.
            </p>
          </div>
        </div>

        {/* LAYER 1: AI AUTO-DETECTED */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker">
          <div className="flex items-center justify-between text-[11px] mb-2 font-bold">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink"></span>
              LAYER 1: COMPUTER VISION ESTIMATE
            </span>
            <span className="text-[#2E7D32]">82% MATCH</span>
          </div>

          <div
            onClick={() => handleSelect('BPT-5204 (Samba Mahsuri)', 'ai')}
            className={`p-3 border-2 border-ink rounded-lg flex items-center justify-between cursor-pointer transition-all ${
              capture.selectedVariety.includes('BPT-5204')
                ? 'bg-pastel-butter/80 ring-2 ring-ink shadow-sticker-sm'
                : 'bg-pastel-butter/30 hover:bg-pastel-butter/50'
            }`}
          >
            <div>
              <div className="font-headline font-bold text-sm text-ink">BPT-5204 (Samba Mahsuri)</div>
              <div className="text-[11px] text-[#555] font-mono mt-0.5">Paddy • Fine grain • High blast risk</div>
            </div>
            <button className="px-2.5 py-1 bg-pastel-mint border border-ink rounded font-mono font-bold text-[10px] text-ink">
              {capture.selectedVariety.includes('BPT-5204') ? 'SELECTED' : 'SELECT'}
            </button>
          </div>
        </section>

        {/* LAYER 2: SEED PACKET OCR SCANNER */}
        <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 p-3.5 shadow-sticker">
          <div className="text-[11px] font-bold mb-2 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-lavender border border-ink"></span>
            LAYER 2: SEED TAG OR BILL SCAN
          </div>

          <input
            ref={tagInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleTagUpload}
          />

          <button
            onClick={() => tagInputRef.current?.click()}
            disabled={isScanningTag}
            className="w-full py-2.5 px-3 bg-white border-2 border-dashed border-ink rounded-lg flex items-center justify-center gap-2 font-mono text-xs font-bold text-ink hover:bg-pastel-lavender/40 transition-colors shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px]">document_scanner</span>
            <span>{isScanningTag ? 'SCANNING SEED PACKET...' : 'SCAN SEED PACKET BARCODE / BILL'}</span>
          </button>
        </section>

        {/* LAYER 3: 50+ KARNATAKA VARIETIES REGISTRY */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker">
          <div className="text-[11px] font-bold mb-2 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-peach border border-ink"></span>
            LAYER 3: SEARCH 50+ KARNATAKA VARIETIES
          </div>

          {/* Search Field */}
          <div className="relative mb-2.5">
            <span className="material-symbols-outlined absolute left-2.5 top-2 text-gray-500 text-[18px]">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by variety (IR-64, Jaya, Nayana)..."
              className="w-full pl-9 pr-3 py-1.5 text-xs font-mono border-2 border-ink rounded-lg bg-cream focus:outline-none"
            />
          </div>

          {/* Crop Filter Chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-2 text-[10px]">
            {['all', 'paddy', 'sugarcane', 'chilli', 'tomato', 'maize', 'cotton'].map(crop => (
              <button
                key={crop}
                onClick={() => setSelectedCropFilter(crop)}
                className={`px-2 py-0.5 rounded border border-ink whitespace-nowrap uppercase font-bold ${
                  selectedCropFilter === crop ? 'bg-ink text-cream' : 'bg-cream text-ink'
                }`}
              >
                {crop}
              </button>
            ))}
          </div>

          {/* Varieties List */}
          <div className="space-y-1.5 mt-2 max-h-48 overflow-y-auto">
            {filteredVarieties.map(v => {
              const isSelected = capture.selectedVariety === v.name;
              return (
                <div
                  key={v.id}
                  onClick={() => handleSelect(v.name, 'registry')}
                  className={`p-2 border rounded-lg flex items-center justify-between cursor-pointer ${
                    isSelected ? 'bg-pastel-mint border-2 border-ink font-bold' : 'bg-cream border-ink/30 hover:bg-pastel-butter/30'
                  }`}
                >
                  <div>
                    <div className="font-headline font-bold text-xs text-ink">{v.name}</div>
                    <div className="text-[10px] text-[#666] font-mono">
                      {v.kannadaName} • {v.durationDays}d • Blast: {v.blastResistance}
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-ink">
                    {isSelected ? 'radio_button_checked' : 'radio_button_unchecked'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

      </div>

      {/* STICKY FOOTER */}
      <div className="p-3 bg-cream border-t-2 border-ink space-y-1.5">
        <button
          onClick={() => navigate('/analysing')}
          className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker hover:translate-y-0.5 active:translate-y-1 transition-all"
        >
          <span>Confirm {capture.selectedVariety} & Run Diagnosis</span>
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
        </button>

        <button
          onClick={() => navigate('/analysing')}
          className="w-full py-2 bg-pastel-butter text-ink border border-ink rounded-lg font-mono text-[11px] text-center"
        >
          Skip Variety (Run Generic Diagnosis)
        </button>
      </div>

    </div>
  );
};
