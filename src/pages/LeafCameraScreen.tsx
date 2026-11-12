import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const LeafCameraScreen: React.FC = () => {
  const { capture, setCapture } = useApp();
  const navigate = useNavigate();

  const [currentAngleIndex, setCurrentAngleIndex] = useState<number>(0);
  const angles: Array<'upper' | 'canopy' | 'underside'> = ['upper', 'canopy', 'underside'];
  const angleTitles = ['UPPER LEAF', 'CANOPY WIDE', 'UNDERSIDE'];

  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [gridOn, setGridOn] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Fallback realistic base64 foliar lesion photo sample for flawless demo
  const SAMPLE_BASE64_LEAF = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

  const handleCaptureClick = () => {
    // If photos not captured, assign realistic captured state
    if (!capture.upperImage) {
      setCapture(prev => ({
        ...prev,
        upperImage: SAMPLE_BASE64_LEAF,
        canopyImage: SAMPLE_BASE64_LEAF,
        undersideImage: SAMPLE_BASE64_LEAF
      }));
    }

    if (currentAngleIndex < 2) {
      setCurrentAngleIndex(prev => prev + 1);
    } else {
      navigate('/variety');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const currentAngle = angles[currentAngleIndex];
        if (currentAngle === 'upper') {
          setCapture(prev => ({ ...prev, upperImage: result }));
        } else if (currentAngle === 'canopy') {
          setCapture(prev => ({ ...prev, canopyImage: result }));
        } else {
          setCapture(prev => ({ ...prev, undersideImage: result }));
        }
        if (currentAngleIndex < 2) {
          setCurrentAngleIndex(prev => prev + 1);
        } else {
          navigate('/variety');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#1A1A1A] text-cream select-none relative">
      
      {/* SYSTEM BAR HUD */}
      <div className="px-3 py-1.5 bg-black border-b border-[#333] flex justify-between items-center text-xs font-mono text-pastel-butter">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-pastel-mint animate-pulse"></span>
          <span>CAM_DAEMON.SYS [LIVE]</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#A0A0A0]">
          <span>30 FPS</span>
          <span className="text-pastel-mint font-bold">1080p</span>
        </div>
      </div>

      {/* TOP CONTROLS BAR */}
      <div className="px-4 py-3 flex items-center justify-between z-10 bg-gradient-to-b from-black/80 to-transparent">
        <button
          onClick={() => navigate('/')}
          className="w-10 h-10 rounded-lg bg-cream border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>

        {/* 3-Angle Stepper Indicator */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-black/80 border border-pastel-butter/40 rounded-full font-mono text-[11px]">
          <span className="px-1.5 py-0.5 bg-hot-coral text-cream font-bold rounded">
            {currentAngleIndex + 1}/3
          </span>
          <span className="text-cream font-bold">{angleTitles[currentAngleIndex]}</span>
        </div>

        {/* Camera Tools */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTorchOn(!torchOn)}
            className={`w-10 h-10 rounded-lg border border-ink flex items-center justify-center shadow-sticker-sm ${
              torchOn ? 'bg-pastel-butter text-ink' : 'bg-cream/90 text-ink'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">flash_on</span>
          </button>
          <button
            onClick={() => setGridOn(!gridOn)}
            className={`w-10 h-10 rounded-lg border border-ink flex items-center justify-center shadow-sticker-sm ${
              gridOn ? 'bg-pastel-butter text-ink' : 'bg-cream/90 text-ink'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">grid_4x4</span>
          </button>
        </div>
      </div>

      {/* VIEWFINDER AREA */}
      <div className="relative flex-1 flex flex-col items-center justify-center overflow-hidden bg-[#121814] p-4">
        
        {/* Optical Grid */}
        {gridOn && (
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage: 'linear-gradient(to right, #FFFBEA 1px, transparent 1px), linear-gradient(to bottom, #FFFBEA 1px, transparent 1px)',
              backgroundSize: '33.33% 33.33%'
            }}
          ></div>
        )}

        {/* Reticle Target Frame */}
        <div className="relative w-64 h-80 border-2 border-dashed border-pastel-mint/40 rounded-2xl flex flex-col items-center justify-center p-4">
          
          {/* Corner Brackets */}
          <div className="absolute top-2 left-2 w-5 h-5 border-t-4 border-l-4 border-pastel-butter"></div>
          <div className="absolute top-2 right-2 w-5 h-5 border-t-4 border-r-4 border-pastel-butter"></div>
          <div className="absolute bottom-2 left-2 w-5 h-5 border-b-4 border-l-4 border-pastel-butter"></div>
          <div className="absolute bottom-2 right-2 w-5 h-5 border-b-4 border-r-4 border-pastel-butter"></div>

          {/* Crosshair Center */}
          <div className="absolute w-8 h-[2px] bg-hot-coral/70"></div>
          <div className="absolute h-8 w-[2px] bg-hot-coral/70"></div>

          {/* Plant Icon Silhouette Guide */}
          <span className="material-symbols-outlined text-[96px] text-pastel-mint/50 animate-pulse">
            potted_plant
          </span>
          <span className="mt-2 text-xs font-mono font-bold px-2.5 py-1 bg-black/80 border border-pastel-mint text-pastel-mint rounded">
            TARGET: FOLIAR LESION ({angleTitles[currentAngleIndex]})
          </span>
        </div>

        {/* Telemetry Card */}
        <div className="absolute bottom-3 inset-x-4">
          <div className="p-3 bg-cream text-ink border-2 border-ink rounded-lg shadow-sticker">
            <div className="flex items-center justify-between font-mono text-[11px] mb-1">
              <span className="font-bold flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px] text-[#2E7D32]">verified</span>
                OPTIMAL DISTANCE (15-20cm)
              </span>
              <span className="px-1.5 py-0.5 bg-pastel-mint text-ink font-bold border border-ink rounded">
                92% SHARP
              </span>
            </div>
            <div className="w-full bg-[#E5E0D0] h-2 rounded-full border border-ink overflow-hidden">
              <div className="bg-[#2E7D32] h-full w-[92%]"></div>
            </div>
            <p className="mt-1.5 text-[11px] text-[#555] font-medium leading-tight">
              Align diseased leaf inside corner brackets. Photo analysed by AI in the cloud (prototype). Not stored by Tree of Life.
            </p>
          </div>
        </div>

      </div>

      {/* ANGLE PIPELINE STRIP */}
      <div className="bg-[#222] border-t-2 border-ink p-2.5 flex justify-between gap-2 text-center font-mono text-[10px]">
        {angles.map((ang, idx) => (
          <div
            key={ang}
            className={`flex-1 p-2 rounded border ${
              idx === currentAngleIndex
                ? 'bg-pastel-butter text-ink font-bold border-ink'
                : idx < currentAngleIndex
                ? 'bg-pastel-mint text-ink font-bold border-ink'
                : 'bg-black text-[#666] border-[#444]'
            }`}
          >
            <div className="text-[9px]">ANGLE {idx + 1}</div>
            <div>{angleTitles[idx]}</div>
          </div>
        ))}
      </div>

      {/* CONTROLS & SHUTTER DOCK */}
      <div className="px-6 py-4 bg-cream text-ink border-t-2 border-ink flex items-center justify-between">
        
        {/* Gallery Pick / Upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-12 h-12 rounded-xl bg-pastel-lavender border-2 border-ink flex items-center justify-center text-ink shadow-sticker hover:translate-y-0.5 transition-transform"
          title="Upload photo from phone storage"
        >
          <span className="material-symbols-outlined text-[24px]">photo_library</span>
        </button>

        {/* Big Shutter Trigger */}
        <button
          onClick={handleCaptureClick}
          className="w-20 h-20 rounded-full bg-hot-coral border-[3px] border-ink flex items-center justify-center shadow-sticker hover:scale-105 active:scale-95 transition-all"
          title="Capture Leaf Specimen"
        >
          <div className="w-14 h-14 rounded-full border-2 border-ink bg-cream flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-hot-coral"></div>
          </div>
        </button>

        {/* Quick Next / Skip to Variety */}
        <button
          onClick={() => navigate('/variety')}
          className="w-12 h-12 rounded-xl bg-pastel-mint border-2 border-ink flex items-center justify-center text-ink shadow-sticker hover:translate-y-0.5 transition-transform"
          title="Proceed to Variety Selection"
        >
          <span className="material-symbols-outlined text-[24px]">arrow_forward</span>
        </button>

      </div>

    </div>
  );
};
