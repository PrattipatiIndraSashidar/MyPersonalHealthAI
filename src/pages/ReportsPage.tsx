import { Download, Plus, Ruler, Trash2 } from 'lucide-react';
import { jsPDF } from 'jspdf';
import React, { useCallback, useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { BodyMeasurementRecord } from '../types/health.ts';

interface ReportResponse {
  summary: {
    period: 'weekly' | 'monthly';
    startDate: string;
    endDate: string;
    avgCalories: number;
    avgProtein: number;
    avgWaterMl: number;
    avgSteps: number;
    avgSleepHours: number;
    workoutsCompleted: number;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
  };
  series: {
    nutrition: Array<{ recordDate: string; calories: number; proteinG: number; weightKg: number | null }>;
    walking: Array<{ activityDate: string; steps: number }>;
    sleep: Array<{ sleepDate: string; hoursSlept: number }>;
    workouts: Array<{ sessionDate: string; title: string; durationMinutes: number }>;
  };
  disclaimer: string;
}

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingMeasure, setSavingMeasure] = useState(false);

  const [measureDate, setMeasureDate] = useState(new Date().toISOString().slice(0, 10));
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [armCm, setArmCm] = useState('');
  const [thighCm, setThighCm] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [notes, setNotes] = useState('');

  const loadReport = useCallback(async (targetPeriod: 'weekly' | 'monthly') => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, measRes] = await Promise.all([
        apiFetch<ReportResponse>(`/api/reports?period=${targetPeriod}`),
        apiFetch<{ measurements: BodyMeasurementRecord[] }>('/api/measurements'),
      ]);
      setReport(repRes);
      setMeasurements(measRes.measurements || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(period);
  }, [period, loadReport]);

  const handleAddMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeasure(true);
    setError(null);
    try {
      const numOrNull = (val: string) => (val.trim() ? Number(val) : null);
      await apiFetch('/api/measurements', {
        method: 'POST',
        body: JSON.stringify({
          measureDate,
          waistCm: numOrNull(waistCm),
          chestCm: numOrNull(chestCm),
          hipsCm: numOrNull(hipsCm),
          armCm: numOrNull(armCm),
          thighCm: numOrNull(thighCm),
          bodyFatPct: numOrNull(bodyFatPct),
          notes: notes.trim(),
        }),
      });
      setWaistCm('');
      setChestCm('');
      setHipsCm('');
      setArmCm('');
      setThighCm('');
      setBodyFatPct('');
      setNotes('');
      showToast('Body measurements saved.', 'success');
      await loadReport(period);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unable to save body measurement.';
      setError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSavingMeasure(false);
    }
  };

  const handleDeleteMeasurement = async (id: number) => {
    try {
      await apiFetch(`/api/measurements/${id}`, { method: 'DELETE' });
      setMeasurements((prev) => prev.filter((m) => m.id !== id));
      showToast('Measurement entry deleted.', 'info');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete measurement.');
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    const s = report.summary;
    const latestM = measurements[0];

    doc.setFontSize(18);
    doc.text('HealthMate AI — Progress Report', 14, 20);
    doc.setFontSize(11);
    doc.text(`Member: ${user?.name || 'Member'} (${user?.email || ''})`, 14, 30);
    doc.text(`Period: ${s.period.toUpperCase()} (${s.startDate} to ${s.endDate})`, 14, 37);

    doc.line(14, 42, 196, 42);
    doc.setFontSize(12);
    doc.text(`Average Daily Calories: ${s.avgCalories} kcal`, 14, 52);
    doc.text(`Average Daily Protein: ${s.avgProtein} g`, 14, 60);
    doc.text(`Average Daily Hydration: ${s.avgWaterMl} ml`, 14, 68);
    doc.text(`Average Daily Steps: ${s.avgSteps.toLocaleString()} steps`, 14, 76);
    doc.text(`Average Sleep Duration: ${s.avgSleepHours} hrs`, 14, 84);
    doc.text(`Workouts Completed: ${s.workoutsCompleted}`, 14, 92);
    doc.text(`Current Weight: ${s.currentWeightKg ?? '—'} kg  |  Target: ${s.targetWeightKg ?? '—'} kg`, 14, 100);

    let yOffset = 108;
    if (latestM) {
      doc.text(
        `Latest Measurements (${latestM.measureDate}): Waist ${latestM.waistCm ?? '—'} cm, Chest ${
          latestM.chestCm ?? '—'
        } cm, Hips ${latestM.hipsCm ?? '—'} cm, Body Fat ${latestM.bodyFatPct ?? '—'}%`,
        14,
        yOffset
      );
      yOffset += 12;
    }

    doc.setFontSize(9);
    const wrapped = doc.splitTextToSize(report.disclaimer, 180);
    doc.text(wrapped, 14, yOffset + 4);

    doc.save(`healthmate_${s.period}_report_${s.endDate}.pdf`);
    showToast(`Exported ${s.period} PDF progress report.`, 'success');
  };

  const measurementChartData = [...measurements]
    .reverse()
    .map((m) => ({
      date: m.measureDate.slice(5),
      waistCm: m.waistCm,
      chestCm: m.chestCm,
      hipsCm: m.hipsCm,
    }));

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
      <div className="hm-glass rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Progress Reports
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-0.5">
            Objective trends across weight, body measurements, nutrition, hydration, walking, sleep, and workout consistency.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/10 rounded-xl">
            {(['weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer ${
                  period === p
                    ? 'bg-white dark:bg-[#20D6A1] text-[#172B3A] dark:text-[#08111F] shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-[#A6B5C8]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!report}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="h-56 hm-glass rounded-2xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Avg Calories</p>
              <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-1">
                {report.summary.avgCalories} kcal
              </p>
            </div>
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Avg Protein</p>
              <p className="font-mono-num text-xl font-bold text-[#0F9F76] dark:text-[#20D6A1] mt-1">
                {report.summary.avgProtein} g
              </p>
            </div>
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Avg Hydration</p>
              <p className="font-mono-num text-xl font-bold text-sky-700 dark:text-[#39C6E6] mt-1">
                {report.summary.avgWaterMl} ml
              </p>
            </div>
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Avg Steps</p>
              <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-1">
                {report.summary.avgSteps.toLocaleString()}
              </p>
            </div>
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Avg Sleep</p>
              <p className="font-mono-num text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-1">
                {report.summary.avgSleepHours} hrs
              </p>
            </div>
            <div className="hm-glass rounded-2xl p-4">
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Workouts Done</p>
              <p className="font-mono-num text-xl font-bold text-[#0F9F76] dark:text-[#20D6A1] mt-1">
                {report.summary.workoutsCompleted}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="hm-glass rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                Protein &amp; Calorie Consistency
              </h3>
              {report.series.nutrition.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-10 text-center">
                  No nutrition logs for this period.
                </p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={report.series.nutrition.map((n) => ({ ...n, date: n.recordDate.slice(5) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line
                        type="monotone"
                        dataKey="proteinG"
                        name="Protein (g)"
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
                Sleep Duration Trend
              </h3>
              {report.series.sleep.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8] py-10 text-center">
                  No sleep records logged yet.
                </p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={report.series.sleep.map((s) => ({ ...s, date: s.sleepDate.slice(5) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis domain={[4, 10]} tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line
                        type="monotone"
                        dataKey="hoursSlept"
                        name="Hours Slept"
                        stroke={isDark ? '#818CF8' : '#4F46E5'}
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Body Measurements & Composition Section */}
          <div className="hm-glass rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Ruler className="w-5 h-5 text-[#0F9F76] dark:text-[#20D6A1]" />
              <div>
                <h3 className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                  Body Measurements &amp; Composition Tracker
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Track waist, chest, hips, arm, thigh (cm) and optional body fat % alongside weight.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleAddMeasurement(e)}
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Date</label>
                <input
                  type="date"
                  value={measureDate}
                  onChange={(e) => setMeasureDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Waist (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={waistCm}
                  onChange={(e) => setWaistCm(e.target.value)}
                  placeholder="82"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Chest (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={chestCm}
                  onChange={(e) => setChestCm(e.target.value)}
                  placeholder="98"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Hips (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={hipsCm}
                  onChange={(e) => setHipsCm(e.target.value)}
                  placeholder="94"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Arm (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={armCm}
                  onChange={(e) => setArmCm(e.target.value)}
                  placeholder="33"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Thigh (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={thighCm}
                  onChange={(e) => setThighCm(e.target.value)}
                  placeholder="55"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#A6B5C8] mb-1">Body Fat (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  placeholder="18.5"
                  className="w-full px-2.5 py-2 text-xs hm-input rounded-lg font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={savingMeasure}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingMeasure ? 'Saving...' : 'Log'}</span>
              </button>
            </form>

            {measurements.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                <div className="lg:col-span-6 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={measurementChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: tickColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '11px', color: tickColor }} />
                      <Line
                        type="monotone"
                        dataKey="waistCm"
                        name="Waist (cm)"
                        stroke={isDark ? '#20D6A1' : '#0F9F76'}
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="chestCm"
                        name="Chest (cm)"
                        stroke={isDark ? '#FBBF24' : '#172B3A'}
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="hipsCm"
                        name="Hips (cm)"
                        stroke={isDark ? '#39C6E6' : '#0284C7'}
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-6 overflow-x-auto hm-surface rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/80 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold text-right">Waist</th>
                        <th className="px-3 py-2 font-semibold text-right">Chest</th>
                        <th className="px-3 py-2 font-semibold text-right">Hips</th>
                        <th className="px-3 py-2 font-semibold text-right">BF %</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 font-mono-num">
                      {measurements.slice(0, 8).map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-2 text-[#172B3A] dark:text-[#F5F8FC]">{m.measureDate}</td>
                          <td className="px-3 py-2 text-right text-slate-700 dark:text-[#C8D4E3]">
                            {m.waistCm ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-700 dark:text-[#C8D4E3]">
                            {m.chestCm ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-700 dark:text-[#C8D4E3]">
                            {m.hipsCm ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right text-[#0F9F76] dark:text-[#20D6A1]">
                            {m.bodyFatPct !== null ? `${m.bodyFatPct}%` : '—'}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteMeasurement(m.id)}
                              className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                              aria-label="Delete measurement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl hm-surface text-xs text-slate-600 dark:text-[#A6B5C8]">
            {report.disclaimer}
          </div>
        </>
      )}
    </div>
  );
};
