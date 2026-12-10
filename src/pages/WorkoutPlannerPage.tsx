import {
  Activity,
  Camera,
  Check,
  CheckCircle2,
  Dumbbell,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { PostureCheckModal } from '../components/PostureCheckModal.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type {
  ExerciseProgressionAdvice,
  ExerciseSetLogRecord,
  LoggedExerciseSet,
  PageRoute,
  RecoveryStatusSummary,
  ScheduledWorkoutExercise,
  WorkoutPlanDay,
} from '../types/health.ts';

interface WorkoutScheduleResponse {
  plans: WorkoutPlanDay[];
  sessions: Array<{
    id: number;
    sessionDate: string;
    dayOfWeek: string;
    title: string;
    durationMinutes: number;
    completed: boolean;
  }>;
  currentDay: string;
}

interface WorkoutLogsResponse {
  logs: ExerciseSetLogRecord[];
  progressionBySlug: Record<string, ExerciseProgressionAdvice>;
  recoveryStatus: RecoveryStatusSummary;
}

const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export const WorkoutPlannerPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const [data, setData] = useState<WorkoutScheduleResponse | null>(null);
  const [logsData, setLogsData] = useState<WorkoutLogsResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>('monday');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(35);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Inline Set/Rep/Weight Logger state
  const [loggingEx, setLoggingEx] = useState<ScheduledWorkoutExercise | null>(null);
  const [setRows, setSetRows] = useState<LoggedExerciseSet[]>([]);
  const [rpe, setRpe] = useState(7.5);
  const [logNotes, setLogNotes] = useState('');
  const [savingSets, setSavingSets] = useState(false);

  // Rest Timer state (between sets)
  const [restPresetSec, setRestPresetSec] = useState(60);
  const [restSecondsLeft, setRestSecondsLeft] = useState(60);
  const [restRunning, setRestRunning] = useState(false);

  // Camera Posture Check Modal
  const [postureExName, setPostureExName] = useState<string | null>(null);

  useEffect(() => {
    if (!restRunning) return;
    const timer = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          showToast('Rest complete — ready for your next set!', 'info');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restRunning, showToast]);

  const selectRestPreset = (sec: number) => {
    setRestPresetSec(sec);
    setRestSecondsLeft(sec);
    setRestRunning(false);
  };

  const loadSchedule = useCallback(async () => {
    setError(null);
    try {
      const [sched, logsRes] = await Promise.all([
        apiFetch<WorkoutScheduleResponse>('/api/workouts/schedule'),
        apiFetch<WorkoutLogsResponse>('/api/workouts/logs'),
      ]);
      setData(sched);
      setLogsData(logsRes);
      if (sched.currentDay) setSelectedDay((prev) => prev || sched.currentDay);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load workout schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const handleToggleExercise = async (planId: number, exerciseSlug: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/workouts/schedule/${planId}/toggle-exercise`, {
        method: 'POST',
        body: JSON.stringify({ exerciseSlug }),
      });
      await loadSchedule();
      showToast('Exercise completion updated.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update exercise.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/workouts/schedule/regenerate', { method: 'POST' });
      await loadSchedule();
      showToast('Weekly workout schedule adapted to your profile.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not regenerate schedule.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogSession = async (day: WorkoutPlanDay) => {
    setBusy(true);
    try {
      await apiFetch('/api/workouts/sessions', {
        method: 'POST',
        body: JSON.stringify({
          dayOfWeek: day.dayOfWeek,
          title: day.title,
          durationMinutes: Number(durationMinutes) || 35,
          notes: 'Completed via Weekly Workout Planner',
        }),
      });
      const msg = `Logged completed session: ${day.title}.`;
      setNotice(msg);
      showToast(msg, 'success');
      await loadSchedule();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to log session.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openSetLogger = (ex: ScheduledWorkoutExercise) => {
    const advice = logsData?.progressionBySlug?.[ex.exerciseSlug];
    const defaultWeight = advice?.nextTargetWeightKg ?? advice?.lastMaxWeightKg ?? 0;
    const matchRep = ex.reps.match(/\d+/);
    const defaultReps = matchRep ? Number(matchRep[0]) : 10;
    const initialSets: LoggedExerciseSet[] = Array.from(
      { length: Math.max(1, Math.min(6, ex.sets || 3)) },
      (_, idx) => ({
        setNumber: idx + 1,
        reps: defaultReps,
        weightKg: defaultWeight,
      })
    );
    setLoggingEx(ex);
    setSetRows(initialSets);
    setRpe(7.5);
    setLogNotes('');
  };

  const handleSaveSetLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggingEx || setRows.length === 0) return;
    setSavingSets(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        log: ExerciseSetLogRecord;
        progression: ExerciseProgressionAdvice;
        recoveryStatus: RecoveryStatusSummary;
      }>('/api/workouts/logs', {
        method: 'POST',
        body: JSON.stringify({
          exerciseSlug: loggingEx.exerciseSlug,
          exerciseName: loggingEx.name,
          bodyPart: loggingEx.bodyPart,
          targetReps: loggingEx.reps,
          setsData: setRows,
          rpe,
          notes: logNotes.trim(),
        }),
      });
      const msg = `Saved ${res.log.setsData.length} sets for ${res.log.exerciseName} (${res.log.totalVolumeKg} kg total volume). ${res.progression.recommendation}`;
      setNotice(msg);
      showToast(`Logged ${res.log.exerciseName} (${res.log.totalVolumeKg} kg volume)`, 'success');
      setLoggingEx(null);
      await loadSchedule();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save set log.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingSets(false);
    }
  };

  const handleDeleteSetLog = async (id: number) => {
    try {
      await apiFetch(`/api/workouts/logs/${id}`, { method: 'DELETE' });
      showToast('Workout set log removed.', 'info');
      await loadSchedule();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete workout log.');
    }
  };

  if (loading) {
    return <div className="h-64 hm-glass rounded-2xl animate-pulse" />;
  }

  const orderedPlans = [...(data?.plans || [])].sort(
    (a, b) => DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek)
  );
  const activeDayPlan = orderedPlans.find((p) => p.dayOfWeek === selectedDay) ?? orderedPlans[0];
  const recovery = logsData?.recoveryStatus;
  const restPct =
    restPresetSec > 0 ? Math.max(0, Math.min(100, Math.round((restSecondsLeft / restPresetSec) * 100))) : 0;

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-workout rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Personalized Weekly Workout Planner
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1">
            Track sets, repetitions, and weights (kg) with automated gradual progression and 7-day recovery monitoring.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('exercises')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-[#C8D4E3] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer transition-colors"
          >
            Browse Exercise Library
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] dark:hover:bg-[#3CE4B3] rounded-xl cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Adapt Weekly Schedule</span>
          </button>
        </div>
      </div>

      {/* Recovery & Rest Timer Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {recovery && (
          <div
            className={`lg:col-span-7 hm-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 ${
              recovery.status === 'needs_recovery'
                ? 'border-amber-300/70 dark:border-amber-400/35 bg-amber-50/70 dark:bg-amber-500/10'
                : recovery.status === 'moderate_load'
                ? ''
                : 'border-emerald-300/70 dark:border-emerald-400/30 bg-emerald-50/70 dark:bg-emerald-500/10'
            }`}
          >
            <div className="flex items-start gap-3">
              <Activity
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  recovery.status === 'needs_recovery'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#0F9F76] dark:text-[#20D6A1]'
                }`}
              />
              <div>
                <p className="text-xs font-bold text-[#172B3A] dark:text-[#F5F8FC] capitalize">
                  Recovery Readiness: {recovery.status.replace(/_/g, ' ')}
                </p>
                <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-0.5">{recovery.guidance}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono-num shrink-0">
              <div>
                <span className="text-slate-500 dark:text-[#A6B5C8] block">7d Sessions</span>
                <span className="font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                  {recovery.sessionsLast7Days}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-[#A6B5C8] block">Avg RPE</span>
                <span className="font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                  {recovery.avgRpe7d !== null ? recovery.avgRpe7d : '—'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Between-Set Rest Timer */}
        <div
          className={`${
            recovery ? 'lg:col-span-5' : 'lg:col-span-12'
          } hm-glass hm-card-workout rounded-2xl p-4 flex flex-col justify-between gap-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                Set Rest Timer
              </span>
            </div>
            <div className="flex items-center gap-1">
              {[30, 60, 90].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => selectRestPreset(sec)}
                  className={`px-2 py-0.5 text-[11px] font-mono-num font-semibold rounded-md cursor-pointer transition-colors ${
                    restPresetSec === sec
                      ? 'bg-[#172B3A] text-white dark:bg-[#20D6A1] dark:text-[#08111F]'
                      : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-[#A6B5C8]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex-1 space-y-1.5">
              <div className="flex items-baseline gap-2">
                <span className="font-mono-num text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                  {String(Math.floor(restSecondsLeft / 60)).padStart(2, '0')}:
                  {String(restSecondsLeft % 60).padStart(2, '0')}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">
                  {restRunning ? 'Resting...' : restSecondsLeft === 0 ? 'Go!' : 'Ready'}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                  style={{ width: `${restPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (restSecondsLeft === 0) setRestSecondsLeft(restPresetSec);
                  setRestRunning((r) => !r);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-lg cursor-pointer"
              >
                {restRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{restRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRestRunning(false);
                  setRestSecondsLeft(restPresetSec);
                }}
                className="p-1.5 text-slate-600 dark:text-[#A6B5C8] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-lg cursor-pointer"
                aria-label="Reset rest timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-[#0F9F76] dark:text-[#20D6A1]">
          {notice}
        </div>
      )}

      {/* Monday–Sunday Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {orderedPlans.map((day) => {
          const active = activeDayPlan?.dayOfWeek === day.dayOfWeek;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => setSelectedDay(day.dayOfWeek)}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#172B3A] border-[#172B3A] text-white dark:bg-[#20D6A1] dark:border-[#20D6A1] dark:text-[#08111F]'
                  : 'hm-glass text-[#172B3A] dark:text-[#F5F8FC] hover:border-emerald-400/50'
              }`}
            >
              <p
                className={`text-xs capitalize ${
                  active
                    ? 'text-emerald-300 dark:text-[#08111F]/80 font-semibold'
                    : 'text-slate-500 dark:text-[#A6B5C8]'
                }`}
              >
                {day.dayOfWeek}
              </p>
              <p className="text-xs font-semibold mt-1 truncate">{day.focusArea}</p>
            </button>
          );
        })}
      </div>

      {activeDayPlan && (
        <div className="hm-glass rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/70 dark:border-white/10 pb-4">
            <div>
              <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] capitalize">
                {activeDayPlan.dayOfWeek} · {activeDayPlan.focusArea}
              </p>
              <h3 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
                {activeDayPlan.title}
              </h3>
            </div>

            {!activeDayPlan.isRestDay && (
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-20 px-2.5 py-2 text-xs hm-input rounded-xl font-mono-num"
                  aria-label="Workout duration in minutes"
                />
                <span className="text-xs text-slate-500 dark:text-[#A6B5C8]">min</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLogSession(activeDayPlan)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Log Completed Session</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] mb-2">Warm-Up Routine</h4>
              {activeDayPlan.warmup.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Rest day — light walking or gentle mobility optional.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-[#A6B5C8] list-disc pl-4">
                  {activeDayPlan.warmup.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] mb-2">
                Cool-Down &amp; Recovery
              </h4>
              {activeDayPlan.cooldown.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Focus on hydration and 7.5+ hours quality sleep.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-[#A6B5C8] list-disc pl-4">
                  {activeDayPlan.cooldown.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {activeDayPlan.exercisesList.length === 0 ? (
            <div className="p-6 rounded-xl hm-surface text-center space-y-1">
              <Dumbbell className="w-5 h-5 text-[#0F9F76] dark:text-[#20D6A1] mx-auto" />
              <p className="text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                Scheduled Muscle Recovery Day
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                Tissue repair and strength adaptation happen during rest. Keep your light step count steady.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeDayPlan.exercisesList.map((ex) => {
                const advice = logsData?.progressionBySlug?.[ex.exerciseSlug];
                const isLoggingThis = loggingEx?.exerciseSlug === ex.exerciseSlug;
                return (
                  <div key={ex.exerciseSlug} className="hm-surface rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#172B3A] dark:text-[#F5F8FC]">
                            {ex.name}
                          </span>
                          <span className="text-xs capitalize text-slate-500 dark:text-[#A6B5C8]">
                            · {ex.bodyPart}
                          </span>
                        </div>
                        <p className="text-xs font-mono-num text-slate-600 dark:text-[#A6B5C8] mt-0.5">
                          Target: {ex.sets} sets × {ex.reps} · Rest{' '}
                          {ex.restSeconds > 0 ? `${ex.restSeconds}s` : 'Steady'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => (isLoggingThis ? setLoggingEx(null) : openSetLogger(ex))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-lg cursor-pointer"
                        >
                          <TrendingUp className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
                          <span>{isLoggingThis ? 'Close Logger' : 'Log Sets & kg'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPostureExName(ex.name)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C8D4E3] hm-surface hover:bg-slate-50 dark:hover:bg-white/10 rounded-lg cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Posture Check</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleExercise(activeDayPlan.id, ex.exerciseSlug)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                            ex.completed
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                              : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-[#C8D4E3] hover:bg-slate-200 dark:hover:bg-white/15'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{ex.completed ? 'Done' : 'Complete'}</span>
                        </button>
                      </div>
                    </div>

                    {advice && (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-[#C8D4E3] flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                            Progression Coach:{' '}
                          </span>
                          {advice.recommendation}
                        </span>
                        {advice.lastTotalVolumeKg !== null && (
                          <span className="font-mono-num text-[11px] text-slate-500 dark:text-[#A6B5C8]">
                            Last: {advice.lastTotalVolumeKg} kg vol ({advice.lastSessionDate})
                          </span>
                        )}
                      </div>
                    )}

                    {/* Inline Set / Rep / Weight Logger */}
                    {isLoggingThis && (
                      <form
                        onSubmit={(e) => void handleSaveSetLog(e)}
                        className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                            Record Actual Sets, Reps &amp; Weight (kg)
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setSetRows((prev) => [
                                ...prev,
                                {
                                  setNumber: prev.length + 1,
                                  reps: prev[prev.length - 1]?.reps ?? 10,
                                  weightKg: prev[prev.length - 1]?.weightKg ?? 0,
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Set
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {setRows.map((st, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 hm-surface rounded-lg flex items-center gap-2 text-xs"
                            >
                              <span className="font-mono-num font-semibold text-slate-500 dark:text-[#A6B5C8] w-10">
                                S{st.setNumber}
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={200}
                                value={st.reps}
                                onChange={(e) =>
                                  setSetRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, reps: Number(e.target.value) || 1 } : r
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 hm-input rounded font-mono-num"
                                aria-label="Reps"
                              />
                              <span className="text-slate-400">reps</span>
                              <input
                                type="number"
                                min={0}
                                max={500}
                                step="0.5"
                                value={st.weightKg}
                                onChange={(e) =>
                                  setSetRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, weightKg: Number(e.target.value) || 0 } : r
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 hm-input rounded font-mono-num"
                                aria-label="Weight kg"
                              />
                              <span className="text-slate-400">kg</span>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-[#A6B5C8] mb-1">
                              Session Effort (RPE: <span className="font-mono-num font-bold">{rpe}</span>/10)
                            </label>
                            <input
                              type="range"
                              min={5}
                              max={10}
                              step={0.5}
                              value={rpe}
                              onChange={(e) => setRpe(Number(e.target.value))}
                              className="w-full accent-[#0F9F76] dark:accent-[#20D6A1]"
                            />
                          </div>
                          <input
                            type="text"
                            value={logNotes}
                            onChange={(e) => setLogNotes(e.target.value)}
                            placeholder="Optional form or tempo note..."
                            className="px-3 py-2 text-xs hm-input rounded-lg"
                          />
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingSets}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-lg disabled:opacity-50 cursor-pointer"
                            >
                              {savingSets ? 'Saving...' : 'Save Sets & Progression'}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Recent Exercise Set/Weight Logs + Session History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="hm-glass rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Recent Exercise Set &amp; Weight Logs
          </h3>
          {!logsData?.logs?.length ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              Tap &quot;Log Sets &amp; kg&quot; on any exercise above to track progression volume.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
              {logsData.logs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">{log.exerciseName}</p>
                    <p className="text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                      {log.sessionDate} · {log.setsData.length} sets · Max{' '}
                      {log.maxWeightKg > 0 ? `${log.maxWeightKg} kg` : 'Bodyweight'} · RPE {log.rpe}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                      {log.totalVolumeKg} kg vol
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSetLog(log.id)}
                      className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                      aria-label="Delete set log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hm-glass rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Recent Completed Sessions
          </h3>
          {!data?.sessions?.length ? (
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">No completed workout sessions logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
              {data.sessions.slice(0, 6).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">{s.title}</span>
                    <span className="text-slate-400 dark:text-[#A6B5C8] ml-2 capitalize">· {s.dayOfWeek}</span>
                  </div>
                  <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                    {s.sessionDate} · {s.durationMinutes} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {postureExName && (
        <PostureCheckModal exerciseName={postureExName} onClose={() => setPostureExName(null)} />
      )}
    </div>
  );
};
