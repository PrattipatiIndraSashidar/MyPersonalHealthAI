import {
  ChefHat,
  Check,
  Clock,
  Flame,
  Heart,
  Languages,
  Plus,
  Scale,
  Search,
  Send,
  ShoppingCart,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta } from '../shared/languages.ts';
import type {
  AllergyItem,
  HealthProfile,
  PageRoute,
  ProteinFoodRecord,
  ProteinRecipeRecord,
  ShoppingListItemRecord,
  UserGoals,
  WeeklyProteinPlanRecord,
} from '../types/health.ts';

type ProteinTab = 'foods' | 'recipes' | 'compare' | 'weekly' | 'chat';

interface ProteinOverviewResponse {
  foods: ProteinFoodRecord[];
  recipes: ProteinRecipeRecord[];
  profile: HealthProfile | null;
  goals: UserGoals | null;
  allergies: AllergyItem[];
  consumedProteinTodayG: number;
  targetProteinG: number;
  remainingProteinTodayG: number;
  weeklyPlan: WeeklyProteinPlanRecord | null;
  shoppingList: ShoppingListItemRecord[];
  preferredRecipeIds?: number[];
}

const PROTEIN_CHAT_PROMPTS = [
  'Suggest 10 affordable protein foods under ₹100.',
  'Give me a vegetarian diet with 100 grams of protein.',
  'How can I prepare a 30-gram protein breakfast?',
  'Can I replace paneer with tofu or soya chunks?',
  'What should I eat next based on my remaining daily protein?',
];

export const ProteinAgentPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const { preferredLanguage } = useAuth();
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const langMeta = getLanguageMeta(preferredLanguage);

  const [tab, setTab] = useState<ProteinTab>('foods');
  const [data, setData] = useState<ProteinOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [foodCategoryFilter, setFoodCategoryFilter] = useState<
    'all' | 'vegetarian' | 'non_vegetarian' | 'affordable_indian'
  >('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'raw' | 'dry' | 'cooked'>('all');
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<ProteinFoodRecord | null>(null);

  const [compareSlugs, setCompareSlugs] = useState<string[]>([
    'paneer-low-fat',
    'soya-chunks-dry',
    'chicken-breast-cooked',
  ]);

  const [recipeDietFilter, setRecipeDietFilter] = useState('all');
  const [recipeSlotFilter, setRecipeSlotFilter] = useState('all');
  const [recipeCuisineFilter, setRecipeCuisineFilter] = useState('all');
  const [recipeFocusFilter, setRecipeFocusFilter] = useState('all');
  const [availableIngFilter, setAvailableIngFilter] = useState('');
  const [selectedRecipe, setSelectedRecipe] = useState<ProteinRecipeRecord | null>(null);
  const [loggingRecipeId, setLoggingRecipeId] = useState<number | null>(null);
  const [favoritingId, setFavoritingId] = useState<number | null>(null);
  const [translatingRecipeId, setTranslatingRecipeId] = useState<number | null>(null);
  const [translatedRecipes, setTranslatedRecipes] = useState<
    Record<
      number,
      {
        name: string;
        steps: string[];
        benefits: string;
        safety: string;
      }
    >
  >({});

  const [showAiGenerator, setShowAiGenerator] = useState(false);
  const [genPrompt, setGenPrompt] = useState('');
  const [genSlot, setGenSlot] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('lunch');
  const [genCuisine, setGenCuisine] = useState<'Indian' | 'International'>('Indian');
  const [genBudget, setGenBudget] = useState(true);
  const [genIngredientsText, setGenIngredientsText] = useState('');
  const [generatingRecipe, setGeneratingRecipe] = useState(false);

  const [budgetWeeklyOnly, setBudgetWeeklyOnly] = useState(false);
  const [generatingWeekly, setGeneratingWeekly] = useState(false);

  const [chatHistory, setChatHistory] = useState<
    Array<{ id: number; role: 'user' | 'assistant'; text: string; followUps?: string[] }>
  >([]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);

  useEffect(() => {
    setTranslatedRecipes({});
  }, [preferredLanguage]);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<ProteinOverviewResponse>('/api/protein/overview');
      setData(res);
      if (res.recipes.length > 0 && !selectedRecipe) {
        setSelectedRecipe(res.recipes[0]);
      }
      if (res.foods.length > 0 && !selectedFood) {
        setSelectedFood(res.foods[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load protein agent.');
    } finally {
      setLoading(false);
    }
  }, [selectedFood, selectedRecipe]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredFoods = useMemo(() => {
    if (!data) return [];
    const q = foodQuery.trim().toLowerCase();
    return data.foods.filter((f) => {
      if (foodCategoryFilter === 'vegetarian' && f.category !== 'vegetarian') return false;
      if (foodCategoryFilter === 'non_vegetarian' && f.category !== 'non_vegetarian') return false;
      if (foodCategoryFilter === 'affordable_indian' && !f.isAffordableIndian) return false;
      if (stateFilter !== 'all' && f.stateLabel !== stateFilter) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.benefitsSummary.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, foodCategoryFilter, stateFilter, foodQuery]);

  const personalizedFoodPicks = useMemo(() => {
    if (!data) return [];
    const pref = data.profile?.dietaryPreference ?? 'vegetarian';
    const userAllergies = data.allergies.map((a) => a.substance.toLowerCase());
    return data.foods
      .filter((f) => {
        if (pref === 'vegan' && f.dietType !== 'vegan') return false;
        if (pref === 'vegetarian' && f.dietType !== 'vegan' && f.dietType !== 'vegetarian') return false;
        if (pref === 'eggetarian' && f.dietType === 'non_vegetarian') return false;
        if (userAllergies.some((alg) => f.allergiesAndRestrictions.toLowerCase().includes(alg))) {
          return false;
        }
        return true;
      })
      .slice(0, 4);
  }, [data]);

  const filteredRecipes = useMemo(() => {
    if (!data) return [];
    const ingTerms = availableIngFilter
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    return data.recipes.filter((r) => {
      if (recipeDietFilter !== 'all' && r.dietType !== recipeDietFilter) return false;
      if (recipeSlotFilter !== 'all' && r.mealSlot !== recipeSlotFilter) return false;
      if (recipeCuisineFilter !== 'all' && r.cuisine !== recipeCuisineFilter) return false;
      if (recipeFocusFilter !== 'all') {
        if (recipeFocusFilter === 'low_prep' && r.prepMinutes + r.cookMinutes > 15) return false;
        if (recipeFocusFilter === 'high_protein' && r.proteinPerServing < 22) return false;
        if (recipeFocusFilter === 'budget_friendly' && r.estimatedCostInr > 65) return false;
        if (
          ['weight_gain', 'weight_loss', 'muscle_building'].includes(recipeFocusFilter) &&
          !r.goalTags.includes(recipeFocusFilter)
        ) {
          return false;
        }
      }
      if (ingTerms.length > 0) {
        const allIngText = r.ingredients.map((i) => i.name.toLowerCase()).join(' ');
        if (!ingTerms.every((term) => allIngText.includes(term))) return false;
      }
      return true;
    });
  }, [
    data,
    recipeDietFilter,
    recipeSlotFilter,
    recipeCuisineFilter,
    recipeFocusFilter,
    availableIngFilter,
  ]);

  const comparedFoods = useMemo(() => {
    if (!data) return [];
    return compareSlugs
      .map((slug) => data.foods.find((f) => f.slug === slug))
      .filter((f): f is ProteinFoodRecord => Boolean(f));
  }, [data, compareSlugs]);

  const shoppingByCategory = useMemo(() => {
    const groups = new Map<string, ShoppingListItemRecord[]>();
    for (const item of data?.shoppingList ?? []) {
      const arr = groups.get(item.category) ?? [];
      arr.push(item);
      groups.set(item.category, arr);
    }
    return Array.from(groups.entries());
  }, [data]);

  const totalWeeklyGroceryCost = useMemo(() => {
    return (data?.shoppingList ?? []).reduce((s, item) => s + item.estimatedPriceInr, 0);
  }, [data]);

  const handleGenerateCustomRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genPrompt.trim() || generatingRecipe) return;
    setError(null);
    setNotice(null);
    setGeneratingRecipe(true);
    try {
      const availableIngredients = genIngredientsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ recipe: ProteinRecipeRecord }>('/api/protein/recipes/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt: genPrompt.trim(),
          mealSlot: genSlot,
          cuisine: genCuisine,
          budgetFriendly: genBudget,
          availableIngredients,
        }),
      });
      const msg = `Created "${res.recipe.name}" with verified IFCT/USDA nutrition totals.`;
      setNotice(msg);
      showToast(msg);
      setGenPrompt('');
      setShowAiGenerator(false);
      setSelectedRecipe(res.recipe);
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate custom recipe.');
    } finally {
      setGeneratingRecipe(false);
    }
  };

  const handleLogRecipeToToday = async (recipe: ProteinRecipeRecord) => {
    setError(null);
    setNotice(null);
    setLoggingRecipeId(recipe.id);
    try {
      await apiFetch(`/api/protein/recipes/${recipe.id}/log-to-today`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const msg = `Logged "${recipe.name}" (+${recipe.proteinPerServing} g protein, ${recipe.caloriesPerServing} kcal) into today's Nutrition Plan.`;
      setNotice(msg);
      showToast(msg);
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to log recipe.');
    } finally {
      setLoggingRecipeId(null);
    }
  };

  const handleTogglePreferredRecipe = async (recipe: ProteinRecipeRecord) => {
    setFavoritingId(recipe.id);
    setError(null);
    try {
      const res = await apiFetch<{ preferredRecipeIds: number[]; isPreferred: boolean }>(
        `/api/protein/recipes/${recipe.id}/favorite`,
        { method: 'POST' }
      );
      setData((prev) => (prev ? { ...prev, preferredRecipeIds: res.preferredRecipeIds } : prev));
      const msg = res.isPreferred
        ? `Remembered "${recipe.name}" in your Personal AI Memory.`
        : `Removed "${recipe.name}" from Personal AI Memory.`;
      setNotice(msg);
      showToast(msg);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save preferred recipe.');
    } finally {
      setFavoritingId(null);
    }
  };

  const handleTranslateRecipe = async (recipe: ProteinRecipeRecord) => {
    setTranslatingRecipeId(recipe.id);
    setError(null);
    try {
      const items = [
        recipe.name,
        recipe.ingredientBenefits,
        recipe.safetyPrecautions,
        ...recipe.steps.slice(0, 12),
      ];
      const res = await apiFetch<{ translations: string[] }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          items,
          targetLanguage: preferredLanguage,
          domain: 'recipe',
        }),
      });
      const t = res.translations;
      setTranslatedRecipes((prev) => ({
        ...prev,
        [recipe.id]: {
          name: t[0] ?? recipe.name,
          benefits: t[1] ?? recipe.ingredientBenefits,
          safety: t[2] ?? recipe.safetyPrecautions,
          steps: recipe.steps.map((orig, idx) => t[3 + idx] ?? orig),
        },
      }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to translate recipe.');
    } finally {
      setTranslatingRecipeId(null);
    }
  };

  const handleGenerateWeeklyPlan = async () => {
    setError(null);
    setNotice(null);
    setGeneratingWeekly(true);
    try {
      await apiFetch('/api/protein/weekly-plan/generate', {
        method: 'POST',
        body: JSON.stringify({ budgetFriendlyOnly: budgetWeeklyOnly }),
      });
      const msg = 'Generated a non-repeating 7-day protein meal plan and categorized grocery list.';
      setNotice(msg);
      showToast(msg);
      await loadOverview();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate 7-day protein plan.');
    } finally {
      setGeneratingWeekly(false);
    }
  };

  const handleToggleShoppingItem = async (itemId: number) => {
    try {
      const res = await apiFetch<{ item: ShoppingListItemRecord }>(
        `/api/protein/shopping-list/${itemId}/toggle`,
        { method: 'PATCH' }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              shoppingList: prev.shoppingList.map((it) => (it.id === itemId ? res.item : it)),
            }
          : prev
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update shopping item.');
    }
  };

  const handleDeleteShoppingItem = async (itemId: number) => {
    try {
      await apiFetch(`/api/protein/shopping-list/${itemId}`, { method: 'DELETE' });
      setData((prev) =>
        prev
          ? {
              ...prev,
              shoppingList: prev.shoppingList.filter((it) => it.id !== itemId),
            }
          : prev
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove shopping item.');
    }
  };

  const handleSendProteinChat = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatSending) return;
    setError(null);
    setChatInput('');
    setChatHistory((prev) => [...prev, { id: Date.now(), role: 'user', text: trimmed }]);
    setChatSending(true);
    try {
      const res = await apiFetch<{ answer: string; followUps: string[] }>('/api/protein/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      setChatHistory((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', text: res.answer, followUps: res.followUps },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Recipe Instructor.');
    } finally {
      setChatSending(false);
    }
  };

  const toggleFoodInCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 2 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  };

  if (loading || !data) {
    return (
      <div className="hm-glass rounded-2xl p-8 text-sm text-slate-500 dark:text-[#A6B5C8]">
        Loading verified protein foods and recipe studio...
      </div>
    );
  }

  const gridStroke = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const tickStyle = { fill: isDark ? '#A6B5C8' : '#64748B', fontSize: 11 };
  const tooltipStyle = {
    backgroundColor: isDark ? '#101C2D' : '#FFFFFF',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0',
    color: isDark ? '#F5F8FC' : '#172B3A',
    borderRadius: '12px',
    fontSize: '12px',
  };

  const translatedActive = selectedRecipe ? translatedRecipes[selectedRecipe.id] : undefined;

  return (
    <div className="space-y-6">
      {/* Live Protein Context Strip */}
      <div className="hm-glass hm-card-nutrition rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            AI Protein Food Discovery &amp; Smart Recipe Agent
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#A6B5C8] mt-0.5">
            Verified IFCT 2017 &amp; USDA nutrition with raw, dry, and cooked clarity · Tailored to your{' '}
            <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] capitalize">
              {data.profile?.dietaryPreference?.replace('_', ' ') ?? 'vegetarian'}
            </span>{' '}
            diet and{' '}
            <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] capitalize">
              {data.profile?.fitnessGoal?.replace('_', ' ') ?? 'general fitness'}
            </span>{' '}
            goal.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="px-3.5 py-2.5 hm-surface rounded-xl">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Daily Target</p>
            <p className="text-base font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
              {data.targetProteinG} g
            </p>
          </div>
          <div className="px-3.5 py-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl">
            <p className="text-xs text-[#0F9F76] dark:text-[#20D6A1]">Consumed Today</p>
            <p className="text-base font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
              {data.consumedProteinTodayG} g
            </p>
          </div>
          <div className="px-3.5 py-2.5 hm-surface rounded-xl">
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">Remaining</p>
            <p className="text-base font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
              {data.remainingProteinTodayG} g
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-[#0F9F76] dark:text-[#20D6A1] flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => onNavigate('nutrition')}
            className="font-semibold underline whitespace-nowrap cursor-pointer"
          >
            View Nutrition Log
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200/80 dark:border-white/10 flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'foods', label: 'Protein Foods', icon: Utensils },
            { id: 'recipes', label: 'Smart Recipes & AI Chef', icon: ChefHat },
            { id: 'compare', label: 'Compare Foods', icon: Scale },
            { id: 'weekly', label: '7-Day Plan & Shopping', icon: ShoppingCart },
            { id: 'chat', label: 'AI Recipe Instructor', icon: Sparkles },
          ] as Array<{ id: ProteinTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
                  : 'border-transparent text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROTEIN FOOD DATABASE */}
      {tab === 'foods' && (
        <div className="space-y-6">
          <div className="hm-glass rounded-2xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  Recommended for Your Remaining {data.remainingProteinTodayG} g Protein Today
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Filtered automatically for your diet ({data.profile?.dietaryPreference?.replace('_', ' ')}) and excluded allergies
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Ask AI for swaps
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {personalizedFoodPicks.map((f) => {
                const servingProtein = Number(((f.proteinPer100g * f.servingSizeG) / 100).toFixed(1));
                const servingCost = Math.max(2, Math.round((f.estimatedPriceInr * f.servingSizeG) / 100));
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFood(f)}
                    className="text-left p-3.5 hm-surface hover:border-[#0F9F76]/50 dark:hover:border-[#20D6A1]/40 rounded-xl transition-colors cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                      {f.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5 capitalize">
                      {f.stateLabel} · {f.servingSizeG} g/ml serving
                    </p>
                    <p className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] mt-2 font-mono-num">
                      {servingProtein} g protein · ~₹{servingCost}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hm-glass rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Foods' },
                  { id: 'vegetarian', label: 'Vegetarian' },
                  { id: 'non_vegetarian', label: 'Non-Vegetarian' },
                  { id: 'affordable_indian', label: 'Affordable Indian' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFoodCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
                    foodCategoryFilter === cat.id
                      ? 'bg-[#0F9F76] dark:bg-[#20D6A1] text-white dark:text-[#08111F] border-transparent'
                      : 'hm-surface text-slate-600 dark:text-[#A6B5C8]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value as typeof stateFilter)}
                className="px-3 py-1.5 text-xs hm-input rounded-xl"
                aria-label="Filter by raw, dry, or cooked state"
              >
                <option value="all">All States (Raw/Dry/Cooked)</option>
                <option value="raw">Raw State</option>
                <option value="dry">Dry State</option>
                <option value="cooked">Cooked State</option>
              </select>

              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={foodQuery}
                  onChange={(e) => setFoodQuery(e.target.value)}
                  placeholder="Search paneer, soya, dal, eggs..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs hm-input rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 hm-glass rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Food &amp; State</th>
                      <th className="py-3 px-3 font-semibold text-right">Protein/100g</th>
                      <th className="py-3 px-3 font-semibold text-right">Kcal/100g</th>
                      <th className="py-3 px-3 font-semibold text-right">C / F / Fib</th>
                      <th className="py-3 px-3 font-semibold text-right">Est. Cost</th>
                      <th className="py-3 px-3 font-semibold text-right">Compare</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {filteredFoods.map((food) => {
                      const isSelected = selectedFood?.id === food.id;
                      const inCompare = compareSlugs.includes(food.slug);
                      return (
                        <tr
                          key={food.id}
                          onClick={() => setSelectedFood(food)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-emerald-500/10' : 'hover:bg-slate-500/5'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">{food.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-[#7E90A6] capitalize">
                              {food.stateLabel} · {food.dietType.replace('_', ' ')}
                              {food.isAffordableIndian ? ' · Budget Indian' : ''}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
                            {food.proteinPer100g} g
                          </td>
                          <td className="py-3 px-3 text-right text-slate-700 dark:text-[#A6B5C8] font-mono-num">
                            {food.caloriesPer100g}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 dark:text-[#A6B5C8] font-mono-num whitespace-nowrap">
                            {food.carbsPer100g} / {food.fatPer100g} / {food.fiberPer100g} g
                          </td>
                          <td className="py-3 px-3 text-right text-slate-700 dark:text-[#A6B5C8] font-mono-num whitespace-nowrap">
                            ₹{food.estimatedPriceInr}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFoodInCompare(food.slug);
                              }}
                              className={`px-2 py-1 text-[11px] font-medium rounded-lg border cursor-pointer ${
                                inCompare
                                  ? 'bg-[#0F9F76] dark:bg-[#20D6A1] text-white dark:text-[#08111F] border-transparent'
                                  : 'hm-surface text-slate-600 dark:text-[#A6B5C8]'
                              }`}
                            >
                              {inCompare ? 'Added' : 'Compare'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 hm-glass rounded-2xl p-5 space-y-4">
              {selectedFood ? (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                        {selectedFood.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5 capitalize">
                        {selectedFood.stateLabel} measurement · Serving size {selectedFood.servingSizeG} g/ml · ₹
                        {selectedFood.estimatedPriceInr} {selectedFood.priceUnitLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!compareSlugs.includes(selectedFood.slug)) {
                          toggleFoodInCompare(selectedFood.slug);
                        }
                        setTab('compare');
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] bg-emerald-500/15 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Compare Side-by-Side
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-center hm-surface rounded-xl p-3">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Protein</p>
                      <p className="text-sm font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
                        {selectedFood.proteinPer100g}g
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Calories</p>
                      <p className="text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                        {selectedFood.caloriesPer100g}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Carbs</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-[#A6B5C8] font-mono-num">
                        {selectedFood.carbsPer100g}g
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Fat</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-[#A6B5C8] font-mono-num">
                        {selectedFood.fatPer100g}g
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Fiber</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-[#A6B5C8] font-mono-num">
                        {selectedFood.fiberPer100g}g
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-[#A6B5C8]">
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Why It Is Useful</p>
                      <p className="mt-0.5">{selectedFood.benefitsSummary}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        Muscle Recovery &amp; Normal Body Functions
                      </p>
                      <p className="mt-0.5">{selectedFood.muscleSupportNote}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Protein Completeness</p>
                      <p className="mt-0.5">{selectedFood.proteinCompleteness}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Vitamins &amp; Minerals</p>
                      <p className="mt-0.5">{selectedFood.vitaminsMinerals.join(' · ')}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                        Weight Gain vs Weight Loss Fit &amp; Portion
                      </p>
                      <p className="mt-0.5">{selectedFood.weightGoalFit}</p>
                    </div>
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-950 dark:text-amber-200">
                      <p className="font-semibold">Allergies, Preparation &amp; Restrictions</p>
                      <p className="mt-0.5">{selectedFood.allergiesAndRestrictions}</p>
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-[#7E90A6]">
                      Source: {selectedFood.sourceLabel}. Balanced nutrition supports overall health—no single food prevents or cures disease or guarantees muscle growth on its own.
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Select a food from the table to inspect details.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SMART PROTEIN RECIPES & AI GENERATOR */}
      {tab === 'recipes' && (
        <div className="space-y-6">
          <div className="hm-glass rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
                <select
                  value={recipeDietFilter}
                  onChange={(e) => setRecipeDietFilter(e.target.value)}
                  className="px-3 py-2 text-xs hm-input rounded-xl"
                  aria-label="Filter recipe diet"
                >
                  <option value="all">All Diets</option>
                  <option value="vegetarian">Vegetarian</option>
                  <option value="vegan">Vegan</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="non_vegetarian">Non-Vegetarian</option>
                </select>
                <select
                  value={recipeSlotFilter}
                  onChange={(e) => setRecipeSlotFilter(e.target.value)}
                  className="px-3 py-2 text-xs hm-input rounded-xl"
                  aria-label="Filter meal type"
                >
                  <option value="all">All Meal Types</option>
                  <option value="breakfast">High-Protein Breakfast</option>
                  <option value="lunch">High-Protein Lunch</option>
                  <option value="dinner">High-Protein Dinner</option>
                  <option value="snack">High-Protein Snacks</option>
                </select>
                <select
                  value={recipeCuisineFilter}
                  onChange={(e) => setRecipeCuisineFilter(e.target.value)}
                  className="px-3 py-2 text-xs hm-input rounded-xl"
                  aria-label="Filter cuisine"
                >
                  <option value="all">Indian &amp; International</option>
                  <option value="Indian">Indian Cuisine</option>
                  <option value="International">International Cuisine</option>
                </select>
                <select
                  value={recipeFocusFilter}
                  onChange={(e) => setRecipeFocusFilter(e.target.value)}
                  className="px-3 py-2 text-xs hm-input rounded-xl"
                  aria-label="Filter goal or budget"
                >
                  <option value="all">All Goals &amp; Budgets</option>
                  <option value="budget_friendly">Budget-Friendly (≤₹65)</option>
                  <option value="high_protein">High Protein (22g+)</option>
                  <option value="low_prep">Low Prep Time (≤15 min)</option>
                  <option value="muscle_building">Muscle Building</option>
                  <option value="weight_loss">Weight Loss</option>
                  <option value="weight_gain">Weight Gain</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowAiGenerator((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{showAiGenerator ? 'Close AI Chef' : 'Generate AI Recipe'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={availableIngFilter}
                onChange={(e) => setAvailableIngFilter(e.target.value)}
                placeholder="Filter by available ingredients (e.g. soya chunks, paneer, oats, tomato)..."
                className="w-full text-xs py-1.5 px-3 hm-input rounded-xl"
              />
            </div>
          </div>

          {showAiGenerator && (
            <form
              onSubmit={handleGenerateCustomRecipe}
              className="hm-glass rounded-2xl border border-[#0F9F76]/30 dark:border-[#20D6A1]/30 p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  AI Protein Recipe Generator (Verified Ingredient Calculation)
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                  Describe the dish you want—Gemini proposes exact gram/ml ingredients and cooking steps, while our IFCT/USDA database calculates exact macros and cost.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                    Recipe Request
                  </label>
                  <input
                    type="text"
                    required
                    value={genPrompt}
                    onChange={(e) => setGenPrompt(e.target.value)}
                    placeholder="e.g., Quick 30g protein vegetarian lunch with soya chunks and rice"
                    className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                    Meal Slot
                  </label>
                  <select
                    value={genSlot}
                    onChange={(e) => setGenSlot(e.target.value as typeof genSlot)}
                    className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="snack">Snack</option>
                    <option value="dinner">Dinner</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                    Cuisine
                  </label>
                  <select
                    value={genCuisine}
                    onChange={(e) => setGenCuisine(e.target.value as typeof genCuisine)}
                    className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                  >
                    <option value="Indian">Indian</option>
                    <option value="International">International</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                    Ingredients You Have (Optional)
                  </label>
                  <input
                    type="text"
                    value={genIngredientsText}
                    onChange={(e) => setGenIngredientsText(e.target.value)}
                    placeholder="soya chunks, onion, tomato"
                    className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A6B5C8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={genBudget}
                      onChange={(e) => setGenBudget(e.target.checked)}
                      className="rounded accent-[#0F9F76] dark:accent-[#20D6A1]"
                    />
                    <span>Low-cost focus</span>
                  </label>
                  <button
                    type="submit"
                    disabled={generatingRecipe}
                    className="px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {generatingRecipe ? 'Cooking Recipe...' : 'Build Recipe'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-5 space-y-3">
              {filteredRecipes.length === 0 ? (
                <div className="hm-glass rounded-2xl p-6 text-xs text-slate-500 dark:text-[#A6B5C8]">
                  No recipes match those filters. Try clearing ingredients or switching filters.
                </div>
              ) : (
                filteredRecipes.map((recipe) => {
                  const active = selectedRecipe?.id === recipe.id;
                  return (
                    <div
                      key={recipe.id}
                      onClick={() => setSelectedRecipe(recipe)}
                      className={`hm-glass rounded-2xl p-3.5 flex gap-3.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#0F9F76] dark:border-[#20D6A1] bg-emerald-500/10'
                          : 'hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0D1829] shrink-0 border border-slate-200 dark:border-white/10">
                        <img
                          src={recipe.imageUrl}
                          alt={recipe.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] truncate">
                          {recipe.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8] capitalize mt-0.5">
                          {recipe.cuisine} · {recipe.mealSlot} · {recipe.dietType.replace('_', ' ')}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-mono-num">
                          <span className="font-bold text-[#0F9F76] dark:text-[#20D6A1]">
                            {recipe.proteinPerServing}g protein
                          </span>
                          <span className="text-slate-600 dark:text-[#A6B5C8]">
                            {recipe.caloriesPerServing} kcal
                          </span>
                          <span className="text-slate-600 dark:text-[#A6B5C8]">
                            {recipe.prepMinutes + recipe.cookMinutes} min
                          </span>
                          <span className="text-slate-700 dark:text-[#F5F8FC] font-medium">
                            ₹{recipe.estimatedCostInr}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="xl:col-span-7 hm-glass rounded-2xl overflow-hidden">
              {selectedRecipe ? (
                <>
                  <div className="aspect-[16/9] max-h-64 w-full bg-slate-100 dark:bg-[#0D1829] relative overflow-hidden">
                    <img
                      src={selectedRecipe.imageUrl}
                      alt={selectedRecipe.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div
                    dir={translatedActive && langMeta.rtl ? 'rtl' : 'ltr'}
                    className="p-6 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div>
                        <h3 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                          {translatedActive ? translatedActive.name : selectedRecipe.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1 capitalize">
                          {selectedRecipe.cuisine} · {selectedRecipe.mealSlot} ·{' '}
                          {selectedRecipe.dietType.replace('_', ' ')} · Servings: {selectedRecipe.servings}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {preferredLanguage !== 'en-IN' && (
                          <button
                            type="button"
                            disabled={translatingRecipeId === selectedRecipe.id}
                            onClick={() => void handleTranslateRecipe(selectedRecipe)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl hm-surface text-[#0284C7] dark:text-[#39C6E6] cursor-pointer"
                          >
                            <Languages className="w-3.5 h-3.5" />
                            <span>
                              {translatingRecipeId === selectedRecipe.id
                                ? 'Translating...'
                                : translatedActive
                                ? `Translated (${langMeta.nativeName})`
                                : `Translate (${langMeta.nativeName})`}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={favoritingId === selectedRecipe.id}
                          onClick={() => void handleTogglePreferredRecipe(selectedRecipe)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap cursor-pointer ${
                            data.preferredRecipeIds?.includes(selectedRecipe.id)
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-300'
                              : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              data.preferredRecipeIds?.includes(selectedRecipe.id) ? 'fill-current' : ''
                            }`}
                          />
                          <span>
                            {data.preferredRecipeIds?.includes(selectedRecipe.id)
                              ? 'Preferred in AI Memory'
                              : 'Save Preference'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={loggingRecipeId === selectedRecipe.id}
                          onClick={() => void handleLogRecipeToToday(selectedRecipe)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {loggingRecipeId === selectedRecipe.id
                              ? 'Logging...'
                              : "Log to Today's Meals"}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="text-slate-500 dark:text-[#A6B5C8] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Prep / Cook
                        </p>
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5 font-mono-num">
                          {selectedRecipe.prepMinutes}m + {selectedRecipe.cookMinutes}m
                        </p>
                      </div>
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="text-slate-500 dark:text-[#A6B5C8] flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5" /> Heat Level
                        </p>
                        <p
                          className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5 truncate"
                          title={selectedRecipe.cookingTemp}
                        >
                          {selectedRecipe.cookingTemp}
                        </p>
                      </div>
                      <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl">
                        <p className="text-[#0F9F76] dark:text-[#20D6A1]">Protein / Serving</p>
                        <p className="font-bold text-[#0F9F76] dark:text-[#20D6A1] mt-0.5 font-mono-num">
                          {selectedRecipe.proteinPerServing} g
                        </p>
                      </div>
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Est. Prep Cost</p>
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5 font-mono-num">
                          ₹{selectedRecipe.estimatedCostInr} / serving
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 text-center hm-surface rounded-xl p-3 text-xs">
                      <div>
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Calories</p>
                        <p className="font-bold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                          {selectedRecipe.caloriesPerServing} kcal
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Protein</p>
                        <p className="font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
                          {selectedRecipe.proteinPerServing} g
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Carbs</p>
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                          {selectedRecipe.carbsPerServing} g
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Fats</p>
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                          {selectedRecipe.fatPerServing} g
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-[#A6B5C8]">Fiber</p>
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] font-mono-num">
                          {selectedRecipe.fiberPerServing} g
                        </p>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] uppercase tracking-wide mb-2">
                        Exact Ingredients &amp; State
                      </h4>
                      <div className="border border-slate-200/80 dark:border-white/10 rounded-xl overflow-hidden">
                        <table className="w-full text-xs text-left">
                          <thead className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                            <tr>
                              <th className="py-2 px-3">Ingredient</th>
                              <th className="py-2 px-3 text-right">Qty</th>
                              <th className="py-2 px-3 text-right">Protein</th>
                              <th className="py-2 px-3 text-right">Kcal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                            {selectedRecipe.ingredients.map((ing, idx) => (
                              <tr key={idx}>
                                <td className="py-2 px-3 text-[#172B3A] dark:text-[#F5F8FC]">
                                  {ing.name}{' '}
                                  <span className="text-slate-400 dark:text-[#7E90A6]">({ing.state})</span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num text-slate-700 dark:text-[#A6B5C8]">
                                  {ing.quantity} {ing.unit}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num text-[#0F9F76] dark:text-[#20D6A1] font-semibold">
                                  {ing.proteinG} g
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                                  {ing.calories}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] uppercase tracking-wide mb-2">
                        Step-by-Step Preparation ({selectedRecipe.cookingTemp})
                      </h4>
                      <ol className="space-y-2 text-xs text-slate-700 dark:text-[#A6B5C8] leading-relaxed list-decimal list-inside">
                        {(translatedActive ? translatedActive.steps : selectedRecipe.steps).map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Ingredient Benefits</p>
                        <p className="text-slate-600 dark:text-[#A6B5C8] mt-1 leading-relaxed">
                          {translatedActive ? translatedActive.benefits : selectedRecipe.ingredientBenefits}
                        </p>
                      </div>
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Limitations &amp; Pairings</p>
                        <p className="text-slate-600 dark:text-[#A6B5C8] mt-1 leading-relaxed">
                          {selectedRecipe.ingredientLimitations}
                        </p>
                      </div>
                      <div className="p-3 hm-surface rounded-xl">
                        <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Storage Instructions</p>
                        <p className="text-slate-600 dark:text-[#A6B5C8] mt-1 leading-relaxed">
                          {selectedRecipe.storageInstructions}
                        </p>
                      </div>
                      <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-950 dark:text-amber-200">
                        <p className="font-semibold">Food Safety Precautions</p>
                        <p className="mt-1 leading-relaxed">
                          {translatedActive ? translatedActive.safety : selectedRecipe.safetyPrecautions}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SIDE-BY-SIDE FOOD COMPARISON */}
      {tab === 'compare' && (
        <div className="space-y-6">
          <div className="hm-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                  Side-by-Side Protein Food Comparison (Per 100 g / 100 ml)
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                  Compare protein density, calories, macros, raw/dry/cooked state, and INR cost across up to 3 foods (e.g., Paneer vs Soya Chunks).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareSlugs(['paneer-low-fat', 'soya-chunks-dry', 'tofu-firm'])}
                className="text-xs font-semibold text-[#0F9F76] dark:text-[#20D6A1] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Preset: Paneer vs Soya Chunks vs Tofu
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[0, 1, 2].map((slotIdx) => (
                <div key={slotIdx}>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-[#A6B5C8] mb-1">
                    Food {slotIdx + 1}
                  </label>
                  <select
                    value={compareSlugs[slotIdx] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCompareSlugs((prev) => {
                        const next = [...prev];
                        next[slotIdx] = val;
                        return next;
                      });
                    }}
                    className="w-full px-3 py-2 text-xs hm-input rounded-xl"
                  >
                    {data.foods.map((f) => (
                      <option key={f.slug} value={f.slug}>
                        {f.name} ({f.stateLabel})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {comparedFoods.length >= 2 && (
            <>
              <div className="hm-glass rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Metric</th>
                        {comparedFoods.map((f) => (
                          <th key={f.id} className="py-3 px-4 font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                            {f.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Measurement State
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 capitalize font-semibold">
                            {f.stateLabel}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Protein per 100g
                        </td>
                        {comparedFoods.map((f) => (
                          <td
                            key={f.id}
                            className="py-2.5 px-4 font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num"
                          >
                            {f.proteinPer100g} g
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Calories per 100g
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num">
                            {f.caloriesPer100g} kcal
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Carbohydrates / 100g
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num">
                            {f.carbsPer100g} g
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Fat / 100g
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num">
                            {f.fatPer100g} g
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Fiber / 100g
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num">
                            {f.fiberPer100g} g
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Estimated Cost
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num font-semibold">
                            ₹{f.estimatedPriceInr} ({f.priceUnitLabel})
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Typical Serving Size
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 font-mono-num">
                            {f.servingSizeG} g/ml (
                            {Number(((f.proteinPer100g * f.servingSizeG) / 100).toFixed(1))} g protein)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Main Nutrients
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 text-slate-600 dark:text-[#A6B5C8]">
                            {f.vitaminsMinerals.slice(0, 3).join(', ')}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-[#A6B5C8]">
                          Dietary Suitability
                        </td>
                        {comparedFoods.map((f) => (
                          <td key={f.id} className="py-2.5 px-4 capitalize text-slate-700 dark:text-[#F5F8FC]">
                            {f.dietType.replace('_', ' ')}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="hm-glass rounded-2xl p-5">
                <h4 className="text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] mb-3">
                  Protein (g), Fat (g), and Fiber (g) per 100 g Comparison
                </h4>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={comparedFoods.map((f) => ({
                        name: f.name.split('(')[0].trim(),
                        Protein: f.proteinPer100g,
                        Fat: f.fatPer100g,
                        Fiber: f.fiberPer100g,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="name" tick={tickStyle} />
                      <YAxis tick={tickStyle} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Protein" fill={isDark ? '#20D6A1' : '#0F9F76'} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Fat" fill={isDark ? '#FBBF24' : '#D97706'} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Fiber" fill={isDark ? '#39C6E6' : '#0284C7'} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: 7-DAY PROTEIN PLANNER & AUTO SHOPPING LIST */}
      {tab === 'weekly' && (
        <div className="space-y-6">
          <div className="hm-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                7-Day Personalized Protein Meal Plan &amp; Auto-Generated Grocery List
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                Rotates Breakfast, Lunch, Evening Snack, and Dinner without consecutive-day repetition, then totals every ingredient for shopping.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A6B5C8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={budgetWeeklyOnly}
                  onChange={(e) => setBudgetWeeklyOnly(e.target.checked)}
                  className="rounded accent-[#0F9F76] dark:accent-[#20D6A1]"
                />
                <span>Low-cost meals only</span>
              </label>
              <button
                type="button"
                disabled={generatingWeekly}
                onClick={() => void handleGenerateWeeklyPlan()}
                className="px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {generatingWeekly
                  ? 'Building 7-Day Plan...'
                  : data.weeklyPlan
                  ? 'Regenerate 7-Day Plan'
                  : 'Generate 7-Day Plan'}
              </button>
            </div>
          </div>

          {!data.weeklyPlan ? (
            <div className="hm-glass rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#172B3A] dark:text-[#F5F8FC]">
                No 7-day protein plan generated yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8] max-w-md mx-auto">
                Click &ldquo;Generate 7-Day Plan&rdquo; above to assemble a varied Monday–Sunday protein schedule matched to your dietary profile and automatically compute your weekly grocery list.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 space-y-3">
                {data.weeklyPlan.days.map((day) => (
                  <div key={day.day} className="hm-glass rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-2">
                      <h4 className="font-display text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                        {day.day}
                      </h4>
                      <p className="text-xs font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                        <span className="font-bold text-[#0F9F76] dark:text-[#20D6A1]">
                          {day.totalProteinG} g protein
                        </span>{' '}
                        · {day.totalCalories} kcal · ~₹{day.totalCostInr}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {day.meals.map((m) => (
                        <div key={m.slot} className="p-2.5 hm-surface rounded-xl text-xs">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#7E90A6]">{m.slot}</p>
                          <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5 truncate">
                            {m.recipeName}
                          </p>
                          <p className="text-[11px] text-[#0F9F76] dark:text-[#20D6A1] font-mono-num mt-1">
                            {m.proteinG} g protein · {m.calories} kcal · ₹{m.estimatedCostInr}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="xl:col-span-5 hm-glass rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
                      Weekly Grocery Shopping List
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                      Aggregated from all 28 meals across 7 days
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 dark:text-[#A6B5C8]">Est. Weekly Total</p>
                    <p className="text-base font-bold text-[#0F9F76] dark:text-[#20D6A1] font-mono-num">
                      ₹{totalWeeklyGroceryCost}
                    </p>
                  </div>
                </div>

                {shoppingByCategory.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">No items in your grocery list.</p>
                ) : (
                  <div className="space-y-4">
                    {shoppingByCategory.map(([category, items]) => (
                      <div key={category} className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-500 dark:text-[#A6B5C8]">{category}</p>
                        <div className="divide-y divide-slate-200/70 dark:divide-white/10 border border-slate-200/80 dark:border-white/10 rounded-xl overflow-hidden">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs hm-surface border-0"
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleShoppingItem(item.id)}
                                className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <span
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    item.purchased
                                      ? 'bg-[#0F9F76] dark:bg-[#20D6A1] border-transparent text-white dark:text-[#08111F]'
                                      : 'border-slate-300 dark:border-white/25'
                                  }`}
                                >
                                  {item.purchased && <Check className="w-3 h-3" />}
                                </span>
                                <span
                                  className={`truncate ${
                                    item.purchased
                                      ? 'line-through text-slate-400 dark:text-[#7E90A6]'
                                      : 'text-[#172B3A] dark:text-[#F5F8FC]'
                                  }`}
                                >
                                  {item.ingredientName}
                                </span>
                              </button>
                              <span className="font-mono-num text-slate-600 dark:text-[#A6B5C8] whitespace-nowrap">
                                {item.quantityText}
                              </span>
                              <span className="font-mono-num font-medium text-[#172B3A] dark:text-[#F5F8FC] whitespace-nowrap">
                                ₹{item.estimatedPriceInr}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteShoppingItem(item.id)}
                                className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                                aria-label={`Remove ${item.ingredientName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: AI PROTEIN RECIPE INSTRUCTOR CHAT */}
      {tab === 'chat' && (
        <div className="hm-glass rounded-2xl flex flex-col h-[520px]">
          <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                AI Protein &amp; Cooking Instructor
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                Knows your remaining {data.remainingProteinTodayG} g daily protein target, diet preference, and verified food costs.
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {chatHistory.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-[#A6B5C8]">
                  Try asking any high-protein food, swap, or cooking question:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PROTEIN_CHAT_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleSendProteinChat(q)}
                      className="text-left px-3.5 py-2.5 text-xs font-medium text-[#172B3A] dark:text-[#F5F8FC] hm-surface hover:border-[#0F9F76]/50 rounded-xl cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl p-4 text-xs sm:text-sm leading-relaxed space-y-2.5 ${
                      m.role === 'user'
                        ? 'bg-[#172B3A] dark:bg-[#20D6A1] text-white dark:text-[#08111F]'
                        : 'hm-surface text-[#172B3A] dark:text-[#F5F8FC]'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{m.text}</div>
                    {m.role === 'assistant' && m.followUps && m.followUps.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap gap-2">
                        {m.followUps.map((f, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void handleSendProteinChat(f)}
                            className="px-2.5 py-1 text-xs text-slate-700 dark:text-[#F5F8FC] hm-glass rounded-lg cursor-pointer"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {chatSending && (
              <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
                Checking verified protein foods and cooking steps...
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendProteinChat(chatInput);
            }}
            className="p-4 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask for affordable protein swaps, 30g breakfast ideas, or cooking steps..."
              className="flex-1 px-4 py-2 text-xs sm:text-sm hm-input rounded-xl"
            />
            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
