import {
  Activity,
  Apple,
  Bell,
  Bot,
  Brain,
  Calculator,
  Camera,
  ChefHat,
  Database,
  Droplets,
  Dumbbell,
  FileBarChart2,
  Footprints,
  Globe,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { SUPPORTED_LANGUAGES, translateUi } from '../shared/languages.ts';
import type { LanguageCode, PageRoute } from '../types/health.ts';

interface NavGroup {
  label: string;
  items: Array<{
    route: PageRoute;
    labelKey:
      | 'nav.dashboard'
      | 'nav.assistant'
      | 'nav.nutrition'
      | 'nav.foodScanner'
      | 'nav.protein'
      | 'nav.foods'
      | 'nav.macros'
      | 'nav.workouts'
      | 'nav.exercises'
      | 'nav.hydration'
      | 'nav.walking'
      | 'nav.reports'
      | 'nav.memory'
      | 'nav.notifications'
      | 'nav.profile'
      | 'nav.privacy';
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Daily Companion',
    items: [
      { route: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      { route: 'assistant', labelKey: 'nav.assistant', icon: Bot },
    ],
  },
  {
    label: 'Nutrition & Macros',
    items: [
      { route: 'nutrition', labelKey: 'nav.nutrition', icon: Apple },
      { route: 'food-scanner', labelKey: 'nav.foodScanner', icon: Camera },
      { route: 'protein', labelKey: 'nav.protein', icon: ChefHat },
      { route: 'foods', labelKey: 'nav.foods', icon: Database },
      { route: 'macros', labelKey: 'nav.macros', icon: Calculator },
    ],
  },
  {
    label: 'Fitness & Recovery',
    items: [
      { route: 'workouts', labelKey: 'nav.workouts', icon: Dumbbell },
      { route: 'exercises', labelKey: 'nav.exercises', icon: Activity },
      { route: 'hydration', labelKey: 'nav.hydration', icon: Droplets },
      { route: 'walking', labelKey: 'nav.walking', icon: Footprints },
    ],
  },
  {
    label: 'Insights & Account',
    items: [
      { route: 'reports', labelKey: 'nav.reports', icon: FileBarChart2 },
      { route: 'memory', labelKey: 'nav.memory', icon: Brain },
      { route: 'notifications', labelKey: 'nav.notifications', icon: Bell },
      { route: 'profile', labelKey: 'nav.profile', icon: User },
      { route: 'privacy', labelKey: 'nav.privacy', icon: ShieldCheck },
    ],
  },
];

const ROUTE_TITLE_KEYS: Record<PageRoute, string> = {
  landing: 'Welcome',
  auth: 'Sign In',
  onboarding: 'Health Onboarding',
  dashboard: 'nav.dashboard',
  nutrition: 'nav.nutrition',
  'food-scanner': 'nav.foodScanner',
  protein: 'nav.protein',
  foods: 'nav.foods',
  macros: 'nav.macros',
  workouts: 'nav.workouts',
  exercises: 'nav.exercises',
  hydration: 'nav.hydration',
  walking: 'nav.walking',
  assistant: 'nav.assistant',
  reports: 'nav.reports',
  memory: 'nav.memory',
  notifications: 'nav.notifications',
  profile: 'nav.profile',
  privacy: 'nav.privacy',
};

export const AppShell: React.FC<{
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  children: React.ReactNode;
}> = ({ activeRoute, onNavigate, children }) => {
  const { user, profile, preferredLanguage, updatePreferences, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: PageRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  const handleLanguageChange = async (code: LanguageCode) => {
    try {
      await updatePreferences({ preferredLanguage: code });
      const meta = SUPPORTED_LANGUAGES.find((l) => l.code === code);
      showToast(`Language switched to ${meta?.name || code} (${meta?.nativeName || ''})`, 'info');
    } catch {
      showToast('Could not save language preference right now.', 'error');
    }
  };

  const handleThemeToggle = () => {
    const nextPref = isDark ? 'light' : 'dark';
    toggleTheme();
    void updatePreferences({ themePreference: nextPref }).catch(() => {});
  };

  const activeTitleKey = ROUTE_TITLE_KEYS[activeRoute];
  const headerTitle = activeTitleKey.startsWith('nav.')
    ? translateUi(preferredLanguage, activeTitleKey as Parameters<typeof translateUi>[1])
    : activeTitleKey;

  return (
    <div className="min-h-screen hm-atmosphere text-[#172B3A] dark:text-[#F5F8FC] flex">
      {/* Desktop Glass Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 bg-white/85 dark:bg-[#101C2D]/90 backdrop-blur-xl border-r border-slate-200/80 dark:border-white/10 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200/80 dark:border-white/10">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 dark:bg-[#20D6A1]/15 border border-emerald-500/30 dark:border-[#20D6A1]/30 flex items-center justify-center shrink-0">
            <HeartPulse className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
          </div>
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="font-display text-base font-bold tracking-tight text-[#172B3A] dark:text-[#F5F8FC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            HealthMate AI
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Workspace navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#7E90A6]">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleNav(item.route)}
                      className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-emerald-500/12 dark:bg-[#20D6A1]/15 text-[#0F9F76] dark:text-[#20D6A1] shadow-xs'
                          : 'text-slate-600 dark:text-[#A6B5C8] hover:bg-slate-100/80 dark:hover:bg-white/5 hover:text-[#172B3A] dark:hover:text-[#F5F8FC]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{translateUi(preferredLanguage, item.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3 mb-3">
            <img
              src="/src/assets/images/avatar_wellness_member_1796493278920.jpg"
              alt={user?.name || 'Member profile'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-white/15 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                {user?.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] truncate">
                {profile?.country || 'India'} · {preferredLanguage}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#101C2D] h-full flex flex-col border-r border-slate-200 dark:border-white/10 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/10">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
                <span className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                  HealthMate AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white rounded-lg"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#7E90A6]">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeRoute === item.route;
                      return (
                        <button
                          key={item.route}
                          type="button"
                          onClick={() => handleNav(item.route)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-xl transition-colors ${
                            active
                              ? 'bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                              : 'text-slate-600 dark:text-[#A6B5C8] hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{translateUi(preferredLanguage, item.labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-[#E2E8F0] bg-slate-100 dark:bg-white/5 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        <header className="h-16 bg-white/80 dark:bg-[#101C2D]/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 px-4 sm:px-8 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white rounded-xl"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-[#7E90A6] hidden md:inline">HealthMate AI</span>
              <span className="text-slate-300 dark:text-white/20 hidden md:inline">/</span>
              <h1 className="font-display font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* 12-Language Header Switcher */}
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hm-input text-xs cursor-pointer">
              <Globe className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1] shrink-0" />
              <select
                value={preferredLanguage}
                onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
                aria-label="Preferred application language"
                className="bg-transparent text-xs font-medium text-[#172B3A] dark:text-[#F5F8FC] focus:outline-none cursor-pointer max-w-[110px] sm:max-w-[140px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-white dark:bg-[#101C2D] text-[#172B3A] dark:text-[#F5F8FC]"
                  >
                    {lang.nativeName} ({lang.name})
                  </option>
                ))}
              </select>
            </label>

            {/* Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
              title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
              className="p-2 rounded-xl hm-input hover:border-emerald-500/50 text-slate-600 dark:text-[#A6B5C8] hover:text-[#0F9F76] dark:hover:text-[#20D6A1] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!user?.emailVerified && (
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                Verify Email
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNav('assistant')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] hover:bg-[#0B8562] dark:bg-[#20D6A1] dark:hover:bg-[#3CE6B5] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{translateUi(preferredLanguage, 'action.askAi')}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 pt-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 h-16 bg-white/90 dark:bg-[#101C2D]/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-white/10 z-30 flex items-center justify-around px-2"
      >
        {[
          { route: 'dashboard' as PageRoute, label: 'Home', icon: LayoutDashboard },
          { route: 'assistant' as PageRoute, label: 'AI Coach', icon: Bot },
          { route: 'food-scanner' as PageRoute, label: 'Scan', icon: Camera },
          { route: 'workouts' as PageRoute, label: 'Workouts', icon: Dumbbell },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeRoute === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => handleNav(tab.route)}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                active
                  ? 'text-[#0F9F76] dark:text-[#20D6A1]'
                  : 'text-slate-500 dark:text-[#A6B5C8]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium text-slate-500 dark:text-[#A6B5C8] cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
};
