import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomeScreen } from './pages/HomeScreen';
import { LeafCameraScreen } from './pages/LeafCameraScreen';
import { VarietySelectionScreen } from './pages/VarietySelectionScreen';
import { AnalysingScreen } from './pages/AnalysingScreen';
import { DiagnosisResultScreen } from './pages/DiagnosisResultScreen';
import { DiagnosisHistoryScreen } from './pages/DiagnosisHistoryScreen';
import { FarmPlanScreen } from './pages/FarmPlanScreen';
import { AddActivityScreen } from './pages/AddActivityScreen';
import { ScenarioCompareScreen } from './pages/ScenarioCompareScreen';
import { MarketScreen } from './pages/MarketScreen';
import { AlertsScreen } from './pages/AlertsScreen';
import { ExpertPortalScreen } from './pages/ExpertPortalScreen';
import { ExpertConsentDialog } from './pages/ExpertConsentDialog';
import { SettingsScreen } from './pages/SettingsScreen';
import { OpsDashboard } from './pages/OpsDashboard';
import { OnboardingFlow } from './pages/OnboardingFlow';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/scan" element={<LeafCameraScreen />} />
          <Route path="/variety" element={<VarietySelectionScreen />} />
          <Route path="/analysing" element={<AnalysingScreen />} />
          <Route path="/diagnosis/:id" element={<DiagnosisResultScreen />} />
          <Route path="/history" element={<DiagnosisHistoryScreen />} />
          <Route path="/plan" element={<FarmPlanScreen />} />
          <Route path="/plan/add" element={<AddActivityScreen />} />
          <Route path="/scenarios" element={<ScenarioCompareScreen />} />
          <Route path="/market" element={<MarketScreen />} />
          <Route path="/alerts" element={<AlertsScreen />} />
          <Route path="/expert" element={<ExpertPortalScreen />} />
          <Route path="/expert/consent" element={<ExpertConsentDialog />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="/ops" element={<OpsDashboard />} />
          <Route path="/onboarding" element={<OnboardingFlow />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
};
