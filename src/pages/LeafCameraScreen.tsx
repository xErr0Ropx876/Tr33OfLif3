import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';

async function compressImageDataUrl(dataUrl: string, maxDim = 1024, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Could not decode selected image file.'));
    img.src = dataUrl;
  });
}

export const LeafCameraScreen: React.FC = () => {
  const { capture, setCapture, lang } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const followUpOf = searchParams.get('followUpOf');

  const [currentAngleIndex, setCurrentAngleIndex] = useState<number>(0);
  const angles: Array<'upper' | 'canopy' | 'underside'> = ['upper', 'canopy', 'underside'];
  const angleTitles = ['UPPER LEAF', 'CANOPY WIDE', 'UNDERSIDE'];

  const [gridOn, setGridOn] = useState<boolean>(true);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [treatmentNote, setTreatmentNote] = useState<string>(capture.treatmentAppliedNote || '');
  const [daysElapsed, setDaysElapsed] = useState<string>(
    capture.daysSinceLastScan !== undefined ? String(capture.daysSinceLastScan) : ''
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setCapture(prev => ({
      ...prev,
      followUpOfId: followUpOf || null
    }));
  }, [followUpOf, setCapture]);

  useEffect(() => {
    let cancelled = false;
    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraActive(true);
      } catch {
        setCameraError(
          lang === 'kn'
            ? 'ನೇರ ಕ್ಯಾಮೆರಾ ಲಭ್ಯವಿಲ್ಲ — ಫೋನ್ ಗ್ಯಾಲರಿಯಿಂದ ನಿಜವಾದ ಬೆಳೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.'
            : 'Live camera preview unavailable — upload genuine crop photos from device storage.'
        );
      }
    }
    startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [lang]);

  const setAngleImage = (angle: 'upper' | 'canopy' | 'underside', dataUrl: string | null) => {
    setCapture(prev => ({
      ...prev,
      upperImage: angle === 'upper' ? dataUrl : prev.upperImage,
      canopyImage: angle === 'canopy' ? dataUrl : prev.canopyImage,
      undersideImage: angle === 'underside' ? dataUrl : prev.undersideImage
    }));
  };

  const advanceOrStay = (idx: number) => {
    if (idx < 2) {
      setCurrentAngleIndex(idx + 1);
    }
  };

  const handleLiveCapture = async () => {
    const video = videoRef.current;
    if (!cameraActive || !video || !video.videoWidth) {
      fileInputRef.current?.click();
      return;
    }
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', 0.85);
    setAngleImage(angles[currentAngleIndex], compressed);
    advanceOrStay(currentAngleIndex);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const compressed = await compressImageDataUrl(reader.result as string, 1024, 0.84);
        setAngleImage(angles[currentAngleIndex], compressed);
        setCameraError(null);
        advanceOrStay(currentAngleIndex);
      } catch (err: any) {
        setCameraError(err?.message || 'Failed to read image file.');
      }
    };
    reader.readAsDataURL(file);
  };

  const capturedImages = [capture.upperImage, capture.canopyImage, capture.undersideImage];
  const capturedCount = capturedImages.filter(Boolean).length;

  const handleProceed = () => {
    if (capturedCount === 0) {
      setCameraError(
        lang === 'kn'
          ? 'ದಯವಿಟ್ಟು ಕನಿಷ್ಠ 1 ನಿಜವಾದ ಬೆಳೆ ಫೋಟೋವನ್ನು ಸೆರೆಹಿಡಿಯಿರಿ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.'
          : 'Please capture or upload at least 1 real crop photograph before proceeding.'
      );
      return;
    }
    setCapture(prev => ({
      ...prev,
      treatmentAppliedNote: treatmentNote.trim() || undefined,
      daysSinceLastScan: daysElapsed.trim() ? Number(daysElapsed) : undefined
    }));
    navigate(followUpOf ? '/analysing' : '/variety');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#1A1A1A] text-cream select-none relative">
      {/* SYSTEM BAR HUD */}
      <div className="px-3 py-1.5 bg-black border-b border-[#333] flex justify-between items-center text-xs font-mono text-pastel-butter">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${cameraActive ? 'bg-pastel-mint animate-pulse' : 'bg-pastel-butter'}`}></span>
          <span>{followUpOf ? 'FOLLOW_UP_SCAN.SYS' : 'CAM_DAEMON.SYS'}</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#A0A0A0]">
          <span>{capturedCount}/3 CAPTURED</span>
        </div>
      </div>

      {/* FOLLOW-UP BANNER */}
      {followUpOf && (
        <div className="px-3 py-2 bg-pastel-butter text-ink border-b-2 border-ink font-mono text-[10px] space-y-1.5">
          <div className="font-bold">FOLLOW-UP MODE — Comparing against Scan #{followUpOf.slice(-8)}</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={treatmentNote}
              onChange={e => setTreatmentNote(e.target.value)}
              placeholder="Spray/action taken..."
              className="px-2 py-1 bg-white border border-ink rounded text-[10px]"
            />
            <input
              type="number"
              min={0}
              max={365}
              value={daysElapsed}
              onChange={e => setDaysElapsed(e.target.value)}
              placeholder="Days since last scan"
              className="px-2 py-1 bg-white border border-ink rounded text-[10px]"
            />
          </div>
        </div>
      )}

      {/* TOP CONTROLS BAR */}
      <div className="px-4 py-2.5 flex items-center justify-between z-10 bg-gradient-to-b from-black/80 to-transparent">
        <button
          onClick={() => navigate('/')}
          className="w-10 h-10 rounded-lg bg-cream border border-ink flex items-center justify-center text-ink shadow-sticker-sm"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>

        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-black/80 border border-pastel-butter/40 rounded-full font-mono text-[11px]">
          <span className="px-1.5 py-0.5 bg-hot-coral text-cream font-bold rounded">{currentAngleIndex + 1}/3</span>
          <span className="text-cream font-bold">{angleTitles[currentAngleIndex]}</span>
        </div>

        <button
          onClick={() => setGridOn(!gridOn)}
          className={`w-10 h-10 rounded-lg border border-ink flex items-center justify-center shadow-sticker-sm ${
            gridOn ? 'bg-pastel-butter text-ink' : 'bg-cream/90 text-ink'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">grid_4x4</span>
        </button>
      </div>

      {/* VIEWFINDER AREA */}
      <div className="relative flex-1 flex flex-col items-center justify-center overflow-hidden bg-[#121814] p-4 min-h-[260px]">
        {cameraActive && !capturedImages[currentAngleIndex] && (
          <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        )}

        {capturedImages[currentAngleIndex] ? (
          <div className="relative z-10 flex flex-col items-center gap-2">
            <img
              src={capturedImages[currentAngleIndex]!}
              alt={angleTitles[currentAngleIndex]}
              className="w-56 h-64 object-cover rounded-xl border-2 border-pastel-mint shadow-lg"
            />
            <button
              onClick={() => setAngleImage(angles[currentAngleIndex], null)}
              className="px-3 py-1 bg-hot-coral text-cream border border-ink rounded font-mono text-[11px] font-bold"
            >
              RETAKE / CLEAR {angleTitles[currentAngleIndex]}
            </button>
          </div>
        ) : (
          <div className="relative z-10 w-60 h-64 border-2 border-dashed border-pastel-mint/60 rounded-2xl flex flex-col items-center justify-center p-4 bg-black/30">
            <span className="material-symbols-outlined text-[72px] text-pastel-mint/70">potted_plant</span>
            <span className="mt-2 text-xs font-mono font-bold px-2.5 py-1 bg-black/80 border border-pastel-mint text-pastel-mint rounded text-center">
              {angleTitles[currentAngleIndex]}
            </span>
          </div>
        )}

        {gridOn && (
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, #FFFBEA 1px, transparent 1px), linear-gradient(to bottom, #FFFBEA 1px, transparent 1px)',
              backgroundSize: '33.33% 33.33%'
            }}
          ></div>
        )}
      </div>

      {cameraError && (
        <div className="px-3 py-2 bg-pastel-pink text-ink border-t border-ink font-mono text-[11px] font-bold">
          {cameraError}
        </div>
      )}

      {capturedCount > 0 && capturedCount < 3 && (
        <div className="px-3 py-1.5 bg-pastel-butter text-ink border-t border-ink font-mono text-[10px]">
          Partial angle warning ({capturedCount}/3 captured): AI can still run, but missing canopy or leaf underside reduces confidence & whole-plant visibility.
        </div>
      )}

      {/* ANGLE STEPPER DOCK (CLICKABLE TO SELECT/RETAKE ANY SLOT) */}
      <div className="bg-[#222] border-t-2 border-ink p-2 flex justify-between gap-2 text-center font-mono text-[10px]">
        {angles.map((ang, idx) => {
          const hasImg = Boolean(capturedImages[idx]);
          return (
            <button
              key={ang}
              onClick={() => setCurrentAngleIndex(idx)}
              className={`flex-1 p-2 rounded border ${
                idx === currentAngleIndex
                  ? 'bg-pastel-butter text-ink font-bold border-ink ring-2 ring-hot-coral'
                  : hasImg
                  ? 'bg-pastel-mint text-ink font-bold border-ink'
                  : 'bg-black text-[#888] border-[#444]'
              }`}
            >
              <div className="text-[9px]">{hasImg ? 'READY' : `ANGLE ${idx + 1}`}</div>
              <div>{angleTitles[idx]}</div>
            </button>
          );
        })}
      </div>

      {/* SHUTTER DOCK */}
      <div className="px-6 py-4 bg-cream text-ink border-t-2 border-ink flex items-center justify-between">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-12 h-12 rounded-xl bg-pastel-lavender border-2 border-ink flex items-center justify-center text-ink shadow-sticker"
          title="Upload real crop photo"
        >
          <span className="material-symbols-outlined text-[24px]">photo_library</span>
        </button>

        <button
          onClick={handleLiveCapture}
          className="w-20 h-20 rounded-full bg-hot-coral border-[3px] border-ink flex items-center justify-center shadow-sticker active:scale-95 transition-all"
          title="Capture Leaf Specimen"
        >
          <div className="w-14 h-14 rounded-full border-2 border-ink bg-cream flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-hot-coral"></div>
          </div>
        </button>

        <button
          onClick={handleProceed}
          disabled={capturedCount === 0}
          className={`px-3 h-12 rounded-xl border-2 border-ink flex items-center justify-center gap-1 font-mono font-bold text-xs shadow-sticker ${
            capturedCount > 0 ? 'bg-pastel-mint text-ink' : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
          title="Proceed"
        >
          <span>NEXT</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
};
