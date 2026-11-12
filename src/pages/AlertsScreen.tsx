import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const AlertsScreen: React.FC = () => {
  const { lang, markAlertRead, markAllAlertsRead, readAlertIds, profile } = useApp();
  const navigate = useNavigate();

  const [alerts, setAlerts] = useState<any[]>([]);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/alerts/${profile.district || 'Haveri'}`)
      .then(res => res.json())
      .then(data => setAlerts(data))
      .catch(() => {});
  }, [profile.district]);

  const filtered = alerts.filter(a => activeFilter === 'all' || a.type === activeFilter);

  const playVoiceAlert = (alertItem: any) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const textToRead = lang === 'kn' ? alertItem.bodyKn : alertItem.bodyEn;

    const ut = new SpeechSynthesisUtterance(textToRead);
    ut.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    ut.rate = 0.95;
    ut.onstart = () => setPlayingAudioId(alertItem.id);
    ut.onend = () => setPlayingAudioId(null);
    window.speechSynthesis.speak(ut);

    markAlertRead(alertItem.id);
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden select-none">
      
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-pastel-pink border border-ink flex items-center justify-center text-ink shadow-sticker-sm">
            <span className="material-symbols-outlined text-[18px]">notifications_active</span>
          </div>
          <div>
            <h1 className="font-headline font-bold text-xs text-ink">Regional Alerts</h1>
            <p className="font-mono text-[10px] text-[#555]">{profile.district} District</p>
          </div>
        </div>
        <button
          onClick={markAllAlertsRead}
          className="px-2 py-1 bg-white hover:bg-pastel-butter border border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm"
        >
          MARK ALL READ
        </button>
      </div>

      {/* SCROLL VIEW */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
        
        {/* FILTER PILLS */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-[10px]">
          {['all', 'weather', 'pest', 'govt'].map(f => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-2.5 py-1 rounded border border-ink uppercase font-bold whitespace-nowrap ${
                activeFilter === f ? 'bg-ink text-cream' : 'bg-white text-ink'
              }`}
            >
              {f === 'all' ? `All (${alerts.length})` : f}
            </button>
          ))}
        </div>

        {/* ALERTS CARDS */}
        {filtered.map(alert => {
          const isRead = readAlertIds.has(alert.id);
          return (
            <article
              key={alert.id}
              onClick={() => markAlertRead(alert.id)}
              className={`p-3.5 border-2 border-ink rounded-xl shadow-sticker space-y-2 transition-all ${
                isRead ? 'bg-white opacity-85' : 'bg-pastel-butter/40 ring-1 ring-hot-coral'
              }`}
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className={`px-2 py-0.5 rounded font-bold ${
                  alert.type === 'weather' ? 'bg-hot-coral text-cream' : alert.type === 'pest' ? 'bg-pastel-pink text-ink border border-ink' : 'bg-pastel-lavender text-ink border border-ink'
                }`}>
                  {alert.type.toUpperCase()}
                </span>
                <span className="text-[#666]">{lang === 'kn' ? alert.timeAgoKn : alert.timeAgoEn}</span>
              </div>

              <h2 className="font-headline font-bold text-xs text-ink leading-snug">
                {lang === 'kn' ? alert.titleKn : alert.titleEn}
              </h2>

              <p className="text-[11px] text-[#555] font-body leading-relaxed">
                {lang === 'kn' ? alert.bodyKn : alert.bodyEn}
              </p>

              {/* Action Button for audio or scan */}
              {alert.type === 'pest' ? (
                <button
                  onClick={() => navigate('/scan')}
                  className="w-full py-2 bg-pastel-mint border border-ink rounded-lg font-mono text-xs font-bold text-ink flex items-center justify-center gap-1.5 shadow-sticker-sm"
                >
                  <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                  <span>{lang === 'kn' ? 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ →' : 'Scan Your Crop Now →'}</span>
                </button>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    playVoiceAlert(alert);
                  }}
                  className="w-full py-2 bg-white border border-ink rounded-lg font-mono text-xs font-bold text-ink flex items-center justify-center gap-1.5 hover:bg-cream shadow-sticker-sm"
                >
                  <span className="material-symbols-outlined text-[16px] text-hot-coral">
                    {playingAudioId === alert.id ? 'volume_up' : 'volume_mute'}
                  </span>
                  <span>{lang === 'kn' ? 'ಧ್ವನಿ ಸಂದೇಶ ಕೇಳಿ' : 'Listen in Kannada'}</span>
                </button>
              )}
            </article>
          );
        })}

      </div>

    </div>
  );
};
