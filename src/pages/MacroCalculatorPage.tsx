import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../context/ThemeContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { HealthProfile, UserGoals } from '../types/health.ts';

interface MacroSummaryResponse {
  profile: HealthProfile;
  goals: UserGoals;
  consumed: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    ironMg: number;
    calciumMg: number;
    vitaminCMg: number;
    potassiumMg: number;
  };
  records30d: Array<{
    recordDate: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }>;
}

export const MacroCalculatorPage: React.FC = () => {
  const { isDark } = useTheme();
  const [data, setData] = useState<MacroSummaryResponse | null>(null);
  const [chartPeriod, setChartPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [simWeight, setSimWeight] = useState(70);
  const [simHeight, setSimHeight] = useState(170);
  const [simAge, setSimAge] = useState(28);
  const [simSex, setSimSex] = useState('male');
  const [simActivity, setSimActivity] = useState('moderately_active');
  const [simGoal, setSimGoal] = useState('general_fitness');
  const [simResult, setSimResult] = useState<{
    dailyCalories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    bmr: number;
    tdee: number;
    formulaNotes: string;
  } | null>(null);

  useEffect(() => {
    apiFetch<MacroSummaryResponse>('/api/macros/summary')
      .then((res) => {
        setData(res);
        if (res.profile) {
          setSimWeight(res.profile.currentWeightKg);
          setSimHeight(res.profile.heightCm);
          setSimAge(res.profile.age);
          setSimSex(res.profile.biologicalSex);
          setSimActivity(res.profile.activityLevel);
          setSimGoal(res.profile.fitnessGoal);
        }
      })
      .catch(console.error);
  }, []);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ calculated: NonNullable<typeof simResult> }>('/api/macros/simulate', {
      method: 'POST',
      body: JSON.stringify({
        age: Number(simAge),
        heightCm: Number(simHeight),
        currentWeightKg: Number(simWeight),
        targetWeightKg: Number(simWeight),
        biologicalSex: simSex,
        activityLevel: simActivity,
        fitnessGoal: simGoal,
      }),
    });
    setSimResult(res.calculated);
  };

  if (!data) {
    return <div className="h-40 hm-glass rounded-2xl animate-pulse" />;
  }

  const macroRows = [
    { name: 'Calories', target: data.goals.dailyCalories, consumed: Math.round(data.consumed.calories), unit: 'kcal' },
    { name: 'Protein', target: data.goals.proteinG, consumed: Math.round(data.consumed.proteinG), unit: 'g' },
    { name: 'Carbohydrates', target: data.goals.carbsG, consumed: Math.round(data.consumed.carbsG), unit: 'g' },
    { name: 'Total Fats', target: data.goals.fatG, consumed: Math.round(data.consumed.fatG), unit: 'g' },
    { name: 'Dietary Fiber', target: data.goals.fiberG, consumed: Math.round(data.consumed.fiberG), unit: 'g' },
  ];

  const slicedRecords =
    chartPeriod === 'daily'
      ? data.records30d.slice(-1)
      : chartPeriod === 'weekly'
      ? data.records30d.slice(-7)
      : data.records30d;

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
    <div className="space-y-6">
      <div className="hm-glass hm-card-nutrition rounded-2xl p-6 space-y-2">
        <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
          Protein &amp; Macronutrient Calculator
        </h2>
        <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">{data.goals.formulaNotes}</p>
      </div>

      {/* Target vs Consumed vs Remaining Table */}
      <div className="hm-glass rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                <th className="px-5 py-3 font-medium">Nutrient</th>
                <th className="px-5 py-3 font-medium text-right">Daily Target</th>
                <th className="px-5 py-3 font-medium text-right">Consumed</th>
                <th className="px-5 py-3 font-medium text-right">Remaining</th>
                <th className="px-5 py-3 font-medium text-right">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
              {macroRows.map((row) => {
                const remaining = Math.max(0, row.target - row.consumed);
                const pct = row.target > 0 ? Math.min(100, Math.round((row.consumed / row.target) * 100)) : 0;
                return (
                  <tr key={row.name}>
                    <td className="px-5 py-3.5 font-semibold text-sm text-[#172B3A] dark:text-[#F5F8FC]">
                      {row.name}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                      {row.target} {row.unit}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                      {row.consumed} {row.unit}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      {remaining} {row.unit}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                      {pct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Micronutrients & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Key Micronutrients Today
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-600 dark:text-[#A6B5C8]">Iron (ICMR RDA ~19–29 mg)</span>
              <span className="font-mono-num font-semibold">{data.consumed.ironMg.toFixed(1)} mg</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-600 dark:text-[#A6B5C8]">Calcium (RDA ~1000 mg)</span>
              <span className="font-mono-num font-semibold">{Math.round(data.consumed.calciumMg)} mg</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-600 dark:text-[#A6B5C8]">Vitamin C (RDA ~65–80 mg)</span>
              <span className="font-mono-num font-semibold">{data.consumed.vitaminCMg.toFixed(1)} mg</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-600 dark:text-[#A6B5C8]">Potassium (RDA ~3500 mg)</span>
              <span className="font-mono-num font-semibold">{Math.round(data.consumed.potassiumMg)} mg</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 hm-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Nutrition History
            </h3>
            <div className="flex items-center gap-1 p-1 hm-surface rounded-xl">
              {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setChartPeriod(p)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg capitalize cursor-pointer ${
                    chartPeriod === p
                      ? 'bg-[#0F9F76] dark:bg-[#20D6A1] text-white dark:text-[#08111F]'
                      : 'text-slate-600 dark:text-[#A6B5C8]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {slicedRecords.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-14 text-center">
              Complete meals in Nutrition Planner to populate your daily, weekly, and monthly macro trends.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={slicedRecords.map((r) => ({ ...r, date: r.recordDate.slice(5) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={tickStyle} />
                  <YAxis tick={tickStyle} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="proteinG"
                    name="Protein (g)"
                    fill={isDark ? '#20D6A1' : '#0F9F76'}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="carbsG"
                    name="Carbs (g)"
                    fill={isDark ? '#39C6E6' : '#0284C7'}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="fatG"
                    name="Fat (g)"
                    fill={isDark ? '#FBBF24' : '#D97706'}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Independent Interactive Macro Estimator */}
      <form onSubmit={handleSimulate} className="hm-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Independent Macro Target Simulator
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              Explore safe calorie and protein ranges for different goals without altering your saved profile.
            </p>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap cursor-pointer"
          >
            Calculate Estimate
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Age</label>
            <input
              type="number"
              value={simAge}
              onChange={(e) => setSimAge(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Height (cm)</label>
            <input
              type="number"
              value={simHeight}
              onChange={(e) => setSimHeight(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Weight (kg)</label>
            <input
              type="number"
              value={simWeight}
              onChange={(e) => setSimWeight(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Sex</label>
            <select
              value={simSex}
              onChange={(e) => setSimSex(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Activity</label>
            <select
              value={simActivity}
              onChange={(e) => setSimActivity(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl"
            >
              <option value="sedentary">Sedentary</option>
              <option value="lightly_active">Light</option>
              <option value="moderately_active">Moderate</option>
              <option value="very_active">Very Active</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Goal</label>
            <select
              value={simGoal}
              onChange={(e) => setSimGoal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm hm-input rounded-xl"
            >
              <option value="fat_loss">Fat Loss</option>
              <option value="muscle_building">Muscle Building</option>
              <option value="general_fitness">General Fitness</option>
              <option value="weight_gain">Weight Gain</option>
            </select>
          </div>
        </div>

        {simResult && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-2 sm:grid-cols-6 gap-4 text-xs">
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">BMR / TDEE</span>
              <span className="font-mono-num font-semibold">
                {simResult.bmr} / {simResult.tdee}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">Safe Target</span>
              <span className="font-mono-num font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                {simResult.dailyCalories} kcal
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">Protein</span>
              <span className="font-mono-num font-bold text-[#0F9F76] dark:text-[#20D6A1]">
                {simResult.proteinG} g
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">Carbs</span>
              <span className="font-mono-num font-semibold">{simResult.carbsG} g</span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">Fats</span>
              <span className="font-mono-num font-semibold">{simResult.fatG} g</span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-[#7E90A6] block">Fiber</span>
              <span className="font-mono-num font-semibold">{simResult.fiberG} g</span>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
