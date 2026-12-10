import { ArrowRight, Check, Moon, ShieldCheck, Sun } from 'lucide-react';
import React from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

export const LandingPage: React.FC<{
  onGetStarted: () => void;
  onSignIn: () => void;
}> = ({ onGetStarted, onSignIn }) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen hm-atmosphere text-[#172B3A] dark:text-[#F5F8FC]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 hm-glass border-b border-slate-200/70 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#172B3A] dark:text-[#F5F8FC] whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#20D6A1] to-[#39C6E6] inline-flex items-center justify-center text-[#08111F] text-xs font-extrabold">
              H
            </span>
            <span>HealthMate AI</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-[#A6B5C8]">
            <a href="#nutrition" className="hover:text-[#172B3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Nutrition
            </a>
            <a href="#workouts" className="hover:text-[#172B3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workouts
            </a>
            <a href="#hydration" className="hover:text-[#172B3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Hydration
            </a>
            <a href="#safety" className="hover:text-[#172B3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Safety
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark or light theme"
              className="p-2 rounded-lg hm-surface text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#172B3A] dark:bg-[#20D6A1] hover:opacity-90 rounded-lg transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <section id="top" className="max-w-7xl mx-auto px-6 pt-12 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#0F9F76] dark:text-[#20D6A1]">
              Personal Healthcare &amp; Fitness Companion · India &amp; Global · 12 Languages
            </p>
            <h1
              className="font-display font-bold tracking-tight text-[#172B3A] dark:text-[#F5F8FC] leading-[1.12]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Daily nutrition, workouts, and hydration built around your real life.
            </h1>
            <p className="text-base text-slate-600 dark:text-[#A6B5C8] leading-relaxed max-w-xl">
              HealthMate AI pairs verified Indian and international food composition data with a coordinated 16-agent multilingual wellness system. Track exact grams, macros, water, steps, sleep, and strength progression safely.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <span>Create Free Health Profile</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-3 text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC] hm-glass hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In to Existing Account
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full h-full min-h-[300px] rounded-2xl overflow-hidden hm-glass p-1.5">
              <img
                src="/src/assets/images/hero_healthmate_wellness_1796493277384.jpg"
                alt="Balanced Indian wellness bowl with steamed idli, sprouted moong, roasted paneer, and fresh water"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column quantitative proof strip below hero split */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 hm-glass rounded-2xl p-6">
          <div>
            <p className="font-mono-num text-2xl font-semibold text-[#172B3A] dark:text-[#F5F8FC]">IFCT + USDA</p>
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-1">
              Verified food composition values—never LLM-invented macros
            </p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-semibold text-[#0F9F76] dark:text-[#20D6A1]">16 AI Agents</p>
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-1">
              Coordinated nutrition, food scan, fitness, lab, sleep &amp; safety routing
            </p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-semibold text-[#0284C7] dark:text-[#39C6E6]">12 Languages</p>
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-1">
              English + 11 Indian languages with voice &amp; reviewed emergency notices
            </p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-semibold text-[#172B3A] dark:text-[#F5F8FC]">100% Isolated</p>
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-1">
              Personalization controls, audit trail, JSON export &amp; medical safety guards
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="nutrition" className="max-w-7xl mx-auto px-6 py-12 space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold text-[#172B3A] dark:text-[#F5F8FC] tracking-tight">
            01. Everyday Indian &amp; Global Precision Nutrition
          </h2>
          <p className="text-slate-600 dark:text-[#A6B5C8] mt-2">
            Every meal plan breaks down Breakfast, Mid-Morning Snack, Lunch, Evening Snack, and Dinner with exact ingredient weights in grams and millilitres.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 hm-glass hm-card-nutrition rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[16/9] overflow-hidden">
              <img
                src="/src/assets/images/meal_protein_breakfast_1796493277518.jpg"
                alt="Rolled oats bowl with sliced banana, almonds, berries, and milk"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  Oats, Milk, Banana &amp; Almond Bowl
                </h3>
                <span className="font-mono-num text-sm font-medium text-[#0F9F76] dark:text-[#20D6A1]">
                  459 kcal · 16.2g Protein
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
                Oats 50 g · Toned Milk 200 ml · Banana 100 g · Almonds 10 g · Iron 2.8 mg · Calcium 265 mg
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-600 dark:text-[#A6B5C8]">
                <span>Idli &amp; Sambar</span>
                <span>Ragi Dosa</span>
                <span>Palak Paneer &amp; Dal</span>
                <span>Tandoori Chicken</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div id="workouts" className="hm-glass hm-card-workout rounded-2xl overflow-hidden flex-1 flex flex-col">
              <div className="aspect-[16/9] overflow-hidden">
                <img
                  src="/src/assets/images/workout_studio_training_1796493278652.jpg"
                  alt="Minimalist daylight fitness studio with dumbbells and training mat"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <h3 className="font-display text-lg font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  02. Adaptive Gym &amp; Home Workouts
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
                  Monday-to-Sunday schedules adapted for gym access, home dumbbells, rest timers, recovery days, and joint mobility limits.
                </p>
              </div>
            </div>

            <div id="hydration" className="hm-glass hm-card-hydration rounded-2xl p-6 flex items-center gap-5">
              <img
                src="/src/assets/images/hydration_morning_glass_1796493278144.jpg"
                alt="Clear glass carafe of fresh water with morning sunlight"
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-xl object-cover border border-slate-200/70 dark:border-white/10 shrink-0"
              />
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  03. Climate &amp; Condition-Aware Hydration
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
                  Adjusts water goals for activity and local heat—with mandatory medical cautions for kidney or heart fluid restrictions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Clinical Safety Commitments */}
      <section id="safety" className="max-w-7xl mx-auto px-6 py-12">
        <div className="bg-[#0F1E32] dark:bg-[#101C2D] border border-slate-800 dark:border-white/10 text-white rounded-2xl p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-lg">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2 text-[#20D6A1] text-sm font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>Healthcare Safety Architecture</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Designed for safe guidance, never diagnostic guesswork.
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed max-w-2xl">
              HealthMate AI screens for emergency red-flag symptoms with reviewed static notices across all 12 languages, enforces dietary allergen exclusions, prevents extreme calorie or protein targets, and keeps your personal health records isolated and exportable.
            </p>
          </div>
          <div className="lg:col-span-5 space-y-3 text-sm text-slate-200">
            <div className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-[#20D6A1] mt-0.5 shrink-0" />
              <span>Emergency symptom screening prioritizes immediate medical care</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-[#20D6A1] mt-0.5 shrink-0" />
              <span>Doctor visit preparation questions without diagnosing or prescribing</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-[#20D6A1] mt-0.5 shrink-0" />
              <span>Personalization toggle, audit history, JSON export, and account deletion</span>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/70 dark:border-white/10 hm-glass mt-8">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#A6B5C8]">
          <span className="font-display font-semibold text-[#172B3A] dark:text-[#F5F8FC]">HealthMate AI</span>
          <span>Educational wellness platform · Not a substitute for licensed medical care.</span>
        </div>
      </footer>
    </div>
  );
};
