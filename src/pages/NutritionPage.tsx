import { Camera, Check, Heart, Languages, Plus, RefreshCw, Repeat } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta } from '../shared/languages.ts';
import type { MealItemRecord, PageRoute, UserGoals } from '../types/health.ts';

const SLOT_ORDER: Array<{ key: MealItemRecord['slot']; label: string }> = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'mid_morning_snack', label: 'Mid-Morning Snack' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'evening_snack', label: 'Evening Snack' },
  { key: 'dinner', label: 'Dinner' },
];

export const NutritionPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const { preferredLanguage } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<MealItemRecord[]>([]);
  const [goals, setGoals] = useState<UserGoals | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [translatedMeals, setTranslatedMeals] = useState<
    Record<number, { foodName: string; instructions: string }>
  >({});

  const langMeta = getLanguageMeta(preferredLanguage);

  const loadPlan = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ items: MealItemRecord[]; goals: UserGoals }>('/api/nutrition/plan');
      setItems(res.items || []);
      setGoals(res.goals);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load meal plan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  useEffect(() => {
    setTranslatedMeals({});
  }, [preferredLanguage]);

  const handleRegenerateAll = async () => {
    setBusyId('all');
    try {
      const res = await apiFetch<{ items: MealItemRecord[] }>('/api/nutrition/plan/generate', {
        method: 'POST',
      });
      setItems(res.items);
      setTranslatedMeals({});
      showToast('Generated a fresh personalized meal plan.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate new meal plan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceItem = async (id: number) => {
    setBusyId(`replace-${id}`);
    try {
      await apiFetch(`/api/nutrition/items/${id}/replace`, { method: 'POST' });
      await loadPlan();
      showToast('Meal swapped cleanly.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to replace meal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleComplete = async (id: number) => {
    setBusyId(`done-${id}`);
    try {
      await apiFetch(`/api/nutrition/items/${id}/toggle-complete`, { method: 'POST' });
      await loadPlan();
      showToast('Updated meal completion.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFavorite = async (id: number) => {
    setBusyId(`fav-${id}`);
    try {
      await apiFetch(`/api/nutrition/items/${id}/toggle-favorite`, { method: 'POST' });
      await loadPlan();
    } finally {
      setBusyId(null);
    }
  };

  const handleTranslateMeal = async (meal: MealItemRecord) => {
    setBusyId(`translate-${meal.id}`);
    try {
      const res = await apiFetch<{ translations: string[] }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          items: [meal.foodName, meal.cookingInstructions],
          targetLanguage: preferredLanguage,
          domain: 'meal',
        }),
      });
      setTranslatedMeals((prev) => ({
        ...prev,
        [meal.id]: {
          foodName: res.translations[0] ?? meal.foodName,
          instructions: res.translations[1] ?? meal.cookingInstructions,
        },
      }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to translate instructions.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredItems = showFavoritesOnly ? items.filter((i) => i.isFavorite) : items;
  const planTotals = items.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
      fiberG: acc.fiberG + m.fiberG,
      costInr: acc.costInr + m.estimatedCostInr,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, costInr: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-nutrition rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1]">
            Verified IFCT 2017 &amp; USDA Food Composition
          </p>
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
            Personalized 5-Meal Daily Nutrition Plan
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1 font-mono-num">
            Planned Total: {Math.round(planTotals.calories)} kcal · {planTotals.proteinG.toFixed(1)}g Protein · {planTotals.carbsG.toFixed(1)}g Carbs · {planTotals.fatG.toFixed(1)}g Fat · {planTotals.fiberG.toFixed(1)}g Fiber · Est. ₹{planTotals.costInr}
          </p>
          {goals && (
            <p className="text-xs text-slate-500 dark:text-[#7E90A6] mt-1">
              Target: {goals.dailyCalories} kcal · {goals.proteinG}g P · {goals.carbsG}g C · {goals.fatG}g F · {goals.fiberG}g Fiber
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
            className={`px-3.5 py-2 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
              showFavoritesOnly
                ? 'bg-emerald-500/15 border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
                : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
            }`}
          >
            {showFavoritesOnly ? 'Showing Favorites' : 'Filter Favorites'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('food-scanner')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172B3A] dark:text-[#F5F8FC] hm-surface rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Scan Meal Photo</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('foods')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-[#A6B5C8] hm-surface rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Food</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'all'}
            onClick={handleRegenerateAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'all' ? 'animate-spin' : ''}`} />
            <span>Generate Another Plan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 hm-glass rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="hm-glass rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8]">
            {showFavoritesOnly
              ? 'No favorite meals saved yet. Click the heart button on any meal to save it.'
              : 'No meals generated yet for today.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {SLOT_ORDER.map(({ key, label }) => {
            const slotMeals = filteredItems.filter((m) => m.slot === key);
            return slotMeals.map((meal) => {
              const translated = translatedMeals[meal.id];
              return (
                <div
                  key={meal.id}
                  className="hm-glass hm-card-nutrition rounded-2xl p-6 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1]">
                        {label} · Portion ×{meal.servings} · Est. ₹{meal.estimatedCostInr}
                      </p>
                      <h3
                        dir={translated && langMeta.rtl ? 'rtl' : 'ltr'}
                        className="font-display text-lg font-bold text-[#172B3A] dark:text-[#F5F8FC]"
                      >
                        {translated ? translated.foodName : meal.foodName}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {preferredLanguage !== 'en-IN' && (
                        <button
                          type="button"
                          disabled={busyId === `translate-${meal.id}`}
                          onClick={() => void handleTranslateMeal(meal)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl hm-surface text-[#0284C7] dark:text-[#39C6E6] cursor-pointer"
                        >
                          <Languages className="w-3.5 h-3.5" />
                          <span>
                            {busyId === `translate-${meal.id}`
                              ? 'Translating...'
                              : translated
                              ? `Translated (${langMeta.nativeName})`
                              : `Translate (${langMeta.nativeName})`}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === `fav-${meal.id}`}
                        onClick={() => handleToggleFavorite(meal.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border cursor-pointer ${
                          meal.isFavorite
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-300'
                            : 'hm-surface text-slate-600 dark:text-[#A6B5C8]'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span>{meal.isFavorite ? 'Saved' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `replace-${meal.id}`}
                        onClick={() => handleReplaceItem(meal.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>{busyId === `replace-${meal.id}` ? 'Replacing...' : 'Replace Meal'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `done-${meal.id}`}
                        onClick={() => handleToggleComplete(meal.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer ${
                          meal.completed
                            ? 'bg-emerald-500/15 text-[#0F9F76] dark:text-[#20D6A1]'
                            : 'bg-[#172B3A] dark:bg-[#20D6A1] text-white dark:text-[#08111F] hover:opacity-90'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{meal.completed ? 'Completed' : 'Mark Completed'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Macro + Micronutrient Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-9 gap-3 py-3 border-y border-slate-200/70 dark:border-white/10 text-xs">
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Calories</span>
                      <span className="font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        {meal.calories} kcal
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Protein</span>
                      <span className="font-mono-num font-semibold text-[#0F9F76] dark:text-[#20D6A1]">
                        {meal.proteinG} g
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Carbs</span>
                      <span className="font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        {meal.carbsG} g
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Fats</span>
                      <span className="font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        {meal.fatG} g
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Fiber</span>
                      <span className="font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        {meal.fiberG} g
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Iron</span>
                      <span className="font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                        {meal.micronutrients?.ironMg ?? 0} mg
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Calcium</span>
                      <span className="font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                        {meal.micronutrients?.calciumMg ?? 0} mg
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Vitamin C</span>
                      <span className="font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                        {meal.micronutrients?.vitaminCMg ?? 0} mg
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-[#7E90A6] block">Potassium</span>
                      <span className="font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                        {meal.micronutrients?.potassiumMg ?? 0} mg
                      </span>
                    </div>
                  </div>

                  {/* Ingredient Breakdown Table + Cooking Instructions */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-400 dark:text-[#7E90A6]">
                            <th className="py-1.5 font-medium">Ingredient</th>
                            <th className="py-1.5 font-medium text-right">Quantity</th>
                            <th className="py-1.5 font-medium text-right">Calories</th>
                            <th className="py-1.5 font-medium text-right">P / C / F (g)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                          {meal.ingredients.map((ing, idx) => (
                            <tr key={`${ing.name}-${idx}`}>
                              <td className="py-2 font-medium text-[#172B3A] dark:text-[#F5F8FC]">{ing.name}</td>
                              <td className="py-2 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                                {ing.quantity} {ing.unit}
                              </td>
                              <td className="py-2 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                                {ing.calories}
                              </td>
                              <td className="py-2 text-right font-mono-num text-slate-500 dark:text-[#7E90A6]">
                                {ing.proteinG} / {ing.carbsG} / {ing.fatG}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div
                      dir={translated && langMeta.rtl ? 'rtl' : 'ltr'}
                      className="lg:col-span-5 space-y-1.5"
                    >
                      <p className="text-xs font-medium text-slate-700 dark:text-[#F5F8FC]">
                        Preparation Steps
                      </p>
                      <p className="text-xs text-slate-600 dark:text-[#A6B5C8] leading-relaxed">
                        {translated ? translated.instructions : meal.cookingInstructions}
                      </p>
                    </div>
                  </div>
                </div>
              );
            });
          })}
        </div>
      )}
    </div>
  );
};
