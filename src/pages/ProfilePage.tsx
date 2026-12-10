import { Check, CheckCircle2, Globe, Monitor, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../shared/languages.ts';
import type { ThemePreference } from '../types/health.ts';

export const ProfilePage: React.FC = () => {
  const {
    user,
    profile,
    allergies,
    preferredLanguage,
    updatePreferences,
    verifyEmailCode,
    resendVerificationCode,
    previewVerificationCode,
    refreshSession,
  } = useAuth();
  const { themePreference, setThemePreference } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [age, setAge] = useState(profile?.age ?? 28);
  const [dateOfBirth, setDateOfBirth] = useState(profile?.dateOfBirth ?? '1998-05-14');
  const [heightCm, setHeightCm] = useState(profile?.heightCm ?? 170);
  const [currentWeightKg, setCurrentWeightKg] = useState(profile?.currentWeightKg ?? 70);
  const [targetWeightKg, setTargetWeightKg] = useState(profile?.targetWeightKg ?? 66);
  const [biologicalSex, setBiologicalSex] = useState(profile?.biologicalSex ?? 'male');
  const [country, setCountry] = useState(profile?.country ?? 'India');
  const [location, setLocation] = useState(profile?.location ?? 'Bengaluru');
  const [climateZone, setClimateZone] = useState(profile?.climateZone ?? 'warm');
  const [dietaryPreference, setDietaryPreference] = useState(profile?.dietaryPreference ?? 'vegetarian');
  const [activityLevel, setActivityLevel] = useState(profile?.activityLevel ?? 'moderately_active');
  const [exerciseExperience, setExerciseExperience] = useState(profile?.exerciseExperience ?? 'beginner');
  const [gymAvailable, setGymAvailable] = useState(profile?.gymAvailable ?? false);
  const [fitnessGoal, setFitnessGoal] = useState(profile?.fitnessGoal ?? 'general_fitness');
  const [medications, setMedications] = useState(profile?.medications ?? '');
  const [mobilityLimitations, setMobilityLimitations] = useState(profile?.mobilityLimitations ?? '');
  const [fluidRestrictionMl, setFluidRestrictionMl] = useState(
    profile?.fluidRestrictionMl ? String(profile.fluidRestrictionMl) : ''
  );

  const [verifyCode, setVerifyCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setSavingPrefs(true);
    try {
      await updatePreferences({ preferredLanguage: nextLang });
      showToast('Preferred AI language updated.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to update language.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleThemeSelect = async (nextTheme: ThemePreference) => {
    setThemePreference(nextTheme);
    setSavingPrefs(true);
    try {
      await updatePreferences({ themePreference: nextTheme });
      showToast(`Theme set to ${nextTheme}.`, 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save theme preference.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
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
          availableEquipment: profile?.availableEquipment ?? [],
          sleepTargetHours: profile?.sleepTargetHours ?? 7.5,
          bedtime: profile?.bedtime ?? '22:30',
          wakeTime: profile?.wakeTime ?? '06:30',
          fitnessGoal,
          medicalConditions: profile?.medicalConditions ?? [],
          fluidRestrictionMl: fluidRestrictionMl ? Number(fluidRestrictionMl) : null,
          medications,
          mobilityLimitations,
          allergiesList: allergies,
          dietaryTags: [],
          onboardingCompleted: true,
        }),
      });
      await refreshSession();
      const text = 'Health profile saved and daily targets updated.';
      setMsg(text);
      showToast(text, 'success');
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unable to save profile.';
      setError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account & Verification Header */}
      <div className="hm-glass rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/src/assets/images/avatar_wellness_member_1796493278920.jpg"
            alt={user?.name || 'Member avatar'}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-white/15"
          />
          <div>
            <h2 className="font-display text-xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">{user?.name}</h2>
            <p className="text-xs text-slate-500 dark:text-[#A6B5C8]">
              {user?.email} · {user?.emailVerified ? 'Verified Email' : 'Email Unverified'} · Role: {user?.role}
            </p>
          </div>
        </div>

        {!user?.emailVerified && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="6-digit code"
              className="w-28 px-2.5 py-1.5 text-xs hm-input rounded-lg font-mono-num"
            />
            <button
              type="button"
              onClick={() => void verifyEmailCode(verifyCode)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F9F76] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-lg cursor-pointer"
            >
              Verify
            </button>
            <button
              type="button"
              onClick={() => void resendVerificationCode()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C8D4E3] bg-slate-100 dark:bg-white/10 rounded-lg cursor-pointer"
            >
              Send Code
            </button>
          </div>
        )}
      </div>

      {/* Language & Theme Appearance Preferences */}
      <div className="hm-glass rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div>
          <label className="block text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] mb-1.5 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
            <span>Preferred AI Language</span>
          </label>
          <select
            value={preferredLanguage}
            disabled={savingPrefs}
            onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
            className="w-full px-3 py-2 text-sm hm-input rounded-xl"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} — {lang.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] mb-1.5">
            Theme Appearance
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'dark', label: 'Dark', icon: Moon },
                { key: 'light', label: 'Light', icon: Sun },
                { key: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = themePreference === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={savingPrefs}
                  onClick={() => void handleThemeSelect(key)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#172B3A] border-[#172B3A] text-white dark:bg-[#20D6A1] dark:border-[#20D6A1] dark:text-[#08111F]'
                      : 'hm-surface text-slate-600 dark:text-[#A6B5C8] hover:border-emerald-400/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {previewVerificationCode && !user?.emailVerified && (
        <div className="p-3 rounded-xl hm-surface text-xs text-slate-700 dark:text-[#C8D4E3]">
          Preview Verification Code:{' '}
          <span className="font-mono-num font-bold text-[#0F9F76] dark:text-[#20D6A1]">
            {previewVerificationCode}
          </span>
        </div>
      )}

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-[#20D6A1] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="hm-glass rounded-2xl p-6 space-y-5">
        <h3 className="font-display text-base font-semibold text-[#172B3A] dark:text-[#F5F8FC]">
          Editable Health &amp; Fitness Profile
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">Age</label>
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Date of Birth
            </label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Height (cm)
            </label>
            <input
              type="number"
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Current Weight (kg)
            </label>
            <input
              type="number"
              step="0.5"
              value={currentWeightKg}
              onChange={(e) => setCurrentWeightKg(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Target Weight (kg)
            </label>
            <input
              type="number"
              step="0.5"
              value={targetWeightKg}
              onChange={(e) => setTargetWeightKg(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Biological Sex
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
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              City / Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">Climate</label>
            <select
              value={climateZone}
              onChange={(e) => setClimateZone(e.target.value as typeof climateZone)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            >
              <option value="cool">Cool</option>
              <option value="moderate">Moderate</option>
              <option value="warm">Warm</option>
              <option value="hot_humid">Hot &amp; Humid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Dietary Preference
            </label>
            <select
              value={dietaryPreference}
              onChange={(e) => setDietaryPreference(e.target.value as typeof dietaryPreference)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            >
              <option value="vegetarian">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="non_vegetarian">Non-Vegetarian</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Fitness Goal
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
              <option value="maintaining_weight">Maintaining Weight</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Activity Level
            </label>
            <select
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value as typeof activityLevel)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            >
              <option value="sedentary">Sedentary</option>
              <option value="lightly_active">Lightly Active</option>
              <option value="moderately_active">Moderately Active</option>
              <option value="very_active">Very Active</option>
              <option value="athlete">Athlete</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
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
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Fluid Limit (ml, optional)
            </label>
            <input
              type="number"
              value={fluidRestrictionMl}
              onChange={(e) => setFluidRestrictionMl(e.target.value)}
              placeholder="Leave blank if none"
              className="w-full px-3 py-2 text-sm hm-input rounded-xl font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Medications (safety context only)
            </label>
            <input
              type="text"
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#C8D4E3] mb-1">
              Mobility Limitations / Injuries
            </label>
            <input
              type="text"
              value={mobilityLimitations}
              onChange={(e) => setMobilityLimitations(e.target.value)}
              className="w-full px-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-200/70 dark:border-white/10">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C8D4E3]">
            <input
              type="checkbox"
              checked={gymAvailable}
              onChange={(e) => setGymAvailable(e.target.checked)}
              className="w-4 h-4 accent-[#0F9F76] dark:accent-[#20D6A1]"
            />
            <span>Gym access available</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Updating Plans...' : 'Save & Recalculate Plans'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
