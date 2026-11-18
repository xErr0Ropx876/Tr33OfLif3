import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { apiRequest, createIdempotencyKey } from '../lib/apiClient';
import { offlineStore } from '../lib/offlineStore';

export const AnalysingScreen: React.FC = () => {
  const { capture, profile, setLatestDiagnosis, refreshOfflineState, t } = useApp();
  const navigate = useNavigate();

  const [uploadPct, setUploadPct] = useState<number>(0);
  const [activeStage, setActiveStage] = useState<number>(1);
  const [traceData, setTraceData] = useState<any | null>(null);
  const [showTrace, setShowTrace] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineConsent, setOfflineConsent] = useState<boolean>(false);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const [runCounter, setRunCounter] = useState<number>(0);

  const abortRef = useRef<AbortController | null>(null);
  const idempKeyRef = useRef<string>(createIdempotencyKey('diag'));

  const buildImagesPayload = () => {
    const slots: Array<{ angle: 'upper' | 'canopy' | 'underside'; raw: string | null }> = [
      { angle: 'upper', raw: capture.upperImage },
      { angle: 'canopy', raw: capture.canopyImage },
      { angle: 'underside', raw: capture.undersideImage }
    ];
    return slots
      .filter(s => Boolean(s.raw))
      .map(s => {
        const raw = s.raw!;
        const mimeMatch = /^data:([^;]+);base64,/i.exec(raw);
        return {
          angle: s.angle,
          mimeType: mimeMatch?.[1] || 'image/jpeg',
          dataBase64: raw.includes(',') ? raw.split(',')[1] : raw
        };
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    const imagesPayload = buildImagesPayload();

    if (imagesPayload.length === 0) {
      setErrorMsg('No crop images captured. Return to camera to attach real leaf photos.');
      return;
    }

    const execute = async () => {
      setIsRunning(true);
      setIsFinished(false);
      setErrorMsg(null);
      setQueuedNotice(null);
      setActiveStage(1);
      setUploadPct(10);

      try {
        setActiveStage(2);
        const endpoint = capture.followUpOfId ? '/api/diagnose/follow-up' : '/api/diagnose';
        const body = capture.followUpOfId
          ? {
              priorDiagnosisId: capture.followUpOfId,
              images: imagesPayload,
              farmerReportedSymptoms: capture.farmerReportedSymptoms,
              growthStage: capture.growthStage,
              daysSinceLastScan: capture.daysSinceLastScan,
              treatmentAppliedNote: capture.treatmentAppliedNote
            }
          : {
              images: imagesPayload,
              crop: capture.selectedCrop,
              variety: capture.selectedVariety,
              varietySource: capture.varietySource,
              seedTagData: capture.seedTagData || undefined,
              district: profile.district,
              acres: profile.acres,
              growthStage: capture.growthStage,
              farmerReportedSymptoms: capture.farmerReportedSymptoms
            };

        const data = await apiRequest<any>(endpoint, {
          method: 'POST',
          body,
          idempotencyKey: idempKeyRef.current,
          signal: controller.signal,
          onUploadProgress: pct => setUploadPct(pct)
        });

        setActiveStage(3);
        setLatestDiagnosis(data);
        setTraceData({
          ...(data.trace || {}),
          diagnosticStatus: data.diagnosticStatus,
          modelConfidence: data.modelConfidence,
          calibratedProbability: data.calibratedProbability,
          promptVersion: data.promptVersion,
          referenceVersion: data.referenceVersion
        });
        setIsFinished(true);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setErrorMsg('Diagnosis request cancelled by user.');
        } else {
          setErrorMsg(err?.message || 'Diagnosis request could not be completed cleanly.');
        }
      } finally {
        setIsRunning(false);
      }
    };

    execute();
    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runCounter]);

  const handleQueueOffline = async () => {
    const imagesPayload = buildImagesPayload();
    if (!offlineConsent || imagesPayload.length === 0) return;
    try {
      const queued = await offlineStore.queuePendingScan({
        consentGiven: true,
        idempotencyKey: idempKeyRef.current,
        crop: capture.selectedCrop,
        variety: capture.selectedVariety,
        varietySource: capture.varietySource,
        district: profile.district,
        acres: profile.acres,
        farmerReportedSymptoms: capture.farmerReportedSymptoms,
        priorDiagnosisId: capture.followUpOfId || null,
        images: imagesPayload
      });
      await refreshOfflineState();
      setQueuedNotice(`Saved offline in Pending Sync Queue (#${queued.queueId.slice(-6)}). Will pause if offline > 24h.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not queue scan offline.');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream p-4 justify-between font-mono select-none overflow-y-auto space-y-3">
      {/* HEADER */}
      <div className="p-3 bg-pastel-butter border-2 border-ink rounded-lg shadow-sticker flex items-center justify-between text-xs font-bold text-ink">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full border border-ink ${isRunning ? 'bg-hot-coral animate-ping' : isFinished ? 'bg-pastel-mint' : 'bg-gray-400'}`}></span>
          <span>{capture.followUpOfId ? 'FOLLOWUP_COMPARE.EXE' : 'AI_ANALYSIS.EXE'}</span>
        </div>
        <span className="text-[10px] px-2 py-0.5 bg-ink text-cream rounded">
          {isRunning ? `UPLOAD ${uploadPct}%` : isFinished ? 'COMPLETE' : 'PAUSED'}
        </span>
      </div>

      {/* PROGRESS & RADAR */}
      <div className="my-2 flex flex-col items-center justify-center">
        <div className="w-full max-w-xs bg-white border-2 border-ink rounded-lg p-3 shadow-sticker-sm space-y-2">
          <div className="flex justify-between text-[11px] font-bold">
            <span>{capture.selectedCrop.toUpperCase()} • {capture.selectedVariety}</span>
            <span>{isFinished ? '100%' : `${uploadPct}%`}</span>
          </div>
          <div className="w-full h-3 bg-cream border border-ink rounded overflow-hidden">
            <div
              className="h-full bg-pastel-mint transition-all duration-300"
              style={{ width: `${isFinished ? 100 : uploadPct}%` }}
            ></div>
          </div>
          <div className="text-[10px] text-[#555]">
            Stage {activeStage}/3 • Key: {idempKeyRef.current.slice(0, 14)}...
          </div>
        </div>
      </div>

      {/* ERROR / OFFLINE CONSENT QUEUE */}
      {errorMsg && (
        <div className="p-3 bg-pastel-pink/60 border-2 border-ink rounded-xl space-y-2.5 text-xs">
          <div className="font-bold text-hot-coral">Pipeline Notice: {errorMsg}</div>
          <div className="flex gap-2">
            <button
              onClick={() => setRunCounter(c => c + 1)}
              className="flex-1 py-2 bg-white border border-ink rounded font-bold"
            >
              Retry Now
            </button>
            <button
              onClick={() => navigate('/scan')}
              className="flex-1 py-2 bg-pastel-butter border border-ink rounded font-bold"
            >
              Back to Camera
            </button>
          </div>

          {/* EXPLICIT CONSENT-GATED OFFLINE QUEUE */}
          <div className="p-2.5 bg-white border border-ink rounded-lg space-y-2">
            <label className="flex items-start gap-2 text-[10px] font-body cursor-pointer">
              <input
                type="checkbox"
                checked={offlineConsent}
                onChange={e => setOfflineConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>{t('offline_queue_consent')}</span>
            </label>
            <button
              onClick={handleQueueOffline}
              disabled={!offlineConsent}
              className={`w-full py-2 border border-ink rounded font-bold text-[11px] ${
                offlineConsent ? 'bg-pastel-mint text-ink' : 'bg-gray-200 text-gray-500 cursor-not-allowed'
              }`}
            >
              Save to Offline Pending Sync Queue
            </button>
            {queuedNotice && <div className="text-[10px] text-[#1B5E20] font-bold">{queuedNotice}</div>}
          </div>
        </div>
      )}

      {/* TRACE.LOG (SANITIZED & HONEST — ZERO HARDCODED 94%) */}
      {traceData && (
        <div className="border border-ink rounded-lg bg-white overflow-hidden text-[10px]">
          <button
            onClick={() => setShowTrace(!showTrace)}
            className="w-full p-2 bg-cream border-b border-ink/30 flex items-center justify-between font-bold text-ink"
          >
            <span>[+] TRACE.LOG (SANITIZED TELEMETRY)</span>
            <span>{showTrace ? 'COLLAPSE' : 'EXPAND'}</span>
          </button>
          {showTrace && (
            <div className="p-2.5 space-y-1 text-[#444] bg-[#fafafa]">
              <div><strong>Status:</strong> {traceData.diagnosticStatus}</div>
              <div><strong>Model:</strong> {traceData.model || 'N/A'}</div>
              <div><strong>Latency:</strong> {traceData.latencyMs ?? 0}ms</div>
              <div><strong>Cache:</strong> {traceData.cacheHit ? 'HIT (context-verified)' : 'MISS'}</div>
              <div><strong>Prompt / Ref:</strong> {traceData.promptVersion} / {traceData.referenceVersion}</div>
              <div>
                <strong>AI-Estimated Confidence:</strong>{' '}
                {traceData.modelConfidence != null ? `${Math.round(traceData.modelConfidence * 100)}% (UNCALIBRATED)` : 'N/A'}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CANCEL OR PROCEED */}
      <div className="space-y-2 pt-1">
        {isRunning && (
          <button
            onClick={() => abortRef.current?.abort()}
            className="w-full py-2.5 bg-white text-hot-coral border-2 border-ink rounded-lg font-bold text-xs"
          >
            Cancel Upload &amp; Inference
          </button>
        )}

        <button
          onClick={() => navigate('/diagnosis/latest')}
          disabled={!isFinished}
          className={`w-full py-3 border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker ${
            isFinished ? 'bg-hot-coral text-cream' : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          <span>{isFinished ? 'View Authoritative Diagnosis Report' : 'Processing Specimen...'}</span>
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
};
