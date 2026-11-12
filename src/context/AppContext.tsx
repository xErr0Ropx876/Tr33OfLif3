import React, { createContext, useContext, useState, useEffect } from 'react';
import enTranslations from '../i18n/en.json';
import knTranslations from '../i18n/kn.json';
import { auth, getAuthToken } from '../lib/firebase';
import { onAuthStateChanged, signInAnonymously, User } from 'firebase/auth';

export interface UserProfile {
  name: string;
  village: string;
  taluk: string;
  district: string;
  acres: number;
  crops: string[];
}

export interface CaptureState {
  upperImage: string | null;
  canopyImage: string | null;
  undersideImage: string | null;
  selectedVariety: string;
  varietySource: 'ai' | 'ocr' | 'registry';
  selectedCrop: string;
}

export interface AppContextType {
  lang: 'en' | 'kn';
  setLang: (lang: 'en' | 'kn') => void;
  toggleLang: () => void;
  t: (key: string) => string;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  role: 'farmer' | 'expert';
  setRole: (r: 'farmer' | 'expert') => void;
  toggleRole: () => void;
  profile: UserProfile;
  setProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  capture: CaptureState;
  setCapture: React.Dispatch<React.SetStateAction<CaptureState>>;
  latestDiagnosis: any | null;
  setLatestDiagnosis: (diag: any) => void;
  appliedScenario: string | null;
  setAppliedScenario: (s: string | null) => void;
  activities: any[];
  addActivity: (act: any) => void;
  readAlertIds: Set<string>;
  markAlertRead: (id: string) => void;
  markAllAlertsRead: () => void;
  unreadAlertCount: number;
  mandiFlash: boolean;
  triggerMandiFlash: () => void;
  mandiData: any;
  setMandiData: (data: any) => void;
  firebaseUser: User | null;
  authToken: string | null;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<'en' | 'kn'>('en');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [role, setRole] = useState<'farmer' | 'expert'>('farmer');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  // Default demo farmer
  const [profile, setProfile] = useState<UserProfile>({
    name: 'Ramesh Gowda',
    village: 'Devihosur',
    taluk: 'Haveri',
    district: 'Haveri',
    acres: 3,
    crops: ['Paddy (BPT-5204)', 'Sugarcane (Co-86032)']
  });

  // Persistent capture state across Scan -> Variety -> Analysing -> Result
  const [capture, setCapture] = useState<CaptureState>({
    upperImage: null,
    canopyImage: null,
    undersideImage: null,
    selectedVariety: 'BPT-5204 (Samba Mahsuri)',
    varietySource: 'ai',
    selectedCrop: 'Paddy'
  });

  const [latestDiagnosis, setLatestDiagnosis] = useState<any | null>(null);
  const [appliedScenario, setAppliedScenario] = useState<string | null>(null);

  const [activities, setActivities] = useState<any[]>([
    { id: 'act_1', type: 'crop', name: 'Paddy BPT-5204', variety: 'Samba Mahsuri', area: '2.0 acres', sowMonth: 'June 2026', harvestMonth: 'November 2026', monthlyEstimate: 24000 },
    { id: 'act_2', type: 'crop', name: 'Sugarcane Co-86032', variety: 'Nayana', area: '1.0 acre', sowMonth: 'January 2026', harvestMonth: 'December 2026', monthlyEstimate: 35000 },
    { id: 'act_3', type: 'dairy', name: 'Dairy Buffaloes', variety: 'Murrah Cross', area: '2 head', monthlyEstimate: 12000 }
  ]);

  const [readAlertIds, setReadAlertIds] = useState<Set<string>>(new Set());
  const [mandiFlash, setMandiFlash] = useState<boolean>(false);
  const [mandiData, setMandiData] = useState<any>(null);

  const toggleLang = () => setLang(l => (l === 'en' ? 'kn' : 'en'));
  const toggleRole = () => setRole(r => (r === 'farmer' ? 'expert' : 'farmer'));

  const t = (key: string): string => {
    const dict = lang === 'kn' ? (knTranslations as any) : (enTranslations as any);
    return dict[key] || (enTranslations as any)[key] || key;
  };

  const addActivity = (act: any) => {
    setActivities(prev => [act, ...prev]);
  };

  const markAlertRead = (id: string) => {
    setReadAlertIds(prev => new Set([...prev, id]));
  };

  const markAllAlertsRead = () => {
    setReadAlertIds(new Set(['alert_weather_1', 'alert_pest_1', 'alert_govt_1']));
  };

  const unreadAlertCount = Math.max(0, 3 - readAlertIds.size);

  const triggerMandiFlash = () => {
    setMandiFlash(true);
    setTimeout(() => setMandiFlash(false), 1200);
  };

  // Initialize Firebase Auth session & token
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async user => {
      setFirebaseUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setAuthToken(token);
        } catch (_) {}
      }
    });

    // Auto-authenticate anonymously if enabled
    getAuthToken().then(token => setAuthToken(token)).catch(() => {});

    return () => unsub();
  }, []);

  // Poll or connect to real-time mandi updates
  useEffect(() => {
    const fetchMandi = async () => {
      try {
        const res = await fetch('/api/mandi/latest');
        if (res.ok) {
          const data = await res.json();
          setMandiData(data);
        }
      } catch (_) {}
    };
    fetchMandi();
    const interval = setInterval(fetchMandi, 4000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        darkMode,
        setDarkMode,
        role,
        setRole,
        toggleRole,
        profile,
        setProfile,
        capture,
        setCapture,
        latestDiagnosis,
        setLatestDiagnosis,
        appliedScenario,
        setAppliedScenario,
        activities,
        addActivity,
        readAlertIds,
        markAlertRead,
        markAllAlertsRead,
        unreadAlertCount,
        mandiFlash,
        triggerMandiFlash,
        mandiData,
        setMandiData,
        firebaseUser,
        authToken
      }}
    >
      <div className={darkMode ? 'dark' : ''}>{children}</div>
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
