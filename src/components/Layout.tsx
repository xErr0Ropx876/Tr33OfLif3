import React from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FloatingAssistant } from './FloatingAssistant';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang, toggleLang, darkMode, setDarkMode, role, toggleRole, unreadAlertCount, mandiFlash, mandiData, t } = useApp();

  const mandiEntries = Object.values(mandiData?.latest || {}) as any[];
  const primaryQuote = mandiData?.latest?.haveri_paddy || mandiEntries[0] || null;
  const tickerText = primaryQuote
    ? `[ ${String(primaryQuote.marketName || 'APMC').toUpperCase()} ] ${primaryQuote.commodity}: ₹${primaryQuote.modalPrice} (${primaryQuote.delta >= 0 ? '+' : ''}₹${primaryQuote.delta ?? 0}) • ${primaryQuote.unit || '₹/quintal'}`
    : t('apmc_ticker_unavailable');

  return (
    <div className={`min-h-screen ${darkMode ? 'bg-[#141A16]' : 'bg-[#EAE6DC]'} flex justify-center p-0 md:p-6 select-none font-body`}>
      <div
        className={`w-full max-w-[390px] min-h-screen md:min-h-[844px] ${
          darkMode ? 'bg-[#1D2420] text-[#FFFBEA] border-[#38433C]' : 'bg-cream text-ink border-ink'
        } md:border-2 md:rounded-[28px] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.22)] relative flex flex-col overflow-hidden`}
      >
        {/* RETRO TOP APP BAR */}
        <header
          className={`px-3.5 py-2.5 border-b-2 flex items-center justify-between gap-2 ${
            darkMode ? 'bg-[#252D28] border-[#38433C]' : 'bg-cream border-ink'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-pastel-mint border-2 border-ink flex items-center justify-center text-ink shadow-sticker-sm shrink-0">
              <span className="material-symbols-outlined text-[20px]">nature</span>
            </div>
            <div className="min-w-0">
              <div className="font-headline font-bold text-sm leading-none truncate">{t('app_name')}</div>
              <div className="text-[10px] text-[#555] dark:text-[#C8C3B4] font-mono mt-0.5 truncate">
                {t('app_subtitle')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleRole}
              className={`px-2 py-0.5 rounded border border-ink font-mono text-[10px] font-bold shadow-sticker-sm transition-transform active:scale-95 ${
                role === 'expert' ? 'bg-pastel-pink text-ink' : 'bg-pastel-butter text-ink'
              }`}
              title="Click to toggle Farmer / Expert Specialist mode"
            >
              {role === 'expert' ? t('role_expert') : t('role_farmer')}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="w-7 h-7 rounded border border-ink bg-white flex items-center justify-center text-ink shadow-sticker-sm hover:bg-cream"
              title="Toggle Dark Mode"
              aria-label="Toggle Dark Mode"
            >
              <span className="material-symbols-outlined text-[15px]">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-2 py-0.5 rounded border border-ink bg-white font-mono text-[10px] font-bold text-ink shadow-sticker-sm hover:bg-cream"
              title="Toggle Language"
            >
              {lang === 'en' ? 'EN / ಕನ್ನಡ' : 'ಕನ್ನಡ / EN'}
            </button>
          </div>
        </header>

        {/* REAL-TIME APMC TICKER */}
        <div
          className={`px-3 py-1 border-b-2 font-mono text-[10px] font-bold flex items-center gap-2 overflow-hidden transition-colors duration-500 ${
            mandiFlash
              ? 'bg-hot-coral text-cream border-ink'
              : darkMode
              ? 'bg-[#2A332D] text-pastel-butter border-[#38433C]'
              : 'bg-pastel-butter text-ink border-ink'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-pastel-mint border border-ink animate-pulse flex-shrink-0" />
          <div className="truncate whitespace-nowrap">{tickerText}</div>
        </div>

        {/* MAIN ROUTE CONTENT CONTAINER */}
        <main className="flex-1 flex flex-col overflow-y-auto relative">{children}</main>

        <FloatingAssistant />

        {/* 5-TAB BOTTOM NAVIGATION DOCK */}
        <nav
          className={`border-t-2 ${
            darkMode ? 'bg-[#252D28] border-[#38433C]' : 'bg-cream border-ink'
          } grid grid-cols-5 py-1.5 px-1 text-center font-mono text-[10px] font-bold z-30`}
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive
                  ? 'bg-pastel-butter border border-ink shadow-sticker-sm text-ink'
                  : 'text-[#555] dark:text-[#C8C3B4] hover:text-ink border border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">home</span>
            <span className="text-[9px] mt-0.5">{t('nav_home')}</span>
          </NavLink>

          <NavLink
            to="/scan"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive
                  ? 'bg-pastel-butter border border-ink shadow-sticker-sm text-ink'
                  : 'text-[#555] dark:text-[#C8C3B4] hover:text-ink border border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">photo_camera</span>
            <span className="text-[9px] mt-0.5">{t('nav_scan')}</span>
          </NavLink>

          <NavLink
            to="/plan"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive
                  ? 'bg-pastel-butter border border-ink shadow-sticker-sm text-ink'
                  : 'text-[#555] dark:text-[#C8C3B4] hover:text-ink border border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">calendar_month</span>
            <span className="text-[9px] mt-0.5">{t('nav_plan')}</span>
          </NavLink>

          <NavLink
            to="/market"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 rounded-xl transition-all ${
                isActive
                  ? 'bg-pastel-butter border border-ink shadow-sticker-sm text-ink'
                  : 'text-[#555] dark:text-[#C8C3B4] hover:text-ink border border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">storefront</span>
            <span className="text-[9px] mt-0.5">{t('nav_market')}</span>
          </NavLink>

          <NavLink
            to="/alerts"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-1 rounded-xl transition-all relative ${
                isActive
                  ? 'bg-pastel-butter border border-ink shadow-sticker-sm text-ink'
                  : 'text-[#555] dark:text-[#C8C3B4] hover:text-ink border border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            <span className="text-[9px] mt-0.5">{t('nav_alerts')}</span>
            {unreadAlertCount > 0 && (
              <span className="absolute top-0.5 right-2 w-4 h-4 bg-hot-coral border border-ink text-cream text-[9px] font-mono rounded-full flex items-center justify-center font-bold">
                {unreadAlertCount}
              </span>
            )}
          </NavLink>
        </nav>
      </div>
    </div>
  );
};
