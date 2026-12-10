import { ArrowLeft, ArrowRight, Check, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { type LanguageCode, SUPPORTED_LANGUAGES } from '../shared/languages.ts';
import type { AllergyItem } from '../types/health.ts';

const EQUIPMENT_OPTIONS = [
  'Bodyweight Only',
  'Dumbbells',
  'Resistance Bands',
  'Barbell & Rack',
  'Cable Machine',
  'Treadmill / Bike',
];

const CONDITION_OPTIONS = [
  'None',
  'Diabetes / Prediabetes',
  'Hypertension',
  'PCOS / Thyroid',
  'Kidney Condition (Fluid Restricted)',
  'Heart Condition (Fluid Restricted)',
];

export const OnboardingPage: React.FC<{
  onComplete: () => void;
}> = ({ onComplete }) => {
  const { user, profile, allergies, preferredLanguage: ctxLang, refreshSession } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(user?.name || '');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(ctxLang);
  const [age, setAge] = useState(profile?.age ?? 28);
  const [dateOfBirth, setDateOfBirth] = useState(profile?.dateOfBirth ?? '1998-05-14');
  const [heightCm, setHeightCm] = useState(profile?.heightCm ?? 170);
  const [currentWeightKg, setCurrentWeightKg] = useState(profile?.currentWeightKg ?? 72);
  const [targetWeightKg, setTargetWeightKg] = useState(profile?.targetWeightKg ?? 67);
  const [biologicalSex, setBiologicalSex] = useState(profile?.biologicalSex ?? 'male');
  const [country, setCountry] = useState(profile?.country ?? 'India');
  const [location, setLocation] = useState(profile?.location ?? 'Bengaluru');
  const [climateZone, setClimateZone] = useState(profile?.climateZone ?? 'warm');

  const [dietaryPreference, setDietaryPreference] = useState(profile?.dietaryPreference ?? 'vegetarian');
  const [allergyInput, setAllergyInput] = useState('');
  const [intoleranceInput, setIntoleranceInput] = useState('');
  const [allergiesList, setAllergiesList] = useState<AllergyItem[]>(allergies);
  const [medicalConditions, setMedicalConditions] = useState<string[]>(profile?.medicalConditions ?? []);
  const [fluidRestrictionMl, setFluidRestrictionMl] = useState<string>(
    profile?.fluidRestrictionMl ? String(profile.fluidRestrictionMl) : ''
  );
  const [medications, setMedications] = useState(profile?.medications ?? '');

  const [activityLevel, setActivityLevel] = useState(profile?.activityLevel ?? 'moderately_active');
  const [exerciseExperience, setExerciseExperience] = useState(profile?.exerciseExperience ?? 'beginner');
  const [gymAvailable, setGymAvailable] = useState(profile?.gymAvailable ?? false);
  const [availableEquipment, setAvailableEquipment] = useState<string[]>(
    profile?.availableEquipment ?? ['Bodyweight Only', 'Dumbbells']
  );
  const [sleepTargetHours, setSleepTargetHours] = useState(profile?.sleepTargetHours ?? 7.5);
  const [bedtime, setBedtime] = useState(profile?.bedtime ?? '22:30');
  const [wakeTime, setWakeTime] = useState(profile?.wakeTime ?? '06:30');
  const [fitnessGoal, setFitnessGoal] = useState(profile?.fitnessGoal ?? 'fat_loss');
  const [mobilityLimitations, setMobilityLimitations] = useState(profile?.mobilityLimitations ?? '');

  const toggleItem = (arr: string[], val: string, setter: (v: string[]) => void) => {
    if (val === 'None') {
      setter([]);
      return;
    }
    if (arr.includes(val)) setter(arr.filter((x) => x !== val));
    else setter([...arr.filter((x) => x !== 'None'), val]);
  };

  const addAllergy = (kind: 'allergy' | 'intolerance') => {
    const raw = (kind === 'allergy' ? allergyInput : intoleranceInput).trim();
    if (!raw) return;
    setAllergiesList([...allergiesList, { substance: raw, kind }]);
    if (kind === 'allergy') setAllergyInput('');
    else setIntoleranceInput('');
  };

  const needsFluidInput = medicalConditions.some(
    (c) => c.toLowerCase().includes('kidney') || c.toLowerCase().includes('heart')
  );

  const handleFinish = async () => {
    setError(null);
    setSaving(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim() || user?.name,
          preferredLanguage,
          age: Number(age),
          dateOfBirth,
          heightCm: Number(heightCm),
          currentWeightKg: Number(currentWeightKg),
          targetWeightKg: Number(targetWeightKg),
          biologicalSex,
          country,
          location,
          climateZone,
          dietaryPreference,
          activityLevel,
          exerciseExperience,
          gymAvailable,
          availableEquipment,
          sleepTargetHours: Number(sleepTargetHours),
          bedtime,
          wakeTime,
          fitnessGoal,
          medicalConditions,
          fluidRestrictionMl: fluidRestrictionMl ? Number(fluidRestrictionMl) : null,
          medications,
          mobilityLimitations,
          allergiesList,
          dietaryTags: [],
          onboardingCompleted: true,
        }),
      });
      await refreshSession();
      showToast('Personalized health plan ready.');
      onComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save onboarding details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen hm-atmosphere py-10 px-4 text-[#172B3A] dark:text-[#F5F8FC]">
      <div className="max-w-3xl mx-auto hm-glass rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-4">
          <div>
            <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1]">Step {step} of 3</p>
            <h1 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {step === 1
                ? 'Personal, Language & Body Metrics'
                : step === 2
                ? 'Nutrition, Allergies & Medical Context'
                : 'Activity, Sleep & Fitness Goal'}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-xs text-slate-500 dark:text-[#A6B5C8]">
              {Math.round((step / 3) * 100)}% complete
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg hm-surface text-slate-600 dark:text-[#A6B5C8] cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Preferred AI &amp; App Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Biological Sex (for BMR calculation)
              </label>
              <select
                value={biologicalSex}
                onChange={(e) => setBiologicalSex(e.target.value as typeof biologicalSex)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Age (years)</label>
              <input
                type="number"
                min={13}
                max={100}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Date of Birth</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Height (cm)</label>
              <input
                type="number"
                min={100}
                max={240}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Current Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                min={30}
                max={250}
                value={currentWeightKg}
                onChange={(e) => setCurrentWeightKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Target Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                min={30}
                max={250}
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">City / Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">Local Climate</label>
              <select
                value={climateZone}
                onChange={(e) => setClimateZone(e.target.value as typeof climateZone)}
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              >
                <option value="cool">Cool / Temperate</option>
                <option value="moderate">Moderate</option>
                <option value="warm">Warm</option>
                <option value="hot_humid">Hot &amp; Humid</option>
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-2">
                Dietary Preference
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'vegetarian', label: 'Vegetarian' },
                  { id: 'vegan', label: 'Vegan' },
                  { id: 'eggetarian', label: 'Eggetarian' },
                  { id: 'non_vegetarian', label: 'Non-Vegetarian' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDietaryPreference(opt.id as typeof dietaryPreference)}
                    className={`py-2.5 px-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      dietaryPreference === opt.id
                        ? 'bg-emerald-500/15 border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
                        : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Food Allergies
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={allergyInput}
                    onChange={(e) => setAllergyInput(e.target.value)}
                    placeholder="e.g. peanuts, shellfish"
                    className="flex-1 px-3 py-2 text-sm hm-input rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => addAllergy('allergy')}
                    className="px-3 py-2 text-xs font-semibold hm-surface rounded-xl cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Food Intolerances
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={intoleranceInput}
                    onChange={(e) => setIntoleranceInput(e.target.value)}
                    placeholder="e.g. dairy, gluten"
                    className="flex-1 px-3 py-2 text-sm hm-input rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => addAllergy('intolerance')}
                    className="px-3 py-2 text-xs font-semibold hm-surface rounded-xl cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {allergiesList.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-[#A6B5C8] flex flex-wrap gap-3">
                {allergiesList.map((item, i) => (
                  <span key={`${item.substance}-${i}`} className="inline-flex items-center gap-1.5">
                    <span>{item.substance} ({item.kind})</span>
                    <button
                      type="button"
                      onClick={() => setAllergiesList(allergiesList.filter((_, idx) => idx !== i))}
                      className="text-red-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-2">
                Medical Conditions &amp; Restrictions
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CONDITION_OPTIONS.map((cond) => {
                  const selected =
                    cond === 'None' ? medicalConditions.length === 0 : medicalConditions.includes(cond);
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => toggleItem(medicalConditions, cond, setMedicalConditions)}
                      className={`text-left px-3 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/15 border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
                          : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
                      }`}
                    >
                      {cond}
                    </button>
                  );
                })}
              </div>
            </div>

            {needsFluidInput && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Doctor-Prescribed Daily Fluid Limit (ml, optional)
                </label>
                <input
                  type="number"
                  value={fluidRestrictionMl}
                  onChange={(e) => setFluidRestrictionMl(e.target.value)}
                  placeholder="e.g. 1500"
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Current Medications (optional, for safety context only)
              </label>
              <input
                type="text"
                value={medications}
                onChange={(e) => setMedications(e.target.value)}
                placeholder="e.g. Metformin, Vitamin D3 (leave blank if none)"
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Primary Fitness Goal
                </label>
                <select
                  value={fitnessGoal}
                  onChange={(e) => setFitnessGoal(e.target.value as typeof fitnessGoal)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl"
                >
                  <option value="weight_loss">Weight Loss</option>
                  <option value="fat_loss">Fat Loss</option>
                  <option value="weight_gain">Weight Gain</option>
                  <option value="muscle_building">Muscle Building</option>
                  <option value="strength_improvement">Strength Improvement</option>
                  <option value="general_fitness">General Fitness</option>
                  <option value="maintaining_weight">Maintaining Current Weight</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Daily Activity Level
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as typeof activityLevel)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl"
                >
                  <option value="sedentary">Sedentary (Desk Job)</option>
                  <option value="lightly_active">Lightly Active (1–3 days/wk)</option>
                  <option value="moderately_active">Moderately Active (3–5 days/wk)</option>
                  <option value="very_active">Very Active (6–7 days/wk)</option>
                  <option value="athlete">Athlete / Intense Daily Training</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Exercise Experience
                </label>
                <select
                  value={exerciseExperience}
                  onChange={(e) => setExerciseExperience(e.target.value as typeof exerciseExperience)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div className="flex items-center gap-3 pt-5">
                <input
                  id="gym-toggle"
                  type="checkbox"
                  checked={gymAvailable}
                  onChange={(e) => setGymAvailable(e.target.checked)}
                  className="w-4 h-4 accent-[#0F9F76] dark:accent-[#20D6A1]"
                />
                <label htmlFor="gym-toggle" className="text-sm font-medium text-slate-700 dark:text-[#F5F8FC]">
                  I have access to a gym
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-2">
                Available Equipment
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EQUIPMENT_OPTIONS.map((eqName) => {
                  const selected = availableEquipment.includes(eqName);
                  return (
                    <button
                      key={eqName}
                      type="button"
                      onClick={() => toggleItem(availableEquipment, eqName, setAvailableEquipment)}
                      className={`px-3 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/15 border-[#0F9F76] dark:border-[#20D6A1] text-[#0F9F76] dark:text-[#20D6A1]'
                          : 'hm-surface text-slate-700 dark:text-[#A6B5C8]'
                      }`}
                    >
                      {eqName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Sleep Target (hrs)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={5}
                  max={11}
                  value={sleepTargetHours}
                  onChange={(e) => setSleepTargetHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Target Bedtime
                </label>
                <input
                  type="time"
                  value={bedtime}
                  onChange={(e) => setBedtime(e.target.value)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                  Target Wake Time
                </label>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1">
                Injuries or Mobility Limitations (optional)
              </label>
              <input
                type="text"
                value={mobilityLimitations}
                onChange={(e) => setMobilityLimitations(e.target.value)}
                placeholder="e.g. mild knee pain, lower back stiffness"
                className="w-full px-3 py-2 text-sm hm-input rounded-xl"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-200/80 dark:border-white/10">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F8FC] hm-surface rounded-xl cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Generating Personalized Plans...' : 'Complete Setup & Build My Plan'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
