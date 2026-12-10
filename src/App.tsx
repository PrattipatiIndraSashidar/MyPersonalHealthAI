import React, { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ExerciseLibraryPage } from './pages/ExerciseLibraryPage.tsx';
import { FoodDatabasePage } from './pages/FoodDatabasePage.tsx';
import { FoodScannerPage } from './pages/FoodScannerPage.tsx';
import { HydrationPage } from './pages/HydrationPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { MacroCalculatorPage } from './pages/MacroCalculatorPage.tsx';
import { MemoryPage } from './pages/MemoryPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { NutritionPage } from './pages/NutritionPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { PrivacyPage } from './pages/PrivacyPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { ProteinAgentPage } from './pages/ProteinAgentPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { WalkingPage } from './pages/WalkingPage.tsx';
import { WorkoutPlannerPage } from './pages/WorkoutPlannerPage.tsx';
import type { PageRoute } from './types/health.ts';

const HealthMateRouter: React.FC = () => {
  const { loading, user, profile, preferences } = useAuth();
  const { setThemePreference } = useTheme();
  const [route, setRoute] = useState<PageRoute>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  useEffect(() => {
    if (preferences?.themePreference) {
      setThemePreference(preferences.themePreference);
    }
  }, [preferences?.themePreference, setThemePreference]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (route !== 'landing' && route !== 'auth') {
        setRoute('landing');
      }
      return;
    }

    if (profile && !profile.onboardingCompleted) {
      if (route === 'landing' || route === 'auth') {
        setRoute('onboarding');
      }
      return;
    }

    if (route === 'landing' || route === 'auth' || route === 'onboarding') {
      setRoute('dashboard');
    }
  }, [loading, user, profile, route]);

  if (loading) {
    return (
      <div className="min-h-screen hm-atmosphere flex items-center justify-center">
        <div className="hm-glass px-6 py-4 rounded-2xl text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC]">
          Loading HealthMate AI...
        </div>
      </div>
    );
  }

  if (!user) {
    if (route === 'auth') {
      return (
        <AuthPage
          initialMode={authMode}
          onBackLanding={() => setRoute('landing')}
          onSuccess={() => setRoute('onboarding')}
        />
      );
    }
    return (
      <LandingPage
        onGetStarted={() => {
          setAuthMode('register');
          setRoute('auth');
        }}
        onSignIn={() => {
          setAuthMode('login');
          setRoute('auth');
        }}
      />
    );
  }

  if (route === 'onboarding') {
    return <OnboardingPage onComplete={() => setRoute('dashboard')} />;
  }

  return (
    <AppShell activeRoute={route} onNavigate={setRoute}>
      {route === 'dashboard' && <DashboardPage onNavigate={setRoute} />}
      {route === 'nutrition' && <NutritionPage onNavigate={setRoute} />}
      {route === 'food-scanner' && <FoodScannerPage onNavigate={setRoute} />}
      {route === 'protein' && <ProteinAgentPage onNavigate={setRoute} />}
      {route === 'foods' && <FoodDatabasePage />}
      {route === 'macros' && <MacroCalculatorPage />}
      {route === 'workouts' && <WorkoutPlannerPage onNavigate={setRoute} />}
      {route === 'exercises' && <ExerciseLibraryPage />}
      {route === 'hydration' && <HydrationPage />}
      {route === 'walking' && <WalkingPage />}
      {route === 'assistant' && <AssistantPage onNavigate={setRoute} />}
      {route === 'reports' && <ReportsPage />}
      {route === 'memory' && <MemoryPage onNavigate={setRoute} />}
      {route === 'notifications' && <NotificationsPage />}
      {route === 'profile' && <ProfilePage />}
      {route === 'privacy' && <PrivacyPage />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <HealthMateRouter />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
