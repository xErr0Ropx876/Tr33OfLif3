import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { SEED_VARIETIES, type VarietyRecord } from '../../server/src/reference-data';
import { apiRequest } from '../lib/apiClient';

export const VarietySelectionScreen: React.FC = () => {
  const { capture, setCapture } = useApp();
  const navigate = useNavigate();

  const [varieties, setVarieties] = useState<VarietyRecord[]>(SEED_VARIETIES);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('all');
  const [isScanningTag, setIsScanningTag] = useState<boolean>(false);
  const [ocrStatusMsg, setOcrStatusMsg] = useState<string | null>(null);
  const tagInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    apiRequest<{ varieties?: VarietyRecord[] }>('/api/reference/all')
      .then(data => {
        if (Array.isArray(data?.varieties) && data.varieties.length > 0) {
          setVarieties(data.varieties);
        }
      })
      .catch(() => {
        // Fallback to imported static reference catalog cleanly
      });
  }, []);

  const cropTabs = ['all', ...Array.from(new Set(varieties.map(v => v.crop)))];

  const filteredVarieties = varieties.filter(v => {
    const matchesCrop = selectedCropFilter === 'all' || v.crop === selectedCropFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.kannadaName.toLowerCase().includes(q) ||
      v.crop.toLowerCase().includes(q);
    return matchesCrop && matchesQuery;
  });

  const handleSelect = (v: { name: string; crop?: string }, source: 'ai' | 'ocr' | 'registry') => {
    setCapture(prev => ({
      ...prev,
      selectedVariety: v.name,
      selectedCrop: v.crop || prev.selectedCrop,
      varietySource: source
    }));
  };

  const handleTagUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsScanningTag(true);
    setOcrStatusMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        const data = await apiRequest<any>('/api/ocr-seed-tag', {
          method: 'POST',
          body: {
            image: {
              angle: 'seed_tag',
              mimeType: file.type || 'image/jpeg',
              dataBase64: base64.includes(',') ? base64.split(',')[1] : base64
            }
          }
        });
        if (data.varietyName && data.ocrStatus === 'PARSED') {
          setCapture(prev => ({
            ...prev,
            selectedVariety: data.varietyName,
            varietySource: 'ocr',
            seedTagData: data
          }));
          setOcrStatusMsg(
            `Packet Evidence (${data.certificationConfidence}): ${data.varietyName} | Lot: ${data.lotNo || 'N/A'}. ${data.disclaimer}`
          );
        } else {
          setOcrStatusMsg(data?.disclaimer || 'Seed packet OCR unavailable; choose from registry or skip.');
        }
      } catch (err: any) {
        setOcrStatusMsg(err?.message || 'Seed packet OCR failed; select a variety manually or skip.');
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
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-mono font-bold text-xs text-ink">CROP_REGISTRY.SYS</h1>
            <p className="text-[10px] text-[#666] font-mono">{varieties.length} Verified Cultivars</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-pastel-pink border border-ink text-ink font-mono text-[10px] font-bold rounded">
          STEP 2/3
        </span>
      </div>

      {/* CONTENT */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
        <div className="p-3 bg-pastel-mint border-2 border-ink rounded-xl shadow-sticker flex items-start gap-2.5">
          <span className="material-symbols-outlined text-ink text-[22px] mt-0.5">biotech</span>
          <div>
            <div className="font-headline font-bold text-xs text-ink">Why confirm crop &amp; variety?</div>
            <p className="text-[11px] text-ink/90 font-body mt-0.5 leading-snug">
              Cultivar resistance (e.g. Blast, BLB, Red Rot, Wilt) narrows differentials. Visual AI also checks crop morphology independently.
            </p>
          </div>
        </div>

        {/* SYMPTOMS & CROP CONTEXT */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker space-y-2">
          <div className="text-[11px] font-bold">OBSERVED SYMPTOMS / GROWTH STAGE (OPTIONAL)</div>
          <input
            type="text"
            value={capture.farmerReportedSymptoms || ''}
            onChange={e => setCapture(prev => ({ ...prev, farmerReportedSymptoms: e.target.value }))}
            placeholder="e.g. spindle diamond spots, yellow halo, curled shoot..."
            className="w-full px-3 py-1.5 text-xs font-mono border border-ink rounded-lg bg-cream"
          />
          <input
            type="text"
            value={capture.growthStage || ''}
            onChange={e => setCapture(prev => ({ ...prev, growthStage: e.target.value }))}
            placeholder="Growth stage (e.g. Tillering, Flowering, Fruit set)"
            className="w-full px-3 py-1.5 text-xs font-mono border border-ink rounded-lg bg-cream"
          />
        </section>

        {/* LAYER 2: SEED PACKET OCR */}
        <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 p-3.5 shadow-sticker space-y-2">
          <div className="text-[11px] font-bold flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-lavender border border-ink"></span>
            SEED TAG OR BILL SCAN (PACKET EVIDENCE ONLY)
          </div>

          <input ref={tagInputRef} type="file" accept="image/*" className="hidden" onChange={handleTagUpload} />

          <button
            onClick={() => tagInputRef.current?.click()}
            disabled={isScanningTag}
            className="w-full py-2.5 px-3 bg-white border-2 border-dashed border-ink rounded-lg flex items-center justify-center gap-2 font-mono text-xs font-bold text-ink hover:bg-pastel-lavender/40"
          >
            <span className="material-symbols-outlined text-[18px]">document_scanner</span>
            <span>{isScanningTag ? 'READING SEED PACKET...' : 'SCAN SEED PACKET BARCODE / BILL'}</span>
          </button>

          {ocrStatusMsg && (
            <div className="p-2 bg-white border border-ink rounded text-[10px] text-ink">{ocrStatusMsg}</div>
          )}
        </section>

        {/* LAYER 3: 50+ KARNATAKA VARIETIES */}
        <section className="border-2 border-ink rounded-xl bg-white p-3.5 shadow-sticker">
          <div className="text-[11px] font-bold mb-2 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-peach border border-ink"></span>
            KARNATAKA VARIETY REGISTRY ({varieties.length} CULTIVARS)
          </div>

          <div className="relative mb-2.5">
            <span className="material-symbols-outlined absolute left-2.5 top-2 text-gray-500 text-[18px]">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search IR-64, Byadgi, Arka Rakshak, Alphonso..."
              className="w-full pl-9 pr-3 py-1.5 text-xs font-mono border-2 border-ink rounded-lg bg-cream focus:outline-none"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-2 text-[10px]">
            {cropTabs.map(crop => (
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

          <div className="space-y-1.5 mt-2 max-h-52 overflow-y-auto">
            {filteredVarieties.map(v => {
              const isSelected = capture.selectedVariety === v.name;
              return (
                <div
                  key={v.id}
                  onClick={() => handleSelect(v, 'registry')}
                  className={`p-2 border rounded-lg flex items-center justify-between cursor-pointer ${
                    isSelected ? 'bg-pastel-mint border-2 border-ink font-bold' : 'bg-cream border-ink/30 hover:bg-pastel-butter/30'
                  }`}
                >
                  <div>
                    <div className="font-headline font-bold text-xs text-ink">
                      {v.name} <span className="text-[10px] uppercase text-[#555]">({v.crop})</span>
                    </div>
                    <div className="text-[10px] text-[#666] font-mono">
                      {v.kannadaName} • {v.durationDays}d • {v.notes || `Blast: ${v.blastResistance}`}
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

      {/* FOOTER */}
      <div className="p-3 bg-cream border-t-2 border-ink space-y-1.5">
        <button
          onClick={() => navigate('/analysing')}
          className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker"
        >
          <span>Confirm {capture.selectedVariety} &amp; Run Diagnosis</span>
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
        </button>

        <button
          onClick={() => {
            setCapture(prev => ({
              ...prev,
              selectedVariety: 'Unknown',
              varietySource: 'skipped'
            }));
            navigate('/analysing');
          }}
          className="w-full py-2 bg-pastel-butter text-ink border border-ink rounded-lg font-mono text-[11px] text-center"
        >
          Skip Variety (Run Unbiased Visual Diagnosis)
        </button>
      </div>
    </div>
  );
};
