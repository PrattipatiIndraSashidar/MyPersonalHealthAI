import {
  Activity,
  ArrowRight,
  Bell,
  Brain,
  Camera,
  Check,
  CheckCircle2,
  ChefHat,
  Droplets,
  Dumbbell,
  Footprints,
  LineChart as LineChartIcon,
  MessageSquareHeart,
  Moon,
  Ruler,
  Scale,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProgressRing } from '../components/ProgressRing.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta, translateUi } from '../shared/languages.ts';
import type {
  BodyMeasurementRecord,
  HealthProfile,
  MealItemRecord,
  NotificationItem,
  PageRoute,
  RecoveryStatusSummary,
  UserGoals,
  WorkoutPlanDay,
} from '../types/health.ts';

interface DashboardData {
  date: string;
  profile: HealthProfile;
  goals: UserGoals;
  hydrationCaution: string | null;
  consumed: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  waterConsumedMl: number;
  todaySteps: number;
  todayActiveMinutes: number;
  todayMeals: MealItemRecord[];
  todayWorkout: WorkoutPlanDay | null;
  workoutCompletedToday: boolean;
  latestSleep: { hoursSlept: number; qualityScore: number; sleepDate: string } | null;
  latestMeasurement?: BodyMeasurementRecord | null;
  weeklyVolumeKg?: number;
  recoveryStatus?: RecoveryStatusSummary | null;
  dailyCompletionPct: number;
  upcomingReminders?: NotificationItem[];
  aiSuggestions?: Array<{ title: string; detail: string; route: string }>;
  charts: {
    nutritionHistory: Array<{
      recordDate: string;
      calories: number;
      proteinG: number;
      weightKg: number | null;
    }>;
    hydration7d: Array<{ date: string; ml: number }>;
    walk7d: Array<{ date: string; steps: number }>;
    workoutSessions7d: Array<{ sessionDate: string; title: string; durationMinutes: number }>;
  };
}

const SLOT_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  mid_morning_snack: 'Mid-Morning Snack',
  lunch: 'Lunch',
  evening_snack: 'Evening Snack',
  dinner: 'Dinner',
};

export const DashboardPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const { user, preferredLanguage, refreshSession } = useAuth();
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [sleepHoursInput, setSleepHoursInput] = useState('7.5');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const langMeta = getLanguageMeta(preferredLanguage);

  const fetchDashboard = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
      if (res.profile) setWeightInput(String(res.profile.currentWeightKg));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const handleToggleMeal = async (mealId: number) => {
    setBusyAction(`meal-${mealId}`);
    try {
      await apiFetch(`/api/nutrition/items/${mealId}/toggle-complete`, { method: 'POST' });
      await fetchDashboard();
      showToast('Meal progress updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update meal.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickWater = async (amountMl: number) => {
    setBusyAction('water');
    try {
      await apiFetch('/api/hydration', {
        method: 'POST',
        body: JSON.stringify({ amountMl, note: 'Dashboard quick log' }),
      });
      await fetchDashboard();
      showToast(`Logged +${amountMl} ml of water.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log water.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompleteWorkout = async () => {
    if (!data?.todayWorkout) return;
    setBusyAction('workout');
    try {
      await apiFetch('/api/workouts/sessions', {
        method: 'POST',
        body: JSON.stringify({
          dayOfWeek: data.todayWorkout.dayOfWeek,
          title: data.todayWorkout.title,
          durationMinutes: 35,
          notes: 'Logged from Daily Dashboard',
        }),
      });
      await fetchDashboard();
      showToast('Workout session logged.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log workout.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(weightInput);
    if (!val || val < 30 || val > 250) return;
    setBusyAction('weight');
    try {
      await apiFetch('/api/weight', {
        method: 'POST',
        body: JSON.stringify({ weightKg: val }),
      });
      await refreshSession();
      await fetchDashboard();
      showToast(`Weight updated to ${val} kg.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = Number(sleepHoursInput);
    if (!hrs || hrs < 1 || hrs > 16) return;
    setBusyAction('sleep');
    try {
      await apiFetch('/api/sleep', {
        method: 'POST',
        body: JSON.stringify({ hoursSlept: hrs, qualityScore: 4 }),
      });
      await fetchDashboard();
      showToast(`Logged ${hrs} hrs of sleep.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadDemoHistory = async () => {
    setBusyAction('demo');
    try {
      await apiFetch('/api/demo/load-sample-history', { method: 'POST' });
      await fetchDashboard();
      showToast('7-day sample wellness history loaded.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 hm-glass rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 hm-glass rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="hm-glass rounded-2xl p-6 text-sm text-red-600 dark:text-red-300">
        {error || 'Dashboard unavailable.'}
      </div>
    );
  }

  const calPct = Math.min(100, Math.round((data.consumed.calories / data.goals.dailyCalories) * 100));
  const protPct = Math.min(100, Math.round((data.consumed.proteinG / data.goals.proteinG) * 100));
  const carbPct = Math.min(100, Math.round((data.consumed.carbsG / data.goals.carbsG) * 100));
  const fatPct = Math.min(100, Math.round((data.consumed.fatG / data.goals.fatG) * 100));

  const nutritionSeries = data.charts.nutritionHistory.map((r) => ({
    date: r.recordDate.slice(5),
    calories: r.calories,
    proteinG: r.proteinG,
    weightKg: r.weightKg,
  }));

  const gridStroke = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const tickStyle = { fill: isDark ? '#A6B5C8' : '#64748B', fontSize: 11 };
  const tooltipStyle = {
    backgroundColor: isDark ? '#101C2D' : '#FFFFFF',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0',
    color: isDark ? '#F5F8FC' : '#172B3A',
    borderRadius: '12px',
    fontSize: '12px',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Hero Readiness Overview with Circular Gauge */}
      <div className="hm-glass hm-card-ai rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex items-center gap-5">
          <ProgressRing
            value={data.dailyCompletionPct}
            max={100}
            size={92}
            strokeWidth={8}
            color="emerald"
            centerLabel={`${data.dailyCompletionPct}%`}
            centerSublabel={translateUi(preferredLanguage, 'label.dailyCompletion')}
            ariaLabel="Daily readiness completion"
          />
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1]">
              {data.date} · {data.profile.fitnessGoal.replace(/_/g, ' ')} · {data.profile.dietaryPreference.replace(/_/g, ' ')} · {langMeta.nativeName}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              Good day, {user?.name?.split(' ')[0] || 'Member'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
              {data.consumed.calories} / {data.goals.dailyCalories} kcal · {data.waterConsumedMl} ml water · {data.todaySteps.toLocaleString()} steps
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {data.charts.nutritionHistory.length < 3 && (
            <button
              type="button"
              disabled={busyAction === 'demo'}
              onClick={handleLoadDemoHistory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium hm-surface rounded-xl text-[#172B3A] dark:text-[#F5F8FC] hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
              <span>{busyAction === 'demo' ? 'Loading...' : 'Load 7-Day Demo Data'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap cursor-pointer"
          >
            <MessageSquareHeart className="w-3.5 h-3.5" />
            <span>{translateUi(preferredLanguage, 'action.askAi')}</span>
          </button>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('food-scanner')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            {translateUi(preferredLanguage, 'action.scanFood')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('protein')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <ChefHat className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            {translateUi(preferredLanguage, 'action.createRecipe')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <MessageSquareHeart className="w-4 h-4 text-[#0284C7] dark:text-[#39C6E6]" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            {translateUi(preferredLanguage, 'action.askAi')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('workouts')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <Dumbbell className="w-4 h-4 text-amber-500 dark:text-amber-400" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            {translateUi(preferredLanguage, 'action.startWorkout')}
          </span>
        </button>

        <button
          type="button"
          disabled={busyAction === 'water'}
          onClick={() => handleQuickWater(250)}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-sky-400/50 transition-colors cursor-pointer"
        >
          <Droplets className="w-4 h-4 text-[#0284C7] dark:text-[#39C6E6]" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            +250 ml Water
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('walking')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <Footprints className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            Walking Log
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <LineChartIcon className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            Reports
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memory')}
          className="hm-glass rounded-xl p-3 flex flex-col items-start gap-2 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors cursor-pointer"
        >
          <Brain className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] leading-tight">
            AI Memory
          </span>
        </button>
      </div>

      {/* Primary Circular Ring KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Calories & Protein */}
        <div className="hm-glass hm-card-nutrition rounded-2xl p-5 flex items-center gap-4">
          <ProgressRing
            value={data.consumed.calories}
            max={data.goals.dailyCalories}
            size={76}
            strokeWidth={7}
            color="emerald"
            centerLabel={`${calPct}%`}
            ariaLabel="Calorie target completion"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              {translateUi(preferredLanguage, 'label.calories')}
            </p>
            <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {data.consumed.calories}
              <span className="text-xs font-normal text-slate-500 dark:text-[#A6B5C8]">
                {' '}
                / {data.goals.dailyCalories}
              </span>
            </p>
            <p className="text-xs text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
              {data.consumed.proteinG}g / {data.goals.proteinG}g protein
            </p>
          </div>
        </div>

        {/* Hydration */}
        <div className="hm-glass hm-card-hydration rounded-2xl p-5 flex items-center gap-4">
          <ProgressRing
            value={data.waterConsumedMl}
            max={data.goals.waterTargetMl}
            size={76}
            strokeWidth={7}
            color="aqua"
            ariaLabel="Hydration target completion"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              {translateUi(preferredLanguage, 'label.water')}
            </p>
            <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {data.waterConsumedMl}
              <span className="text-xs font-normal text-slate-500 dark:text-[#A6B5C8]">
                {' '}
                / {data.goals.waterTargetMl} ml
              </span>
            </p>
            <button
              type="button"
              disabled={busyAction === 'water'}
              onClick={() => handleQuickWater(250)}
              className="px-2.5 py-1 text-[11px] font-semibold text-[#0284C7] dark:text-[#39C6E6] bg-sky-500/10 hover:bg-sky-500/20 rounded-lg cursor-pointer"
            >
              +250 ml
            </button>
          </div>
        </div>

        {/* Steps */}
        <div className="hm-glass hm-card-workout rounded-2xl p-5 flex items-center gap-4">
          <ProgressRing
            value={data.todaySteps}
            max={data.goals.stepTarget}
            size={76}
            strokeWidth={7}
            color="amber"
            ariaLabel="Daily steps target completion"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              {translateUi(preferredLanguage, 'label.steps')}
            </p>
            <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {data.todaySteps.toLocaleString()}
              <span className="text-xs font-normal text-slate-500 dark:text-[#A6B5C8]">
                {' '}
                / {data.goals.stepTarget.toLocaleString()}
              </span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('walking')}
              className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Log steps
            </button>
          </div>
        </div>

        {/* Weight & Body Goal */}
        <div className="hm-glass hm-card-sleep rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#A6B5C8]">
            <span>Weight &amp; Target</span>
            <Scale className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {data.profile.currentWeightKg} kg
            </span>
            <span className="text-xs text-slate-500 dark:text-[#A6B5C8] font-mono-num">
              / Goal {data.profile.targetWeightKg} kg
            </span>
          </div>
          <form onSubmit={handleLogWeight} className="flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-20 px-2.5 py-1 text-xs hm-input rounded-lg font-mono-num"
              aria-label="Update current weight in kg"
            />
            <button
              type="submit"
              disabled={busyAction === 'weight'}
              className="px-2.5 py-1 text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg cursor-pointer"
            >
              Log kg
            </button>
          </form>
        </div>
      </div>

      {/* Proactive AI Suggestions & Upcoming Reminders */}
      {((data.aiSuggestions && data.aiSuggestions.length > 0) ||
        (data.upcomingReminders && data.upcomingReminders.length > 0)) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 hm-glass hm-card-ai rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                AI Next-Step Suggestions
              </h3>
              <Sparkles className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(data.aiSuggestions ?? []).map((sug, idx) => (
                <button
                  key={`${sug.title}-${idx}`}
                  type="button"
                  onClick={() => onNavigate(sug.route as PageRoute)}
                  className="hm-surface rounded-xl p-3.5 text-left hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-bold text-[#172B3A] dark:text-[#F5F8FC]">{sug.title}</p>
                    <p className="text-[11px] text-slate-600 dark:text-[#A6B5C8] mt-1 leading-relaxed">
                      {sug.detail}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 hm-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0284C7] dark:text-[#39C6E6]" />
                <span>Upcoming Reminders</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] hover:underline cursor-pointer"
              >
                Manage &amp; Snooze
              </button>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-white/10">
              {(data.upcomingReminders ?? []).slice(0, 3).map((rem) => (
                <div key={rem.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#172B3A] dark:text-[#F5F8FC] truncate">{rem.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8] capitalize truncate">
                      {rem.kind.replace(/_/g, ' ')}
                      {rem.snoozedUntil ? ' · Snoozed' : ''}
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-500 dark:text-[#A6B5C8] shrink-0">
                    {rem.scheduledTime}
                  </span>
                </div>
              ))}
              {(data.upcomingReminders ?? []).length === 0 && (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-4">
                  All active reminders are complete or paused.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Macro Breakdown Strip + Sleep Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 hm-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Macronutrient Progress Today
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('macros')}
              className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] hover:underline cursor-pointer"
            >
              Open Macro Calculator
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-[#F5F8FC]">Protein</span>
                <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                  {data.consumed.proteinG} / {data.goals.proteinG} g
                </span>
              </div>
              <div className="h-2 bg-slate-200/70 dark:bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#0F9F76] dark:bg-[#20D6A1]" style={{ width: `${protPct}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-[#F5F8FC]">Carbohydrates</span>
                <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                  {data.consumed.carbsG} / {data.goals.carbsG} g
                </span>
              </div>
              <div className="h-2 bg-slate-200/70 dark:bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#0284C7] dark:bg-[#39C6E6]" style={{ width: `${carbPct}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-[#F5F8FC]">Total Fats</span>
                <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                  {data.consumed.fatG} / {data.goals.fatG} g
                </span>
              </div>
              <div className="h-2 bg-slate-200/70 dark:bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 dark:bg-amber-400" style={{ width: `${fatPct}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 hm-glass hm-card-sleep rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Sleep &amp; Recovery
            </h3>
            <Moon className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          </div>
          <p className="text-xs text-slate-600 dark:text-[#A6B5C8]">
            Target: <span className="font-mono-num font-semibold">{data.profile.sleepTargetHours} hrs</span> ({data.profile.bedtime} – {data.profile.wakeTime})
          </p>
          {data.latestSleep ? (
            <p className="text-sm text-[#172B3A] dark:text-[#F5F8FC]">
              Last logged: <span className="font-mono-num font-bold">{data.latestSleep.hoursSlept} hrs</span> on{' '}
              {data.latestSleep.sleepDate}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">No sleep logged yet. Record last night below.</p>
          )}
          {data.recoveryStatus && (
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
              <span className="capitalize font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                Recovery: {data.recoveryStatus.status.replace(/_/g, ' ')}
              </span>
              <span className="font-mono-num text-slate-500 dark:text-[#A6B5C8]">
                ({data.recoveryStatus.sessionsLast7Days} sessions/7d)
              </span>
            </p>
          )}
          {data.latestMeasurement && (
            <p className="text-xs text-slate-600 dark:text-[#A6B5C8] flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
              <span className="font-mono-num">
                Waist {data.latestMeasurement.waistCm ?? '—'} cm · BF{' '}
                {data.latestMeasurement.bodyFatPct !== null ? `${data.latestMeasurement.bodyFatPct}%` : '—'}
              </span>
            </p>
          )}
          <form onSubmit={handleLogSleep} className="flex items-center gap-2 pt-1">
            <input
              type="number"
              step="0.5"
              min={1}
              max={15}
              value={sleepHoursInput}
              onChange={(e) => setSleepHoursInput(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-xs hm-input rounded-lg font-mono-num"
              aria-label="Hours slept"
            />
            <button
              type="submit"
              disabled={busyAction === 'sleep'}
              className="px-3 py-1.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#172B3A] dark:bg-[#20D6A1] hover:opacity-90 rounded-lg cursor-pointer"
            >
              Log Sleep
            </button>
          </form>
        </div>
      </div>

      {/* Interactive Daily Checklist: Today's Meals & Today's Workout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 hm-glass hm-card-nutrition rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Today’s Meal Checklist
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('nutrition')}
              className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] hover:underline cursor-pointer"
            >
              Full Meal Plan &amp; Ingredients
            </button>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {data.todayMeals.map((meal) => (
              <div key={meal.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-[#7E90A6]">{SLOT_LABELS[meal.slot] || meal.slot}</p>
                  <p
                    className={`text-sm font-medium truncate ${
                      meal.completed
                        ? 'line-through text-slate-400 dark:text-[#7E90A6]'
                        : 'text-[#172B3A] dark:text-[#F5F8FC]'
                    }`}
                  >
                    {meal.foodName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                    {meal.calories} kcal · {meal.proteinG}g P · {meal.carbsG}g C · {meal.fatG}g F
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction === `meal-${meal.id}`}
                  onClick={() => handleToggleMeal(meal.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                    meal.completed
                      ? 'bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                      : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{meal.completed ? 'Completed' : 'Mark Done'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 hm-glass hm-card-workout rounded-2xl p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                Today’s Workout
              </h3>
              <Dumbbell className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            </div>

            {data.todayWorkout ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-[#0F9F76] dark:text-[#20D6A1] font-medium capitalize">
                    {data.todayWorkout.dayOfWeek} · {data.todayWorkout.focusArea}
                  </p>
                  <p className="font-display text-lg font-semibold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
                    {data.todayWorkout.title}
                  </p>
                </div>

                {data.todayWorkout.exercisesList.length === 0 ? (
                  <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
                    Scheduled muscle recovery and rest day. Focus on hydration, light stretching, and 7.5+ hours of sleep.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-[#A6B5C8]">
                    {data.todayWorkout.exercisesList.map((ex) => (
                      <li
                        key={ex.exerciseSlug}
                        className="flex items-center justify-between py-1.5 border-b border-slate-200/70 dark:border-white/10"
                      >
                        <span className="font-medium text-[#172B3A] dark:text-[#F5F8FC]">{ex.name}</span>
                        <span className="font-mono-num text-slate-500 dark:text-[#A6B5C8]">
                          {ex.sets} × {ex.reps}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-[#A6B5C8]">No workout scheduled.</p>
            )}
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-slate-200/70 dark:border-white/10">
            <button
              type="button"
              disabled={busyAction === 'workout' || data.workoutCompletedToday}
              onClick={handleCompleteWorkout}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
                data.workoutCompletedToday
                  ? 'bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                  : 'bg-[#0F9F76] dark:bg-[#20D6A1] text-white dark:text-[#08111F] hover:opacity-90'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{data.workoutCompletedToday ? 'Session Logged Today' : 'Complete Today’s Session'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('workouts')}
              className="px-3.5 py-2 text-xs font-medium hm-surface text-slate-700 dark:text-[#F5F8FC] rounded-xl whitespace-nowrap cursor-pointer"
            >
              View Plan
            </button>
          </div>
        </div>
      </div>

      {/* Dual-Theme Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Calorie &amp; Protein Consumption Trend
          </h3>
          {nutritionSeries.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-12 text-center">
              Mark meals as completed or load 7-day sample data to view your calorie &amp; protein chart.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={nutritionSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={tickStyle} />
                  <YAxis tick={tickStyle} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="calories"
                    name="Calories (kcal)"
                    fill={isDark ? '#20D6A1' : '#0F9F76'}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            7-Day Hydration Trend
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.hydration7d}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="date" tick={tickStyle} />
                <YAxis tick={tickStyle} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="ml"
                  name="Water (ml)"
                  stroke={isDark ? '#39C6E6' : '#0284C7'}
                  fill={isDark ? 'rgba(57,198,230,0.18)' : 'rgba(2,132,199,0.16)'}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Weight History (kg)
          </h3>
          {nutritionSeries.filter((n) => n.weightKg).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-12 text-center">
              Log your current weight above to start tracking your weight trend.
            </p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={nutritionSeries.filter((n) => n.weightKg)}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={tickStyle} />
                  <YAxis domain={['auto', 'auto']} tick={tickStyle} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="Weight (kg)"
                    stroke={isDark ? '#20D6A1' : '#0F9F76'}
                    strokeWidth={2.5}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Daily Steps History
          </h3>
          {data.charts.walk7d.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-12 text-center">
              Log your daily steps in the Walking Tracker to build your activity chart.
            </p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.walk7d}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={tickStyle} />
                  <YAxis tick={tickStyle} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="steps"
                    name="Steps"
                    fill={isDark ? '#FBBF24' : '#D97706'}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
