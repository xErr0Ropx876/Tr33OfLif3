import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/apiClient';
import { offlineStore, isPendingScanStale, type PendingScanItem } from '../lib/offlineStore';

export const DiagnosisHistoryScreen: React.FC = () => {
  const { diagnosisHistory, pendingScans, refreshOfflineState, setLatestDiagnosis, t } = useApp();
  const navigate = useNavigate();
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [confirmStaleIds, setConfirmStaleIds] = useState<Set<string>>(new Set());

  const handleCancelPending = async (queueId: string) => {
    await offlineStore.cancelPendingScan(queueId);
    await refreshOfflineState();
    setSyncMessage('Cancelled pending scan and deleted local photo blobs.');
  };

  const handleToggleStaleConfirm = (queueId: string) => {
    setConfirmStaleIds(prev => {
      const next = new Set(prev);
      if (next.has(queueId)) next.delete(queueId);
      else next.add(queueId);
      return next;
    });
  };

  const handleSyncQueue = async () => {
    setSyncMessage(null);
    const out = await offlineStore.syncPendingQueue(
      async (item: PendingScanItem) => {
        const endpoint = item.priorDiagnosisId ? '/api/diagnose/follow-up' : '/api/diagnose';
        const body = item.priorDiagnosisId
          ? {
              priorDiagnosisId: item.priorDiagnosisId,
              images: item.images.map(img => ({
                angle: img.angle,
                mimeType: img.mimeType,
                dataBase64: img.dataBase64
              })),
              farmerReportedSymptoms: item.farmerReportedSymptoms
            }
          : {
              images: item.images.map(img => ({
                angle: img.angle,
                mimeType: img.mimeType,
                dataBase64: img.dataBase64
              })),
              crop: item.crop,
              variety: item.variety,
              varietySource: item.varietySource,
              district: item.district,
              acres: item.acres,
              farmerReportedSymptoms: item.farmerReportedSymptoms
            };
        return apiRequest(endpoint, {
          method: 'POST',
          body,
          idempotencyKey: item.idempotencyKey
        });
      },
      { allowStaleQueueIds: confirmStaleIds }
    );
    await refreshOfflineState();
    setSyncMessage(
      `Synced: ${out.synced.length}, Paused (>24h stale): ${out.skippedStale.length}, Failed: ${out.failed.length}`
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono">
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-bold text-xs text-ink">DIAGNOSIS_HISTORY.DB</h1>
            <p className="text-[10px] text-[#666]">Authoritative Cache &amp; Sync Queue</p>
          </div>
        </div>
        <button
          onClick={() => navigate('/scan')}
          className="px-2.5 py-1 bg-hot-coral text-cream border border-ink rounded text-[10px] font-bold"
        >
          + NEW SCAN
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* PENDING SYNC QUEUE */}
        {pendingScans.length > 0 && (
          <section className="border-2 border-ink rounded-xl bg-pastel-butter/40 p-3.5 shadow-sticker space-y-2.5">
            <div className="flex items-center justify-between font-bold">
              <span>PENDING SYNC QUEUE ({pendingScans.length})</span>
              <button
                onClick={handleSyncQueue}
                className="px-2.5 py-1 bg-pastel-mint border border-ink rounded text-[10px] font-bold"
              >
                SYNC READY SCANS
              </button>
            </div>

            {pendingScans.map(item => {
              const stale = isPendingScanStale(item);
              return (
                <div key={item.queueId} className="p-2.5 bg-white border border-ink rounded-lg space-y-1.5 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span>{item.crop.toUpperCase()} • {item.variety}</span>
                    <span className="px-1.5 bg-pastel-pink border border-ink rounded text-[9px]">{item.syncStatus}</span>
                  </div>
                  <div className="text-[10px] text-[#666]">
                    Queued: {new Date(item.queuedAt).toLocaleString()} • {item.images.length} photos ({Math.round(item.totalBytes / 1024)} KB)
                  </div>
                  {item.lastError && <div className="text-[10px] text-hot-coral">Last error: {item.lastError}</div>}
                  {stale && (
                    <div className="p-2 bg-pastel-pink/50 border border-ink rounded text-[10px] space-y-1">
                      <div className="font-bold text-hot-coral">{t('offline_stale_warning')}</div>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmStaleIds.has(item.queueId)}
                          onChange={() => handleToggleStaleConfirm(item.queueId)}
                        />
                        <span>Confirm re-upload of &gt;24h photo</span>
                      </label>
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleCancelPending(item.queueId)}
                      className="flex-1 py-1.5 bg-white border border-ink rounded text-hot-coral font-bold text-[10px]"
                    >
                      Cancel &amp; Delete Photos
                    </button>
                    {stale && (
                      <button
                        onClick={() => {
                          handleCancelPending(item.queueId);
                          navigate('/scan');
                        }}
                        className="flex-1 py-1.5 bg-pastel-mint border border-ink rounded font-bold text-[10px]"
                      >
                        Capture Fresh Photos
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {syncMessage && (
          <div className="p-2.5 bg-pastel-mint border border-ink rounded-lg text-[11px] font-bold">{syncMessage}</div>
        )}

        {/* AUTHORITATIVE HISTORY LIST */}
        <section className="space-y-2.5">
          <div className="font-bold text-ink">RECORDED DIAGNOSES ({diagnosisHistory.length})</div>
          {diagnosisHistory.length === 0 ? (
            <div className="p-4 bg-white border-2 border-ink rounded-xl text-center text-[#666]">
              No synced diagnoses recorded yet.
            </div>
          ) : (
            diagnosisHistory.map(rec => {
              const p = rec.payload;
              return (
                <div
                  key={rec.diagnosisId}
                  onClick={() => {
                    setLatestDiagnosis(p);
                    navigate(`/diagnosis/${rec.diagnosisId}`);
                  }}
                  className="p-3 bg-white border-2 border-ink rounded-xl shadow-sticker-sm cursor-pointer hover:bg-pastel-butter/20 space-y-1"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-headline font-bold text-xs text-ink">
                      {p.diagnosis?.nameEn || p.diagnosticStatus || 'Diagnosis Record'}
                    </span>
                    <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink rounded text-[9px] font-bold">
                      {rec.syncStatus}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#555]">
                    {rec.crop.toUpperCase()} • {rec.variety} • {new Date(rec.createdAt).toLocaleDateString()}
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-[10px] font-bold text-hot-coral">{p.diagnosticStatus}</span>
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        navigate(`/scan?followUpOf=${encodeURIComponent(rec.diagnosisId)}`);
                      }}
                      className="px-2 py-0.5 bg-pastel-lavender border border-ink rounded text-[10px] font-bold"
                    >
                      Follow-Up Scan
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
};
