import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FloatingAssistant } from './FloatingAssistant';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang, toggleLang, darkMode, setDarkMode, role, toggleRole, unreadAlertCount, mandiFlash, mandiData } = useApp();
  const location = useLocation();

  const haveriSpot = mandiData?.latest?.haveri_paddy?.modalPrice || 2180;
  const haveriDelta = mandiData?.latest?.haveri_paddy?.delta || 40;

  return (
    <div className={`min-h-screen ${darkMode ? 'bg-[#121212]' : 'bg-[#EAE6DC]'} flex justify-center p-0 md:p-6 select-none font-body`}>
      
      {/* 390px MOBILE DEVICE CONTAINER (MATCHING STITCH SOURCE OF TRUTH) */}
      <div className={`w-full max-w-[390px] min-h-[844px] ${darkMode ? 'bg-[#1C1C1E] text-[#FFFBEA]' : 'bg-cream text-ink'} border-2 border-ink shadow-[6px_6px_0px_0px_rgba(0,0,0,0.25)] relative flex flex-col overflow-hidden`}>
        
        {/* RETRO TOP APP BAR */}
        <header className={`px-3 py-2.5 border-b-2 border-ink flex items-center justify-between ${darkMode ? 'bg-[#2A2A2E]' : 'bg-cream'}`}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-pastel-mint border-2 border-ink flex items-center justify-center text-ink shadow-sticker-sm">
              <span className="material-symbols-outlined text-[20px]">nature</span>
            </div>
            <div>
              <div className="font-headline font-bold text-xs leading-none">Tree of Life</div>
              <div className="text-[10px] text-[#666] font-mono mt-0.5">
                {lang === 'kn' ? 'ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ' : 'Krishi Intelligence'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Role Switcher Pill */}
            <button
              onClick={toggleRole}
              className={`px-2 py-0.5 rounded border border-ink font-mono text-[10px] font-bold shadow-sticker-sm transition-transform active:scale-95 ${
                role === 'expert' ? 'bg-pastel-pink text-ink' : 'bg-pastel-butter text-ink'
              }`}
              title="Click to toggle Farmer / Expert Specialist mode"
            >
              {role === 'expert' ? 'EXPERT' : 'FARMER'}
            </button>

            {/* Dark Mode Toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="w-7 h-7 rounded border border-ink bg-white flex items-center justify-center text-ink shadow-sticker-sm hover:bg-cream"
              title="Toggle Dark Mode"
            >
              <span className="material-symbols-outlined text-[15px]">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {/* Language Toggle (EN / ಕನ್ನಡ) */}
            <button
              onClick={toggleLang}
              className="px-2 py-0.5 rounded border-2 border-ink bg-white font-mono text-[10px] font-bold text-ink shadow-sticker-sm hover:bg-cream"
              title="Toggle Language"
            >
              {lang === 'en' ? 'EN / ಕನ್ನಡ' : 'ಕನ್ನಡ / EN'}
            </button>
          </div>
        </header>

        {/* REAL-TIME MARQUEE TICKER */}
        <div
          className={`px-2.5 py-1 border-b-2 border-ink font-mono text-[11px] font-bold flex items-center gap-2 overflow-hidden transition-colors duration-500 ${
            mandiFlash ? 'bg-hot-coral text-cream' : darkMode ? 'bg-[#333] text-pastel-butter' : 'bg-pastel-butter text-ink'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-pastel-mint border border-ink animate-pulse flex-shrink-0"></span>
          <div className="truncate whitespace-nowrap">
            [ LIVE ] HAVERI PADDY: ₹{haveriSpot} (+₹{haveriDelta}) • BYADGI: ₹2,210 • MSP: ₹2,183/QTL
          </div>
        </div>

        {/* MAIN ROUTE CONTENT CONTAINER */}
        <main className="flex-1 flex flex-col overflow-y-auto relative">
          {children}
        </main>

        {/* 10% SUNKEN EDGE PEEK ASSISTANT TAB (ALWAYS ACCESSIBLE) */}
        <FloatingAssistant />

        {/* 5-TAB BOTTOM NAVIGATION DOCK */}
        <nav className={`border-t-2 border-ink ${darkMode ? 'bg-[#2A2A2E]' : 'bg-cream'} grid grid-cols-5 py-2 px-1 text-center font-mono text-[11px] font-bold z-30`}>
          
          {/* 1. Home */}
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center py-1 rounded-lg transition-all ${
                isActive
                  ? 'bg-pastel-butter border-2 border-ink shadow-sticker-sm text-ink'
                  : 'text-[#666] hover:text-ink border-2 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">home</span>
            <span className="text-[10px] mt-0.5">{lang === 'kn' ? 'ಮುಖಪುಟ' : 'Home'}</span>
          </NavLink>

          {/* 2. Scan */}
          <NavLink
            to="/scan"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 rounded-lg transition-all ${
                isActive
                  ? 'bg-pastel-butter border-2 border-ink shadow-sticker-sm text-ink'
                  : 'text-[#666] hover:text-ink border-2 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">photo_camera</span>
            <span className="text-[10px] mt-0.5">{lang === 'kn' ? 'ಸ್ಕ್ಯಾನ್' : 'Scan'}</span>
          </NavLink>

          {/* 3. Plan */}
          <NavLink
            to="/plan"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 rounded-lg transition-all ${
                isActive
                  ? 'bg-pastel-butter border-2 border-ink shadow-sticker-sm text-ink'
                  : 'text-[#666] hover:text-ink border-2 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">calendar_month</span>
            <span className="text-[10px] mt-0.5">{lang === 'kn' ? 'ಯೋಜನೆ' : 'Plan'}</span>
          </NavLink>

          {/* 4. Market */}
          <NavLink
            to="/market"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 rounded-lg transition-all ${
                isActive
                  ? 'bg-pastel-butter border-2 border-ink shadow-sticker-sm text-ink'
                  : 'text-[#666] hover:text-ink border-2 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">storefront</span>
            <span className="text-[10px] mt-0.5">{lang === 'kn' ? 'ಮಂಡಿ' : 'Market'}</span>
          </NavLink>

          {/* 5. Alerts */}
          <NavLink
            to="/alerts"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 rounded-lg transition-all relative ${
                isActive
                  ? 'bg-pastel-butter border-2 border-ink shadow-sticker-sm text-ink'
                  : 'text-[#666] hover:text-ink border-2 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            <span className="text-[10px] mt-0.5">{lang === 'kn' ? 'ಎಚ್ಚರಿಕೆ' : 'Alerts'}</span>
            {unreadAlertCount > 0 && (
              <span className="absolute top-1 right-2.5 w-4 h-4 bg-hot-coral border border-ink text-cream text-[9px] font-mono rounded-full flex items-center justify-center font-bold">
                {unreadAlertCount}
              </span>
            )}
          </NavLink>

        </nav>

      </div>
    </div>
  );
};
