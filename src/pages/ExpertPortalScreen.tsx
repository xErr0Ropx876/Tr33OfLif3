import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/apiClient';

export const ExpertPortalScreen: React.FC = () => {
  const navigate = useNavigate();
  const [cases, setCases] = useState<any[]>([]);
  const [counts, setCounts] = useState<{ totalInQueue: number; verifiedCount: number; cluster: string }>({
    totalInQueue: 0,
    verifiedCount: 0,
    cluster: 'HAVERI'
  });
  const [notesByCase, setNotesByCase] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCases = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<any>('/api/expert/cases', {
        roleHeaderOverride: 'expert'
      });
      setCases(Array.isArray(data.cases) ? data.cases : []);
      setCounts({
        totalInQueue: data.totalInQueue ?? 0,
        verifiedCount: data.verifiedCount ?? 0,
        cluster: data.cluster || 'HAVERI'
      });
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to load expert queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const submitVerdict = async (caseItem: any, verdict: 'CONFIRM' | 'CORRECT' | 'REJECT') => {
    const notes = (notesByCase[caseItem.id] || '').trim() || `UAS Reviewer action: ${verdict}`;
    setStatusMsg(null);
    try {
      await apiRequest('/api/expert/verdict', {
        method: 'POST',
        roleHeaderOverride: 'expert',
        body: {
          caseId: caseItem.id,
          verdict,
          verdictDiseaseName: caseItem.preliminaryDiagnosis,
          notes
        }
      });
      setStatusMsg(`Recorded ${verdict} verdict for ${caseItem.id}. Audit entry created.`);
      await loadCases();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Verdict submission requires EXPERT_REVIEW role permission.');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono select-none">
      <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-white border border-ink flex items-center justify-center text-ink"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-bold text-xs text-ink">AGRONOMIST_PORTAL.EXE</h1>
            <p className="text-[10px] text-[#666]">UAS Dharwad Extension Review (EXPERT_REVIEW)</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-ink text-cream text-[10px] font-bold rounded">REVIEWER</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">IN QUEUE</div>
            <div className="font-bold text-sm text-hot-coral mt-0.5">{counts.totalInQueue}</div>
          </div>
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">VERIFIED</div>
            <div className="font-bold text-sm text-[#1B5E20] mt-0.5">{counts.verifiedCount}</div>
          </div>
          <div className="p-2 bg-white border-2 border-ink rounded-lg shadow-sticker-sm">
            <div className="text-[9px] text-[#666]">CLUSTER</div>
            <div className="font-bold text-sm text-ink mt-0.5">{counts.cluster}</div>
          </div>
        </div>

        {statusMsg && (
          <div className="p-2.5 bg-pastel-mint border border-ink rounded-lg font-bold text-[11px]">{statusMsg}</div>
        )}

        {loading ? (
          <div className="p-4 bg-white border-2 border-ink rounded-xl text-center">Loading specialist queue...</div>
        ) : cases.length === 0 ? (
          <div className="p-4 bg-white border-2 border-ink rounded-xl text-center">No cases currently in queue.</div>
        ) : (
          cases.map(item => (
            <section key={item.id} className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
              <div className="p-2.5 bg-pastel-pink border-b-2 border-ink flex items-center justify-between">
                <span className="font-bold text-ink">CASE #{item.id}</span>
                <span className="px-2 py-0.5 bg-white border border-ink text-ink text-[9px] font-bold rounded uppercase">
                  {item.status} • {item.urgency}
                </span>
              </div>

              <div className="p-3.5 space-y-2.5">
                <div>
                  <div className="font-headline font-bold text-xs text-ink">{item.farmerName || 'Registered Farmer'}</div>
                  <div className="text-[10px] text-[#555]">
                    {item.district} • {item.acres} Acres • {item.crop} ({item.variety})
                  </div>
                </div>

                <div className="p-2.5 bg-cream border border-ink rounded-lg space-y-1">
                  <div className="flex justify-between font-bold text-[11px]">
                    <span>AI Preliminary Signal:</span>
                    <span>{Math.round((item.confidence || 0) * 100)}% AI-Estimated</span>
                  </div>
                  <div className="font-headline font-bold text-xs text-hot-coral">{item.preliminaryDiagnosis}</div>
                  <div className="text-[10px] text-[#555]">Proposed Rx: {item.proposedRx}</div>
                </div>

                <input
                  type="text"
                  value={notesByCase[item.id] || ''}
                  onChange={e => setNotesByCase(prev => ({ ...prev, [item.id]: e.target.value }))}
                  placeholder="Enter UAS clinical verification notes..."
                  className="w-full px-2.5 py-1.5 bg-cream border border-ink rounded text-[11px]"
                />

                <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] font-bold">
                  <button
                    onClick={() => submitVerdict(item, 'CONFIRM')}
                    className="py-2 bg-pastel-mint border border-ink rounded text-ink"
                  >
                    CONFIRM
                  </button>
                  <button
                    onClick={() => submitVerdict(item, 'CORRECT')}
                    className="py-2 bg-pastel-butter border border-ink rounded text-ink"
                  >
                    CORRECT
                  </button>
                  <button
                    onClick={() => submitVerdict(item, 'REJECT')}
                    className="py-2 bg-white border border-ink rounded text-hot-coral"
                  >
                    REJECT
                  </button>
                </div>
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
};
