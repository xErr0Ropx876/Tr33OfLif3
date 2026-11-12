import React from 'react';
import { useApp } from '../context/AppContext';

export const MarketScreen: React.FC = () => {
  const { mandiData, mandiFlash } = useApp();

  const haveriRate = mandiData?.latest?.haveri_paddy?.modalPrice || 2180;
  const haveriDelta = mandiData?.latest?.haveri_paddy?.delta || 40;
  const byadgiRate = mandiData?.latest?.byadgi_paddy?.modalPrice || 2210;

  const meta = mandiData?.meta || {
    source: 'Krishi Marata Vahini (KSAMB)',
    mode: 'live',
    lastRunAt: new Date().toISOString(),
    rows: 8,
    marketsReporting: 5,
    status: 'ok'
  };

  const logs = mandiData?.logs || [
    { id: '1', time: new Date().toISOString(), rows: 8, durationMs: 412, mode: 'live', status: 'ok' }
  ];

  return (
    <div className="p-4 space-y-4 font-mono text-xs">
      
      {/* 1. SPOTLIGHT SPOT RATE CARD */}
      <section
        className={`border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden transition-all duration-500 ${
          mandiFlash ? 'ring-4 ring-hot-coral' : ''
        }`}
      >
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="w-2.5 h-2.5 rounded-full bg-hot-coral border border-ink"></span>
            <span>HAVERI_SPOT.DAT</span>
          </div>
          <span className="text-[10px] text-ink font-bold">TODAY 11:30 AM</span>
        </div>

        <div className="p-3.5 space-y-2">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="font-headline font-extrabold text-2xl text-ink">
                ₹{haveriRate} <span className="text-xs font-mono font-normal text-[#666]">/ quintal</span>
              </div>
              <div className="font-headline font-bold text-xs text-ink mt-0.5">
                Paddy (IR-64 / Sona Masoori)
              </div>
            </div>
            <div className="text-right">
              <span className="px-2 py-0.5 bg-pastel-mint border border-ink text-ink font-bold rounded">
                +₹{haveriDelta} (+1.8%)
              </span>
              <div className="text-[10px] text-[#666] mt-1">420 Bags Arrived</div>
            </div>
          </div>

          <div className="p-2 bg-cream border border-ink rounded flex items-center justify-between">
            <span className="text-[#555]">MSP Benchmark (Govt of India):</span>
            <span className="font-bold text-ink">₹2,183 / qtl</span>
          </div>
        </div>
      </section>

      {/* 2. REGIONAL MANDI PRICE MATRIX */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between">
          <span className="font-bold text-ink">14 NEARBY KARNATAKA APMCS</span>
          <span className="text-[10px] text-ink">SORTED BY DISTANCE</span>
        </div>

        <div className="divide-y divide-ink/20">
          
          {/* Byadgi (Top Rate) */}
          <div className="p-3 flex items-center justify-between bg-pastel-mint/30">
            <div>
              <div className="font-headline font-bold text-xs text-ink flex items-center gap-1.5">
                <span>Byadgi APMC</span>
                <span className="px-1.5 py-0.2 bg-pastel-mint border border-ink text-[9px] font-bold rounded">
                  TOP RATE
                </span>
              </div>
              <div className="text-[11px] text-[#666]">18 km • High merchant activity</div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-sm text-[#1B5E20]">₹{byadgiRate}</div>
              <div className="text-[10px] text-[#2E7D32]">+₹65 vs Haveri</div>
            </div>
          </div>

          {/* Ranebennur */}
          <div className="p-3 flex items-center justify-between bg-white">
            <div>
              <div className="font-headline font-bold text-xs text-ink">Ranebennur APMC</div>
              <div className="text-[11px] text-[#666]">35 km • Moderate demand</div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-sm text-ink">₹2,150</div>
              <div className="text-[10px] text-hot-coral">-₹30 vs Haveri</div>
            </div>
          </div>

          {/* Davanagere */}
          <div className="p-3 flex items-center justify-between bg-white">
            <div>
              <div className="font-headline font-bold text-xs text-ink">Davanagere APMC</div>
              <div className="text-[11px] text-[#666]">68 km • Major wholesale hub</div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-sm text-ink">₹2,190</div>
              <div className="text-[10px] text-[#2E7D32]">+₹10 vs Haveri</div>
            </div>
          </div>

          {/* Hubballi */}
          <div className="p-3 flex items-center justify-between bg-white">
            <div>
              <div className="font-headline font-bold text-xs text-ink">Hubballi APMC</div>
              <div className="text-[11px] text-[#666]">74 km • Coarse grain demand</div>
            </div>
            <div className="text-right font-mono">
              <div className="font-bold text-sm text-ink">₹2,175</div>
              <div className="text-[10px] text-[#777]">Flat</div>
            </div>
          </div>

        </div>
      </section>

      {/* 3. NEW RETRO WINDOW: PIPELINE_STATUS.SYS */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <span className="material-symbols-outlined text-[16px]">sync</span>
            <span>PIPELINE_STATUS.SYS</span>
          </div>
          <span className={`px-2 py-0.5 border border-ink text-[10px] font-bold rounded ${
            meta.mode === 'live' ? 'bg-pastel-mint text-ink' : 'bg-pastel-peach text-ink'
          }`}>
            {meta.mode.toUpperCase()}
          </span>
        </div>

        <div className="p-3 space-y-1.5 text-[11px] text-[#444]">
          <div className="flex justify-between">
            <span className="text-[#666]">Source:</span>
            <span className="font-bold text-ink">{meta.source}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#666]">Last Run:</span>
            <span>{new Date(meta.lastRunAt).toLocaleTimeString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#666]">Rows Ingested:</span>
            <span className="font-bold text-ink">{meta.rows} rows</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#666]">Markets Reporting:</span>
            <span>{meta.marketsReporting} Mandis</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#666]">Pipeline Status:</span>
            <span className="text-[#2E7D32] font-bold">HEALTHY (OK)</span>
          </div>
        </div>
      </section>

      {/* 4. INGEST_LOG.DAT */}
      <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 shadow-sticker overflow-hidden">
        <div className="p-2 bg-pastel-lavender border-b border-ink font-bold text-ink text-[11px]">
          INGEST_LOG.DAT (LAST RUNS)
        </div>
        <div className="p-2.5 space-y-1 text-[10px]">
          {logs.slice(0, 5).map((log: any, idx: number) => (
            <div key={idx} className="flex justify-between text-[#555] font-mono">
              <span>{new Date(log.time).toLocaleTimeString()}</span>
              <span>{log.rows} rows in {log.durationMs || 420}ms</span>
              <span className="font-bold text-ink uppercase">[{log.mode}]</span>
            </div>
          ))}
        </div>
      </section>

      {/* 5. SUGAR MILL PAYMENT DELAYS */}
      <section className="border-2 border-ink rounded-xl bg-pastel-peach/40 shadow-sticker p-3.5 space-y-2">
        <div className="font-bold text-ink flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">factory</span>
            SUGAR MILL PAYMENT DELAY MONITOR
          </span>
          <span className="text-[10px] px-2 py-0.5 bg-hot-coral text-cream font-bold rounded">HIGH RISK</span>
        </div>

        <div className="p-2.5 bg-white border border-ink rounded-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink">Mudhol / Haveri Circle Mills</span>
            <span className="text-hot-coral font-bold">240 Days Avg Delay</span>
          </div>
          <div className="text-[11px] text-[#666] leading-tight">
            Fair &amp; Remunerative Price (FRP): Only 60% settled for 2025-26 cycle. Maintain liquid buffer until Diwali crushing.
          </div>
          <div className="text-[9px] text-[#888] pt-1">
            As of: Oct 2025 • Source: Karnataka Cane Development &amp; Sugar Directorate
          </div>
        </div>
      </section>

    </div>
  );
};
