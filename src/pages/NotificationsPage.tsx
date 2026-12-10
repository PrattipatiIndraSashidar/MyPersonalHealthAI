import { Bell, Clock, Globe, Languages, Loader2, MoonStar, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta } from '../shared/languages.ts';
import type { NotificationItem } from '../types/health.ts';

interface DailyNotificationSummary {
  date: string;
  mealsCompleted: number;
  mealsTotal: number;
  proteinConsumedG: number;
  proteinRemainingG: number;
  waterConsumedMl: number;
  waterRemainingMl: number;
  stepsCompleted: number;
  stepsRemaining: number;
  workoutDoneToday: boolean;
  latestSleepHours: number | null;
}

export const NotificationsPage: React.FC = () => {
  const { preferences, preferredLanguage, updatePreferences } = useAuth();
  const { showToast } = useToast();
  const langMeta = getLanguageMeta(preferredLanguage);

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [dailySummary, setDailySummary] = useState<DailyNotificationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionState, setPermissionState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<NotificationItem['kind']>('water');
  const [newTime, setNewTime] = useState('11:00');
  const [notice, setNotice] = useState<string | null>(null);

  // Quiet Hours & Timezone state
  const [quietStart, setQuietStart] = useState(preferences?.quietHoursStart ?? '22:30');
  const [quietEnd, setQuietEnd] = useState(preferences?.quietHoursEnd ?? '06:30');
  const [timezone, setTimezone] = useState(preferences?.timezone ?? 'Asia/Kolkata');
  const [savingCoachSettings, setSavingCoachSettings] = useState(false);

  // On-demand translation of reminder titles
  const [translatedTitles, setTranslatedTitles] = useState<Record<number, string> | null>(null);
  const [translatingReminders, setTranslatingReminders] = useState(false);

  useEffect(() => {
    if (preferences) {
      setQuietStart(preferences.quietHoursStart);
      setQuietEnd(preferences.quietHoursEnd);
      setTimezone(preferences.timezone);
    }
  }, [preferences]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch<{
        notifications: NotificationItem[];
        dailySummary?: DailyNotificationSummary;
      }>('/api/notifications');
      setItems(res.notifications || []);
      if (res.dailySummary) setDailySummary(res.dailySummary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleToggle = async (item: NotificationItem) => {
    await apiFetch(`/api/notifications/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !item.enabled }),
    });
    showToast(item.enabled ? `Paused "${item.title}"` : `Enabled "${item.title}"`, 'info');
    await loadNotifications();
  };

  const handleTimeChange = async (item: NotificationItem, scheduledTime: string) => {
    await apiFetch(`/api/notifications/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduledTime }),
    });
    showToast(`Updated time for "${item.title}"`, 'success');
    await loadNotifications();
  };

  const handleSnooze = async (item: NotificationItem, options: { minutes?: number; clear?: boolean }) => {
    try {
      await apiFetch(`/api/notifications/${item.id}/snooze`, {
        method: 'POST',
        body: JSON.stringify(options),
      });
      showToast(
        options.clear
          ? `Cleared snooze for "${item.title}"`
          : `Snoozed "${item.title}" for ${options.minutes}m`,
        'info'
      );
      await loadNotifications();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to snooze reminder.', 'error');
    }
  };

  const handleSaveQuietHours = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCoachSettings(true);
    try {
      await updatePreferences({
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
        timezone: timezone.trim() || 'Asia/Kolkata',
      });
      showToast('Proactive Coach quiet hours & timezone saved.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save quiet hours.', 'error');
    } finally {
      setSavingCoachSettings(false);
    }
  };

  const handleTranslateReminders = async () => {
    if (preferredLanguage === 'en-IN' || items.length === 0) return;
    if (translatedTitles) {
      setTranslatedTitles(null);
      return;
    }
    setTranslatingReminders(true);
    try {
      const slice = items.slice(0, 24);
      const res = await apiFetch<{ translations: string[] }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          items: slice.map((it) => it.title),
          targetLanguage: preferredLanguage,
          domain: 'notification',
        }),
      });
      const nextMap: Record<number, string> = {};
      slice.forEach((it, idx) => {
        nextMap[it.id] = res.translations?.[idx] ?? it.title;
      });
      setTranslatedTitles(nextMap);
      showToast(`Reminders translated to ${langMeta.nativeName}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslatingReminders(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await apiFetch('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ kind: newKind, title: newTitle.trim(), scheduledTime: newTime }),
    });
    setNewTitle('');
    setTranslatedTitles(null);
    showToast('Custom reminder created.', 'success');
    await loadNotifications();
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    showToast('Reminder deleted.', 'info');
    await loadNotifications();
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') {
      const msg = 'Browser notifications are not supported in this browser.';
      setNotice(msg);
      showToast(msg, 'info');
      return;
    }
    const result = await Notification.requestPermission();
    setPermissionState(result);
    if (result === 'granted') {
      new Notification('HealthMate AI Reminders Active', {
        body: dailySummary
          ? `${dailySummary.proteinRemainingG}g protein & ${dailySummary.waterRemainingMl} ml water remaining today.`
          : 'Your water, meal, walking, and sleep reminders are enabled.',
      });
      showToast('Browser notification dispatched.', 'success');
    }
  };

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-hydration rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Proactive Coach &amp; Reminder Engine
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-0.5">
            Customize quiet hours, snooze intervals, and reminders for meals, hydration, walking breaks, workouts, and sleep.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {preferredLanguage !== 'en-IN' && items.length > 0 && (
            <button
              type="button"
              disabled={translatingReminders}
              onClick={() => void handleTranslateReminders()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer disabled:opacity-60"
            >
              {translatingReminders ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Languages className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
              )}
              <span>{translatedTitles ? 'Show Original' : `Translate (${langMeta.nativeName})`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRequestBrowserPermission}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#172B3A] hover:bg-slate-800 dark:bg-[#39C6E6] dark:text-[#08111F] rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {permissionState === 'granted' ? 'Test Browser Notification' : 'Enable Browser Notifications'}
            </span>
          </button>
        </div>
      </div>

      {/* Personalized Daily Summary Card */}
      {dailySummary && (
        <div className="hm-glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              Today’s Personalized Check-In Summary ({dailySummary.date})
            </h3>
            <span className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
              {dailySummary.workoutDoneToday ? 'Workout Logged' : 'Workout Pending'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl hm-surface">
              <span className="text-slate-500 dark:text-[#A6B5C8] block">Meals Completed</span>
              <span className="font-mono-num font-bold text-[#172B3A] dark:text-[#F5F8FC] text-sm">
                {dailySummary.mealsCompleted} / {dailySummary.mealsTotal}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25">
              <span className="text-[#0F9F76] dark:text-[#20D6A1] block">Protein Remaining</span>
              <span className="font-mono-num font-bold text-[#0F9F76] dark:text-[#20D6A1] text-sm">
                {dailySummary.proteinRemainingG} g
              </span>
            </div>
            <div className="p-3 rounded-xl hm-surface">
              <span className="text-slate-500 dark:text-[#A6B5C8] block">Water Remaining</span>
              <span className="font-mono-num font-bold text-sky-600 dark:text-[#39C6E6] text-sm">
                {dailySummary.waterRemainingMl} ml
              </span>
            </div>
            <div className="p-3 rounded-xl hm-surface">
              <span className="text-slate-500 dark:text-[#A6B5C8] block">Steps Remaining</span>
              <span className="font-mono-num font-bold text-[#172B3A] dark:text-[#F5F8FC] text-sm">
                {dailySummary.stepsRemaining.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Proactive Coach Quiet Hours & Timezone */}
      <form onSubmit={(e) => void handleSaveQuietHours(e)} className="hm-glass hm-card-sleep rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <MoonStar className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
            <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
              Quiet Hours &amp; Local Timezone
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-[#A6B5C8]">
            Proactive coach nudges pause automatically during your sleep window.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Quiet Start</label>
            <input
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">Quiet End</label>
            <input
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-[#A6B5C8] mb-1">
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" /> Timezone
              </span>
            </label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Asia/Kolkata"
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
          <button
            type="submit"
            disabled={savingCoachSettings}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer disabled:opacity-60"
          >
            {savingCoachSettings ? 'Saving...' : 'Save Coach Schedule'}
          </button>
        </div>
      </form>

      {notice && (
        <div className="p-3 rounded-xl hm-surface text-xs text-slate-700 dark:text-[#C8D4E3]">{notice}</div>
      )}

      <form onSubmit={handleCreate} className="hm-glass rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
          Add Custom Reminder
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as NotificationItem['kind'])}
            className="px-3 py-2 text-sm hm-input rounded-xl"
          >
            <option value="water">Water Reminder</option>
            <option value="meal">Meal Reminder</option>
            <option value="walking">Walking / Stretch Break</option>
            <option value="workout">Workout Reminder</option>
            <option value="sleep">Sleep Reminder</option>
            <option value="weekly_summary">Weekly Health Summary</option>
          </select>
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Reminder title..."
            className="sm:col-span-2 px-3 py-2 text-sm hm-input rounded-xl"
          />
          <div className="flex gap-2">
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="flex-1 px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </form>

      <div className="hm-glass rounded-2xl divide-y divide-slate-200/70 dark:divide-white/10">
        {loading ? (
          <p className="p-6 text-xs text-slate-500 dark:text-[#A6B5C8]">Loading reminders...</p>
        ) : (
          items.map((item) => {
            const snoozeActive =
              item.snoozedUntil && new Date(item.snoozedUntil).getTime() > Date.now();
            const displayTitle = translatedTitles?.[item.id] ?? item.title;
            return (
              <div
                key={item.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div dir={translatedTitles && langMeta.rtl ? 'rtl' : 'ltr'}>
                  <p className="text-xs text-slate-400 dark:text-[#A6B5C8] capitalize">
                    {item.kind.replace(/_/g, ' ')}
                  </p>
                  <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">{displayTitle}</p>
                  {snoozeActive && item.snoozedUntil && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 font-mono-num mt-0.5 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Snoozed until {new Date(item.snoozedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 mr-1">
                    {[15, 30, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => void handleSnooze(item, { minutes: mins })}
                        className="px-2 py-1 text-[11px] font-mono-num text-slate-600 dark:text-[#A6B5C8] hm-surface hover:border-amber-400/60 rounded-lg cursor-pointer"
                        title={`Snooze ${mins} minutes`}
                      >
                        +{mins === 60 ? '1h' : `${mins}m`}
                      </button>
                    ))}
                    {snoozeActive && (
                      <button
                        type="button"
                        onClick={() => void handleSnooze(item, { clear: true })}
                        className="px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 rounded-lg cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <input
                    type="time"
                    value={item.scheduledTime}
                    onChange={(e) => void handleTimeChange(item, e.target.value)}
                    className="px-2.5 py-1.5 text-xs hm-input rounded-lg font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      item.enabled
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-[#A6B5C8]'
                    }`}
                  >
                    {item.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500 rounded cursor-pointer"
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
