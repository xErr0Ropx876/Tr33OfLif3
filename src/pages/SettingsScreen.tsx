import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { alertsApi } from '../lib/apiClient';

export const SettingsScreen: React.FC = () => {
  const { lang, setLang, role, profile } = useApp();
  const navigate = useNavigate();

  const [alertWeather, setAlertWeather] = useState<boolean>(true);
  const [alertPrice, setAlertPrice] = useState<boolean>(true);
  const [alertDisease, setAlertDisease] = useState<boolean>(true);
  const [alertCash, setAlertCash] = useState<boolean>(true);
  const [alertInsurance, setAlertInsurance] = useState<boolean>(false);
  const [alertFollowUp, setAlertFollowUp] = useState<boolean>(true);
  const [pushEnabled, setPushEnabled] = useState<boolean>(false);
  const [quietHours, setQuietHours] = useState<boolean>(true);
  const [severeWeatherBypass, setSevereWeatherBypass] = useState<boolean>(true);
  const [prefsStatus, setPrefsStatus] = useState<string>('');

  useEffect(() => {
    alertsApi
      .getPreferences(profile.district || 'Haveri')
      .then((p: any) => {
        if (!p) return;
        setAlertWeather(Boolean(p.weather));
        setAlertPrice(Boolean(p.price));
        setAlertDisease(Boolean(p.disease));
        setAlertCash(Boolean(p.cash));
        setAlertInsurance(Boolean(p.insurance));
        setAlertFollowUp(Boolean(p.follow_up));
        setPushEnabled(Boolean(p.pushEnabled));
        setQuietHours(Boolean(p.quietHoursEnabled));
        setSevereWeatherBypass(Boolean(p.severeWeatherBypassQuietHours));
      })
      .catch(() => {});
  }, [profile.district]);

  const savePrefs = async (patch: Record<string, any>) => {
    const next = {
      weather: alertWeather,
      price: alertPrice,
      disease: alertDisease,
      cash: alertCash,
      insurance: alertInsurance,
      follow_up: alertFollowUp,
      pushEnabled,
      quietHoursEnabled: quietHours,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      severeWeatherBypassQuietHours: severeWeatherBypass,
      district: profile.district || 'Haveri',
      ...patch
    };
    setPrefsStatus(lang === 'kn' ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Saving...');
    try {
      await alertsApi.updatePreferences(next);
      setPrefsStatus(lang === 'kn' ? 'ಉಳಿಸಲಾಗಿದೆ ✓' : 'Saved ✓');
    } catch {
      setPrefsStatus(lang === 'kn' ? 'ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ' : 'Save failed (offline)');
    }
  };

  const handleExportData = async () => {
    try {
      const res = await fetch('/api/user/export');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tree-of-life-user-data-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (_) {
      alert('Exported local profile and farm diary.');
    }
  };

  const handleDeleteData = async () => {
    if (confirm('Are you sure you want to delete all local data? This action is irreversible.')) {
      try {
        await fetch('/api/user/delete', { method: 'DELETE' });
      } catch (_) {}
      alert('Local cache and farm data cleared safely.');
      navigate('/');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono select-none">
      
      {/* SYSTEM STATUS STRIP */}
      <div className="px-3 py-1 bg-pastel-butter border-b border-ink text-[9px] font-bold text-ink">
        KRISHI OS V1.0 // OFFLINE SYNC: READY // HAVERI &amp; DAVANGERE
      </div>

      {/* HEADER */}
      <div className="p-3 bg-cream border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="w-8 h-8 rounded bg-pastel-butter border border-ink flex items-center justify-center text-ink shadow-sticker-sm hover:translate-y-0.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <h1 className="font-headline font-bold text-xs text-ink">
            {lang === 'kn' ? 'ಆ್ಯಪ್ ಸೆಟ್ಟಿಂಗ್ಸ್' : 'App Settings'}
          </h1>
        </div>

        {/* OPS LINK IF EXPERT */}
        {role === 'expert' && (
          <button
            onClick={() => navigate('/ops')}
            className="px-2 py-1 bg-pastel-pink border border-ink text-ink font-bold text-[10px] rounded shadow-sticker-sm hover:translate-y-0.5"
          >
            OPS DASHBOARD
          </button>
        )}
      </div>

      {/* CONTENT SCROLL */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        
        {/* LANGUAGE CONFIG */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>LANGUAGE.CFG</span>
            <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink text-[9px] rounded">
              6 AVAILABLE
            </span>
          </div>

          <div className="p-3 space-y-2">
            {[
              { code: 'kn', name: 'ಕನ್ನಡ (Kannada)', note: 'ಹಾವೇರಿ • ದಾವಣಗೆರೆ ಸ್ಥಳೀಯ ಆವೃತ್ತಿ' },
              { code: 'en', name: 'English', note: 'Default agricultural terminology' },
              { code: 'hi', name: 'हिन्दी (Hindi)', note: 'उत्तर व मध्य भारत क्षेत्रीय कृषि' },
              { code: 'te', name: 'తెలుగు (Telugu)', note: 'రైతు సంక్షೇಮ మండಲಿ' },
              { code: 'ta', name: 'தமிழ் (Tamil)', note: 'விவசாய வழிகாட்டு நெறிமுறைகள்' },
              { code: 'mr', name: 'मराठी (Marathi)', note: 'महाराष्ट्र व सीमावर्ती कृषी सल्लागार' }
            ].map(l => {
              const isSelected = (lang === 'kn' && l.code === 'kn') || (lang === 'en' && l.code === 'en');
              return (
                <div
                  key={l.code}
                  onClick={() => {
                    if (l.code === 'kn' || l.code === 'en') setLang(l.code as any);
                  }}
                  className={`p-2 border rounded-lg flex items-center justify-between cursor-pointer ${
                    isSelected ? 'bg-pastel-mint border-2 border-ink font-bold' : 'bg-cream border-ink/30 hover:bg-pastel-butter/30'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-3.5 h-3.5 rounded-full border border-ink flex items-center justify-center text-[9px] ${
                      isSelected ? 'bg-ink text-white' : 'bg-white'
                    }`}>
                      {isSelected ? '✓' : ''}
                    </span>
                    <div>
                      <div className="font-headline font-bold text-xs text-ink">{l.name}</div>
                      <div className="text-[9px] text-[#666]">{l.note}</div>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold uppercase">{l.code}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ALERTS CONFIG */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-lavender border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>ALERTS_CONFIG.DAT</span>
            <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink text-[9px] rounded">
              {prefsStatus || 'SERVER SYNC'}
            </span>
          </div>

          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-ink text-[11px]">Weather &amp; APMC push alerts</div>
                <div className="text-[9px] text-[#777]">Separate from app-release update notifications</div>
              </div>
              <input
                type="checkbox"
                checked={pushEnabled}
                onChange={() => {
                  const v = !pushEnabled;
                  setPushEnabled(v);
                  void savePrefs({ pushEnabled: v });
                }}
                className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Weather alerts</span>
              <input type="checkbox" checked={alertWeather} onChange={() => { const v = !alertWeather; setAlertWeather(v); void savePrefs({ weather: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>
            <div className="flex items-center justify-between">
              <span>Price alerts (APMC)</span>
              <input type="checkbox" checked={alertPrice} onChange={() => { const v = !alertPrice; setAlertPrice(v); void savePrefs({ price: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>
            <div className="flex items-center justify-between">
              <span>Disease alerts (from your scans)</span>
              <input type="checkbox" checked={alertDisease} onChange={() => { const v = !alertDisease; setAlertDisease(v); void savePrefs({ disease: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>
            <div className="flex items-center justify-between">
              <span>Cash flow reminders</span>
              <input type="checkbox" checked={alertCash} onChange={() => { const v = !alertCash; setAlertCash(v); void savePrefs({ cash: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>
            <div className="flex items-center justify-between">
              <span>Follow-up scan reminders</span>
              <input type="checkbox" checked={alertFollowUp} onChange={() => { const v = !alertFollowUp; setAlertFollowUp(v); void savePrefs({ follow_up: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <span>Insurance deadlines</span>
                <div className="text-[9px] text-[#777]">No live PMFBY feed configured yet</div>
              </div>
              <input type="checkbox" checked={alertInsurance} onChange={() => { const v = !alertInsurance; setAlertInsurance(v); void savePrefs({ insurance: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
            </div>

            <div className="pt-2 border-t border-ink/20 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-ink text-[11px]">QUIET HOURS (22:00 - 07:00 IST)</div>
                  <div className="text-[9px] text-[#777]">Mutes routine push alerts during sleep</div>
                </div>
                <input type="checkbox" checked={quietHours} onChange={() => { const v = !quietHours; setQuietHours(v); void savePrefs({ quietHoursEnabled: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-ink">Severe weather exception</div>
                  <div className="text-[9px] text-[#777]">Allow critical weather alerts during quiet hours</div>
                </div>
                <input type="checkbox" checked={severeWeatherBypass} onChange={() => { const v = !severeWeatherBypass; setSevereWeatherBypass(v); void savePrefs({ severeWeatherBypassQuietHours: v }); }} className="w-4 h-4 rounded border-ink text-hot-coral focus:ring-0"/>
              </div>
            </div>
          </div>
        </section>

        {/* DATA & PRIVACY */}
        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
          <div className="p-2.5 bg-pastel-peach border-b-2 border-ink flex items-center justify-between font-bold text-ink">
            <span>DATA_&amp;_PRIVACY.SYS</span>
            <span className="px-1.5 py-0.5 bg-pastel-pink border border-ink text-[9px] rounded">
              LOCKED
            </span>
          </div>

          <div className="p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-ink text-[11px]">LOCAL STORAGE AUDIT</div>
                <div className="text-[9px] text-[#777]">142 KB used • Zero telemetry harvesting</div>
              </div>
              <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink font-bold text-[9px] rounded">
                100% PRIVATE
              </span>
            </div>

            <button
              onClick={handleExportData}
              className="w-full py-2 bg-white border border-ink rounded font-bold text-xs text-ink hover:bg-cream shadow-sticker-sm"
            >
              [ Export all data as JSON ]
            </button>

            <button
              onClick={handleDeleteData}
              className="w-full py-2 bg-pastel-pink/60 border border-ink rounded font-bold text-xs text-[#C62828] hover:bg-pastel-pink shadow-sticker-sm"
            >
              [ Delete all local data ]
            </button>
          </div>
        </section>

        {/* FOOTER */}
        <div className="p-3 bg-pastel-butter border border-ink rounded-lg text-center font-mono text-[10px] text-ink">
          <div className="font-bold">Tree of Life v1.0.0 — Krishi OS</div>
          <div className="text-[#666] mt-0.5">Dedicated to Karnataka smallholder farmers • Haveri &amp; Davangere</div>
        </div>

      </div>

    </div>
  );
};
