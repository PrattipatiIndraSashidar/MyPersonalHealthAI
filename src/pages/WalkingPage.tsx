import { Footprints } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProgressRing } from '../components/ProgressRing.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';

interface WalkingData {
  stepTarget: number;
  activeMinutesTarget: number;
  today: {
    activityDate: string;
    steps: number;
    activeMinutes: number;
    distanceKm: number;
    source: string;
  };
  history: Array<{
    activityDate: string;
    steps: number;
    activeMinutes: number;
    distanceKm: number;
  }>;
}

export const WalkingPage: React.FC = () => {
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const [data, setData] = useState<WalkingData | null>(null);
  const [stepsInput, setStepsInput] = useState('2000');
  const [minutesInput, setMinutesInput] = useState('20');
  const [mode, setMode] = useState<'add' | 'set'>('add');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadWalking = useCallback(async () => {
    try {
      const res = await apiFetch<WalkingData>('/api/walking');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWalking();
  }, [loadWalking]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/walking', {
        method: 'POST',
        body: JSON.stringify({
          steps: Number(stepsInput) || 0,
          activeMinutes: Number(minutesInput) || 0,
          mode,
          source: 'manual',
        }),
      });
      showToast(
        mode === 'add'
          ? `Added ${Number(stepsInput) || 0} steps to today’s count.`
          : `Updated today’s total steps to ${Number(stepsInput) || 0}.`,
        'success'
      );
      await loadWalking();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to update activity.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return <div className="h-56 hm-glass rounded-2xl animate-pulse" />;
  }

  const pct = Math.min(100, Math.round((data.today.steps / data.stepTarget) * 100));
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const tickColor = isDark ? '#A6B5C8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#101C2D' : '#FFFFFF',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0',
    borderRadius: '0.75rem',
    color: isDark ? '#F5F8FC' : '#172B3A',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 hm-glass hm-card-workout rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] inline-flex items-center gap-1.5">
                <Footprints className="w-3.5 h-3.5" />
                <span>Personalized Daily Walking Target</span>
              </p>
              <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
                <span className="font-mono-num">{data.today.steps.toLocaleString()}</span> /{' '}
                <span className="font-mono-num text-slate-500 dark:text-[#A6B5C8]">
                  {data.stepTarget.toLocaleString()} steps
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1 font-mono-num">
                {pct}% of target · {data.today.activeMinutes} / {data.activeMinutesTarget} active min ·{' '}
                {data.today.distanceKm} km est.
              </p>
            </div>
            <ProgressRing
              value={data.today.steps}
              max={data.stepTarget}
              size={88}
              strokeWidth={8}
              color="emerald"
              centerLabel={`${pct}%`}
              centerSublabel="steps"
              ariaLabel={`Daily steps ${pct}% complete`}
            />
          </div>

          <form
            onSubmit={handleSave}
            className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-white/10"
          >
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMode('add')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  mode === 'add'
                    ? 'bg-[#172B3A] text-white dark:bg-[#20D6A1] dark:text-[#08111F]'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-[#A6B5C8]'
                }`}
              >
                Add Steps to Today
              </button>
              <button
                type="button"
                onClick={() => setMode('set')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  mode === 'set'
                    ? 'bg-[#172B3A] text-white dark:bg-[#20D6A1] dark:text-[#08111F]'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-[#A6B5C8]'
                }`}
              >
                Set Total Steps
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Steps</label>
                <input
                  type="number"
                  min={0}
                  max={80000}
                  value={stepsInput}
                  onChange={(e) => setStepsInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">
                  Active Minutes
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Update Activity'}
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className="lg:col-span-5 hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Sedentary Break &amp; Stretching Guidance
          </h3>
          <ul className="space-y-2.5 text-xs text-slate-600 dark:text-[#A6B5C8]">
            <li className="pb-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block">
                Every 60 Minutes Seated
              </span>
              Stand for 2–3 minutes, roll shoulders backward, and walk 150–250 steps.
            </li>
            <li className="pb-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block">
                Post-Meal 10-Minute Walk
              </span>
              A gentle 10-minute stroll after lunch or dinner supports digestion and steady glucose.
            </li>
            <li>
              <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block">Device Sync Note</span>
              Browser apps cannot read native Apple Health or Google Health Connect directly without a mobile bridge; manual entry saves directly to your PostgreSQL log.
            </li>
          </ul>
        </div>
      </div>

      <div className="hm-glass rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
          Weekly Walking Activity
        </h3>
        {data.history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-10 text-center">
            No walking entries logged yet.
          </p>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.history.map((h) => ({ date: h.activityDate.slice(5), steps: h.steps }))}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="steps"
                  name="Steps"
                  fill={isDark ? '#20D6A1' : '#0F9F76'}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
