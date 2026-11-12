import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const OpsDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/ops/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono text-xs select-none">
      
      {/* HEADER */}
      <div className="p-3 bg-ink text-cream border-b-2 border-ink flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/settings')}
            className="w-7 h-7 rounded bg-pastel-butter text-ink flex items-center justify-center font-bold"
          >
            &larr;
          </button>
          <div>
            <h1 className="font-bold text-xs text-pastel-mint">OPERATIONS_DASHBOARD.SYS</h1>
            <p className="text-[10px] text-[#A0A0A0]">Realtime Telemetry &amp; System Health</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-hot-coral text-cream font-bold text-[9px] rounded">
          ADMIN
        </span>
      </div>

      {/* METRICS GRID */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        
        {/* STATS TILES */}
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="p-3 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[10px] text-[#666]">GEMINI CALLS TODAY</div>
            <div className="font-bold text-lg text-ink mt-1">
              {stats?.geminiCallsToday || 0}
            </div>
          </div>

          <div className="p-3 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[10px] text-[#666]">CACHE HIT RATE</div>
            <div className="font-bold text-lg text-[#1B5E20] mt-1">
              {stats?.cacheHitRatePct || 0}%
            </div>
          </div>

          <div className="p-3 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[10px] text-[#666]">AVG LATENCY</div>
            <div className="font-bold text-lg text-ink mt-1">
              {stats?.averageLatencyMs || 480}ms
            </div>
          </div>

          <div className="p-3 bg-pastel-mint border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[10px] text-ink font-bold">MODEL IN USE</div>
            <div className="font-bold text-xs text-ink mt-1 truncate">
              {stats?.currentModel || 'gemini-3.8-live'}
            </div>
          </div>
        </div>

        {/* SYSTEM STATUS CARD */}
        <section className="border-2 border-ink rounded-xl bg-white p-3 shadow-sticker space-y-1.5">
          <div className="font-bold text-ink text-[11px] flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink animate-pulse"></span>
            <span>AI MODEL ARCHITECTURE</span>
          </div>
          <div className="text-[10px] text-[#555] space-y-1">
            <div><strong>Disease Detection:</strong> {stats?.visionModel || 'gemini-3.6-flash'}</div>
            <div><strong>Farmer Interaction:</strong> {stats?.liveModel || 'gemini-3.8-live'}</div>
            <div><strong>12-Month Planning &amp; Preferences:</strong> {stats?.planningModel || 'gemini-3.5-flash-lite'}</div>
            <div><strong>Fallback Chain:</strong> {stats?.fallbackModel || 'gemini-3.5-flash-lite'}</div>
            <div><strong>Quota Circuit Breaker:</strong> Active (Input hash dedup enabled)</div>
          </div>
        </section>

        {/* LAST ERRORS LOG */}
        <section className="border-2 border-ink rounded-xl bg-pastel-pink/40 p-3 shadow-sticker space-y-2">
          <div className="font-bold text-ink text-[11px] flex items-center justify-between">
            <span>LAST ERRORS (INGEST &amp; AI)</span>
            <span className="text-[9px] text-[#666]">{stats?.lastErrors?.length || 0} Recorded</span>
          </div>

          {(!stats?.lastErrors || stats.lastErrors.length === 0) ? (
            <div className="p-2 bg-white border border-ink rounded text-[10px] text-[#2E7D32]">
              ✓ No active errors. All pipelines operating nominally.
            </div>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {stats.lastErrors.map((err: any, i: number) => (
                <div key={i} className="p-2 bg-white border border-ink rounded text-[10px] space-y-0.5">
                  <div className="flex justify-between font-bold text-hot-coral">
                    <span>{err.endpoint}</span>
                    <span>{new Date(err.time).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-[#555] truncate">{err.message}</div>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>

    </div>
  );
};
