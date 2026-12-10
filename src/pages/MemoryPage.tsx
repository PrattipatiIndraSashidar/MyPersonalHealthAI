import {
  Brain,
  ChefHat,
  Dumbbell,
  Edit3,
  Heart,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta, SUPPORTED_LANGUAGES, type LanguageCode } from '../shared/languages.ts';
import type {
  AiMemoryRecord,
  ExerciseSetLogRecord,
  PageRoute,
  ProteinRecipeRecord,
} from '../types/health.ts';

interface MemoryOverviewResponse {
  memories: AiMemoryRecord[];
  preferredRecipeIds: number[];
  preferredRecipes: ProteinRecipeRecord[];
  preferences: {
    preferredLanguage: string;
    personalizationEnabled?: boolean;
    voiceEnabled: boolean;
    aiMemoryNotes: string[];
  };
  recentWorkoutLogs: ExerciseSetLogRecord[];
  recentNutrition: Array<{
    id: number;
    recordDate: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    weightKg: number | null;
  }>;
  goalSummary: {
    fitnessGoal: string;
    dietaryPreference: string;
    dailyCalories: number;
    proteinG: number;
  };
}

const CATEGORY_LABELS: Record<AiMemoryRecord['category'], string> = {
  food_preference: 'Food Preference',
  recipe_preference: 'Recipe Preference',
  fitness_goal: 'Fitness Goal',
  workout_history: 'Workout Note',
  nutrition_note: 'Nutrition Note',
  wellness: 'Sleep & Wellness',
};

export const MemoryPage: React.FC<{ onNavigate: (route: PageRoute) => void }> = ({ onNavigate }) => {
  const { preferences, preferredLanguage, updatePreferences } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<MemoryOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<AiMemoryRecord['category']>('food_preference');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingPref, setUpdatingPref] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const personalizationEnabled =
    preferences?.personalizationEnabled ?? data?.preferences.personalizationEnabled ?? true;

  const loadMemory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<MemoryOverviewResponse>('/api/memory');
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Personal AI Memory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMemory();
  }, [loadMemory]);

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setUpdatingPref(true);
    try {
      await updatePreferences({ preferredLanguage: nextLang });
      const meta = getLanguageMeta(nextLang);
      showToast(`Assistant language set to ${meta.name} (${meta.nativeName})`, 'success');
      await loadMemory();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update language.', 'error');
    } finally {
      setUpdatingPref(false);
    }
  };

  const handleTogglePersonalization = async () => {
    setUpdatingPref(true);
    try {
      const next = !personalizationEnabled;
      await updatePreferences({ personalizationEnabled: next });
      showToast(
        next ? 'AI long-term personalization enabled.' : 'AI personalization paused — memories won’t be read or saved.',
        'info'
      );
      await loadMemory();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update personalization toggle.', 'error');
    } finally {
      setUpdatingPref(false);
    }
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/memory', {
        method: 'POST',
        body: JSON.stringify({ category, content: content.trim() }),
      });
      setContent('');
      setNotice('Saved to your Personal AI Memory.');
      showToast('Saved note to Personal AI Memory.', 'success');
      await loadMemory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save memory.');
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (id: number) => {
    if (!editText.trim()) return;
    try {
      await apiFetch(`/api/memory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: editText.trim() }),
      });
      setEditingId(null);
      setEditText('');
      showToast('Memory note updated.', 'success');
      await loadMemory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update memory.');
    }
  };

  const deleteMemory = async (id: number) => {
    try {
      await apiFetch(`/api/memory/${id}`, { method: 'DELETE' });
      showToast('Memory note deleted.', 'info');
      await loadMemory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove memory.');
    }
  };

  const removeFavoriteRecipe = async (recipeId: number) => {
    try {
      await apiFetch(`/api/protein/recipes/${recipeId}/favorite`, { method: 'POST' });
      showToast('Removed recipe from preferences.', 'info');
      await loadMemory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update recipe preference.');
    }
  };

  if (loading && !data) {
    return (
      <div className="hm-glass rounded-2xl p-8 text-sm text-slate-500 dark:text-[#A6B5C8]">
        Loading Personal AI Memory...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="hm-glass hm-card-ai rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] mb-1">
            <Brain className="w-4 h-4" />
            <span>Transparent Long-Term Personalization</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Personal AI Memory
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1">
            Everything HealthMate AI remembers about your food preferences, favorite protein recipes,
            fitness goals, and recent logs. Add, edit, pause, or delete any note at any time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
          >
            Chat with AI Coordinator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 rounded-xl cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>AI Consent</span>
          </button>
        </div>
      </div>

      {/* Personalization Toggle & Language Banner */}
      <div className="hm-glass rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Long-Term AI Personalization
          </p>
          <p className="text-xs text-slate-600 dark:text-[#A6B5C8]">
            {personalizationEnabled
              ? 'Active — HealthMate AI references your stored preferences and adapts plans across sessions.'
              : 'Paused — HealthMate AI stops reading or saving new long-term memories while personalization is paused.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={preferredLanguage}
            disabled={updatingPref}
            onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
            aria-label="Preferred AI Language"
            className="px-3 py-2 text-xs hm-input rounded-xl"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({lang.name})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={updatingPref}
            onClick={() => void handleTogglePersonalization()}
            className={`px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
              personalizationEnabled
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1] border border-emerald-200 dark:border-emerald-500/30'
                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
            }`}
          >
            {personalizationEnabled ? 'Personalization Enabled' : 'Personalization Paused'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-sm text-[#0F9F76] dark:text-[#20D6A1]">
          {notice}
        </div>
      )}

      {/* Goal Context Snapshot */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="hm-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Active Fitness Goal</p>
            <p className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC] capitalize mt-1">
              {data.goalSummary.fitnessGoal.replace(/_/g, ' ')}
            </p>
          </div>
          <div className="hm-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Dietary Preference</p>
            <p className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC] capitalize mt-1">
              {data.goalSummary.dietaryPreference.replace(/_/g, ' ')}
            </p>
          </div>
          <div className="hm-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Calorie &amp; Protein Target</p>
            <p className="font-display text-base font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num mt-1">
              {data.goalSummary.dailyCalories} kcal · {data.goalSummary.proteinG}g
            </p>
          </div>
          <div className="hm-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Assistant Language</p>
            <p className="font-display text-base font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-1">
              {getLanguageMeta(preferredLanguage).nativeName} ({getLanguageMeta(preferredLanguage).name})
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Add & Manage Memories */}
        <div className="lg:col-span-7 space-y-5">
          <form onSubmit={(e) => void addMemory(e)} className="hm-glass rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              Add a Personal Preference or Goal Note
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AiMemoryRecord['category'])}
                className="px-3 py-2 text-xs hm-input rounded-xl"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="e.g., Prefer spicy South Indian breakfasts without mushrooms"
                className="sm:col-span-2 px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || content.trim().length < 2}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Memory'}</span>
              </button>
            </div>
          </form>

          <div className="hm-glass rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] mb-3">
              Stored Memory Notes ({data?.memories.length ?? 0})
            </h3>
            {!data?.memories.length ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                No manual or AI-learned notes saved yet. Add a preference above or chat with the AI
                Assistant to build memory automatically.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="p-3.5 rounded-xl hm-surface flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-[#C8D4E3]">
                          {CATEGORY_LABELS[mem.category] || mem.category}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-[#A6B5C8] inline-flex items-center gap-1">
                          {mem.source === 'ai_learned' && (
                            <Sparkles className="w-3 h-3 text-[#0F9F76] dark:text-[#20D6A1]" />
                          )}
                          {mem.source === 'ai_learned' ? 'Learned from AI' : 'Added by you'}
                        </span>
                      </div>

                      {editingId === mem.id ? (
                        <div className="flex items-center gap-2 mt-1.5">
                          <input
                            type="text"
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 text-sm hm-input rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => void saveEdit(mem.id)}
                            className="p-1.5 text-white bg-[#0F9F76] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-lg cursor-pointer"
                            aria-label="Save edit"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 text-slate-600 dark:text-[#C8D4E3] bg-slate-200 dark:bg-white/10 rounded-lg cursor-pointer"
                            aria-label="Cancel edit"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-[#172B3A] dark:text-[#F5F8FC]">{mem.content}</p>
                      )}
                    </div>

                    {editingId !== mem.id && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(mem.id);
                            setEditText(mem.content);
                          }}
                          className="p-1.5 text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white rounded cursor-pointer"
                          aria-label="Edit memory"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteMemory(mem.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 rounded cursor-pointer"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Preferred Recipes & Tracked Summaries */}
        <div className="lg:col-span-5 space-y-5">
          <div className="hm-glass rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] inline-flex items-center gap-1.5">
                <ChefHat className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
                <span>Preferred Protein Recipes</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('protein')}
                className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] hover:underline cursor-pointer"
              >
                Browse Recipes
              </button>
            </div>
            {!data?.preferredRecipes.length ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                No saved protein recipes yet. Tap &quot;Save Preference&quot; on any recipe in Protein &amp; Recipes
                to keep it here.
              </p>
            ) : (
              <div className="space-y-2">
                {data.preferredRecipes.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3 rounded-xl hm-surface flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                        {rec.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                        {rec.proteinPerServing}g protein · {rec.caloriesPerServing} kcal · ₹{rec.estimatedCostInr}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeFavoriteRecipe(rec.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 rounded-lg cursor-pointer"
                    >
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      <span>Saved</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hm-glass rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] inline-flex items-center gap-1.5">
                <Dumbbell className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
                <span>Recent Workout Set Logs</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('workouts')}
                className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] hover:underline cursor-pointer"
              >
                Open Planner
              </button>
            </div>
            {!data?.recentWorkoutLogs.length ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                No weight &amp; set logs recorded yet. Log sets in the Workout Planner to unlock AI overload tracking.
              </p>
            ) : (
              <div className="space-y-2">
                {data.recentWorkoutLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl hm-surface flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">{log.exerciseName}</p>
                      <p className="text-slate-500 dark:text-[#A6B5C8] font-mono-num">
                        {log.sessionDate} · {log.setsData.length} sets · RPE {log.rpe}
                      </p>
                    </div>
                    <span className="font-mono-num font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                      {log.maxWeightKg > 0 ? `${log.maxWeightKg} kg` : 'Bodyweight'} · {log.totalVolumeKg} kg vol
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hm-glass rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] mb-3">
              Recent 7-Day Nutrition Adherence
            </h3>
            {!data?.recentNutrition.length ? (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">No completed meal logs recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {data.recentNutrition.slice(0, 5).map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-200/60 dark:border-white/10 last:border-0 font-mono-num"
                  >
                    <span className="text-slate-600 dark:text-[#A6B5C8]">{n.recordDate}</span>
                    <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                      {n.calories} kcal · {n.proteinG}g protein
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
