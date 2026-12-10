import { Plus, Search } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import type { FoodRecord } from '../types/health.ts';

export const FoodDatabasePage: React.FC = () => {
  const { showToast } = useToast();
  const [foods, setFoods] = useState<FoodRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cuisineFilter, setCuisineFilter] = useState<'all' | 'Indian' | 'International'>('all');
  const [dietFilter, setDietFilter] = useState<'all' | 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [cuisine, setCuisine] = useState<'Indian' | 'International'>('Indian');
  const [category, setCategory] = useState<'breakfast' | 'snack' | 'lunch' | 'dinner' | 'beverage'>('lunch');
  const [dietType, setDietType] = useState<'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'>('vegetarian');
  const [servingSizeG, setServingSizeG] = useState(200);
  const [servingUnit, setServingUnit] = useState<'g' | 'ml'>('g');
  const [calories, setCalories] = useState(320);
  const [proteinG, setProteinG] = useState(14);
  const [carbsG, setCarbsG] = useState(42);
  const [fatG, setFatG] = useState(9);
  const [fiberG, setFiberG] = useState(6);
  const [estimatedCostInr, setEstimatedCostInr] = useState(50);
  const [addToSlot, setAddToSlot] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadFoods = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ foods: FoodRecord[] }>('/api/foods');
      setFoods(res.foods || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load food database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFoods();
  }, [loadFoods]);

  const handleAddFood = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch('/api/foods', {
        method: 'POST',
        body: JSON.stringify({
          name,
          cuisine,
          category,
          dietType,
          servingSizeG: Number(servingSizeG),
          servingUnit,
          calories: Number(calories),
          proteinG: Number(proteinG),
          carbsG: Number(carbsG),
          fatG: Number(fatG),
          fiberG: Number(fiberG),
          estimatedCostInr: Number(estimatedCostInr),
          addToTodaySlot: addToSlot || undefined,
        }),
      });
      setName('');
      setShowAddForm(false);
      const msg = 'Custom food saved to database' + (addToSlot ? ' and added to today’s meal log.' : '.');
      setSuccessMsg(msg);
      showToast(msg);
      await loadFoods();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save custom food.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = foods.filter((f) => {
    const matchesSearch =
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      f.ingredients.some((i) => i.name.toLowerCase().includes(search.toLowerCase()));
    const matchesCuisine = cuisineFilter === 'all' || f.cuisine === cuisineFilter;
    const matchesDiet = dietFilter === 'all' || f.dietType === dietFilter;
    return matchesSearch && matchesCuisine && matchesDiet;
  });

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-nutrition rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
            Verified Indian &amp; International Food Database
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1">
            Nutrition figures are sourced from IFCT 2017 (ICMR-NIN) and USDA FoodData Central, plus your custom entries.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? 'Close Form' : 'Add Your Own Food'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-[#0F9F76] dark:text-[#20D6A1]">
          {successMsg}
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleAddFood} className="hm-glass rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
            Add Custom Food Entry
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Food Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Homemade Poha with Peanuts"
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Cuisine</label>
              <select
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value as 'Indian' | 'International')}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="Indian">Indian</option>
                <option value="International">International</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Meal Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="breakfast">Breakfast</option>
                <option value="snack">Snack</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="beverage">Beverage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Dietary Type
              </label>
              <select
                value={dietType}
                onChange={(e) => setDietType(e.target.value as typeof dietType)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="vegetarian">Vegetarian</option>
                <option value="vegan">Vegan</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_vegetarian">Non-Vegetarian</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Serving</label>
                <input
                  type="number"
                  min={10}
                  value={servingSizeG}
                  onChange={(e) => setServingSizeG(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Unit</label>
                <select
                  value={servingUnit}
                  onChange={(e) => setServingUnit(e.target.value as 'g' | 'ml')}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl"
                >
                  <option value="g">g</option>
                  <option value="ml">ml</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Calories (kcal)
              </label>
              <input
                type="number"
                value={calories}
                onChange={(e) => setCalories(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Protein (g)</label>
              <input
                type="number"
                step="0.5"
                value={proteinG}
                onChange={(e) => setProteinG(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Carbs (g)</label>
              <input
                type="number"
                step="0.5"
                value={carbsG}
                onChange={(e) => setCarbsG(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Fats (g)</label>
              <input
                type="number"
                step="0.5"
                value={fatG}
                onChange={(e) => setFatG(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Fiber (g)</label>
              <input
                type="number"
                step="0.5"
                value={fiberG}
                onChange={(e) => setFiberG(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Est. Cost (₹)
              </label>
              <input
                type="number"
                value={estimatedCostInr}
                onChange={(e) => setEstimatedCostInr(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Log to Today’s Plan (optional)
              </label>
              <select
                value={addToSlot}
                onChange={(e) => setAddToSlot(e.target.value)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="">Save to database only</option>
                <option value="breakfast">Add &amp; log as Breakfast</option>
                <option value="mid_morning_snack">Add &amp; log as Mid-Morning Snack</option>
                <option value="lunch">Add &amp; log as Lunch</option>
                <option value="evening_snack">Add &amp; log as Evening Snack</option>
                <option value="dinner">Add &amp; log as Dinner</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Custom Food'}
          </button>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="hm-glass rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search idli, oats, paneer, chicken, quinoa..."
            className="w-full pl-9 pr-3 py-2 text-sm hm-input rounded-xl"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 hm-surface rounded-xl">
            {(['all', 'Indian', 'International'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCuisineFilter(c)}
                className={`px-3 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                  cuisineFilter === c
                    ? 'bg-[#0F9F76] dark:bg-[#20D6A1] text-white dark:text-[#08111F]'
                    : 'text-slate-600 dark:text-[#A6B5C8]'
                }`}
              >
                {c === 'all' ? 'All Cuisines' : c}
              </button>
            ))}
          </div>

          <select
            value={dietFilter}
            onChange={(e) => setDietFilter(e.target.value as typeof dietFilter)}
            className="px-3 py-1.5 text-xs font-medium hm-input rounded-xl"
          >
            <option value="all">All Diet Types</option>
            <option value="vegan">Vegan</option>
            <option value="vegetarian">Vegetarian</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="non_vegetarian">Non-Vegetarian</option>
          </select>
        </div>
      </div>

      {/* Foods Data Table */}
      <div className="hm-glass rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500 dark:text-[#A6B5C8]">Loading verified foods...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-sm text-slate-500 dark:text-[#A6B5C8] text-center">
            No matching foods found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="hm-surface border-b border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-[#A6B5C8]">
                  <th className="px-4 py-3 font-medium">Food &amp; Source</th>
                  <th className="px-4 py-3 font-medium">Diet / Cuisine</th>
                  <th className="px-4 py-3 font-medium text-right">Serving</th>
                  <th className="px-4 py-3 font-medium text-right">Calories</th>
                  <th className="px-4 py-3 font-medium text-right">Protein</th>
                  <th className="px-4 py-3 font-medium text-right">Carbs</th>
                  <th className="px-4 py-3 font-medium text-right">Fats</th>
                  <th className="px-4 py-3 font-medium text-right">Fiber</th>
                  <th className="px-4 py-3 font-medium text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                {filtered.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-500/5 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] text-sm">{f.name}</p>
                      <p className="text-slate-400 dark:text-[#7E90A6] mt-0.5">{f.sourceLabel}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-[#A6B5C8] capitalize">
                      {f.dietType.replace(/_/g, ' ')} · {f.cuisine}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      {f.servingSizeG} {f.servingUnit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
                      {f.calories} kcal
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-[#0F9F76] dark:text-[#20D6A1] font-medium">
                      {f.proteinG} g
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      {f.carbsG} g
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      {f.fatG} g
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      {f.fiberG} g
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600 dark:text-[#A6B5C8]">
                      ₹{f.estimatedCostInr}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
