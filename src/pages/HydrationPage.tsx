import { AlertTriangle, Droplets, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProgressRing } from '../components/ProgressRing.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';

interface HydrationResponse {
  targetMl: number;
  totalTodayMl: number;
  todayLogs: Array<{ id: number; amountMl: number; note: string; loggedAt: string }>;
  weeklySeries: Array<{ date: string; ml: number }>;
  hydrationCaution: string | null;
}

export const HydrationPage: React.FC = () => {
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const [data, setData] = useState<HydrationResponse | null>(null);
  const [customMl, setCustomMl] = useState('300');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadHydration = useCallback(async () => {
    try {
      const res = await apiFetch<HydrationResponse>('/api/hydration');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHydration();
  }, [loadHydration]);

  const handleLog = async (amountMl: number, note = 'Quick hydration log') => {
    setBusy(true);
    try {
      await apiFetch('/api/hydration', {
        method: 'POST',
        body: JSON.stringify({ amountMl, note }),
      });
      showToast(`Logged +${amountMl} ml of water.`, 'success');
      await loadHydration();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to log water.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/hydration/${id}`, { method: 'DELETE' });
      showToast('Water entry removed.', 'info');
      await loadHydration();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to delete entry.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return <div className="h-56 hm-glass rounded-2xl animate-pulse" />;
  }

  const pct = Math.min(100, Math.round((data.totalTodayMl / data.targetMl) * 100));
  const remainingMl = Math.max(0, data.targetMl - data.totalTodayMl);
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
      {data.hydrationCaution && (
        <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Medical Fluid Restriction Notice</p>
            <p className="mt-0.5">{data.hydrationCaution}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 hm-glass hm-card-hydration rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-sky-700 dark:text-[#39C6E6]">
                Personalized Climate &amp; Activity Target
              </p>
              <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                <span className="font-mono-num">{data.totalTodayMl}</span> /{' '}
                <span className="font-mono-num text-slate-500 dark:text-[#A6B5C8]">{data.targetMl} ml</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                {pct}% complete · {remainingMl} ml remaining today
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <ProgressRing
                value={data.totalTodayMl}
                max={data.targetMl}
                size={88}
                strokeWidth={8}
                color="aqua"
                centerLabel={`${pct}%`}
                centerSublabel="water"
                ariaLabel={`Hydration ${pct}% complete`}
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-2 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-[#39C6E6]" />
              <span>Quick Add Water</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {[100, 200, 250, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLog(amt)}
                  className="px-4 py-2 text-xs font-semibold text-sky-800 dark:text-[#39C6E6] bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 rounded-xl font-mono-num cursor-pointer"
                >
                  +{amt} ml
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(customMl);
              if (val >= 25 && val <= 2000) void handleLog(val, 'Custom quantity');
            }}
            className="flex items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10"
          >
            <input
              type="number"
              min={25}
              max={2000}
              value={customMl}
              onChange={(e) => setCustomMl(e.target.value)}
              className="w-28 px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              aria-label="Custom water quantity in ml"
            />
            <span className="text-xs text-slate-500 dark:text-[#A6B5C8]">ml</span>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#172B3A] hover:bg-slate-800 dark:bg-[#39C6E6] dark:text-[#08111F] rounded-xl cursor-pointer"
            >
              Add Custom Quantity
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 hm-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/hydration_morning_glass_1796493278144.jpg"
              alt="Glass carafe of water"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-white/15 shrink-0"
            />
            <div>
              <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                Daily Hydration Timing
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                Steady sipping supports absorption better than large late-night boluses.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs pt-2 border-t border-slate-200/70 dark:border-white/10">
            <div className="flex justify-between">
              <span className="font-medium text-[#172B3A] dark:text-[#F5F8FC]">Morning Wake-Up (07:30)</span>
              <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">250–350 ml</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                Mid-Day &amp; Pre-Lunch (12:00–14:30)
              </span>
              <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">500–750 ml</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                Afternoon &amp; Pre-Workout (16:30–18:30)
              </span>
              <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">500 ml</span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium text-[#172B3A] dark:text-[#F5F8FC]">Evening Taper (19:30–20:30)</span>
              <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">250 ml</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Weekly Hydration Report
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="ml"
                  name="Water (ml)"
                  fill={isDark ? '#39C6E6' : '#0284C7'}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 hm-glass rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Today’s Water Log
          </h3>
          {data.todayLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-8 text-center">
              No water logged yet today.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-56 overflow-y-auto text-xs">
              {data.todayLogs.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                      {entry.amountMl} ml
                    </span>
                    <span className="text-slate-400 dark:text-[#A6B5C8] ml-2">· {entry.note}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry.id)}
                    className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                    aria-label="Delete water entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
