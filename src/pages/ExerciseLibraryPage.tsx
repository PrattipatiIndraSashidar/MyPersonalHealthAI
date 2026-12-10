import { Camera, Languages, Loader2, Search } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ExerciseIllustration } from '../components/ExerciseIllustration.tsx';
import { PostureCheckModal } from '../components/PostureCheckModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { getLanguageMeta, translateUi } from '../shared/languages.ts';
import type { ExerciseRecord } from '../types/health.ts';

const BODY_PARTS: Array<{ key: 'all' | ExerciseRecord['bodyPart']; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'biceps', label: 'Biceps' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'legs', label: 'Legs' },
  { key: 'core', label: 'Core' },
  { key: 'cardio', label: 'Cardio' },
];

interface TranslatedExerciseGuide {
  startingPosition: string;
  steps: string[];
  commonMistakes: string[];
  safetyPrecautions: string[];
}

export const ExerciseLibraryPage: React.FC = () => {
  const { preferredLanguage } = useAuth();
  const { showToast } = useToast();
  const langMeta = getLanguageMeta(preferredLanguage);

  const [exercises, setExercises] = useState<ExerciseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [bodyPart, setBodyPart] = useState<'all' | ExerciseRecord['bodyPart']>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ExerciseRecord | null>(null);
  const [postureOpen, setPostureOpen] = useState(false);

  // On-demand multilingual exercise translation cache keyed by `${exId}:${language}`
  const [translatedMap, setTranslatedMap] = useState<Record<string, TranslatedExerciseGuide>>({});
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ exercises: ExerciseRecord[] }>('/api/exercises')
      .then((res) => {
        setExercises(res.exercises || []);
        if (res.exercises?.length) setSelected(res.exercises[0]);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = exercises.filter((ex) => {
    const matchPart = bodyPart === 'all' || ex.bodyPart === bodyPart;
    const matchText =
      ex.name.toLowerCase().includes(search.toLowerCase()) ||
      ex.targetMuscle.toLowerCase().includes(search.toLowerCase());
    return matchPart && matchText;
  });

  const handleTranslateSelected = async (ex: ExerciseRecord) => {
    if (preferredLanguage === 'en-IN') return;
    const key = `${ex.id}:${preferredLanguage}`;
    if (translatedMap[key]) {
      setTranslatedMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    const items = [
      ex.startingPosition,
      ...ex.steps,
      ...ex.commonMistakes,
      ...ex.safetyPrecautions,
    ].slice(0, 24);

    setTranslatingKey(key);
    try {
      const res = await apiFetch<{ translations: string[] }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          items,
          targetLanguage: preferredLanguage,
          domain: 'exercise',
        }),
      });
      const out = res.translations || [];
      const stepsEnd = 1 + ex.steps.length;
      const mistakesEnd = stepsEnd + ex.commonMistakes.length;
      setTranslatedMap((prev) => ({
        ...prev,
        [key]: {
          startingPosition: out[0] ?? ex.startingPosition,
          steps: ex.steps.map((orig, idx) => out[1 + idx] ?? orig),
          commonMistakes: ex.commonMistakes.map((orig, idx) => out[stepsEnd + idx] ?? orig),
          safetyPrecautions: ex.safetyPrecautions.map((orig, idx) => out[mistakesEnd + idx] ?? orig),
        },
      }));
      showToast(`Translated form cues to ${langMeta.nativeName}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslatingKey(null);
    }
  };

  const activeCacheKey = selected ? `${selected.id}:${preferredLanguage}` : '';
  const activeTranslated = activeCacheKey ? translatedMap[activeCacheKey] : undefined;

  return (
    <div className="space-y-6">
      <div className="hm-glass hm-card-workout rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              Exercise Library
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-0.5">
              Detailed starting position, step-by-step form cues, common mistakes, safety precautions, and progression tiers.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercise or muscle..."
              className="w-full pl-9 pr-3 py-2 text-sm hm-input rounded-xl"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2">
          {BODY_PARTS.map((bp) => (
            <button
              key={bp.key}
              type="button"
              onClick={() => setBodyPart(bp.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                bodyPart === bp.key
                  ? 'bg-[#172B3A] border-[#172B3A] text-white dark:bg-[#20D6A1] dark:border-[#20D6A1] dark:text-[#08111F]'
                  : 'hm-surface text-slate-700 dark:text-[#C8D4E3] hover:border-emerald-400/50'
              }`}
            >
              {bp.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 hm-glass rounded-2xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Exercise List */}
          <div className="lg:col-span-5 hm-glass rounded-2xl divide-y divide-slate-200/70 dark:divide-white/10 max-h-[680px] overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 dark:text-[#A6B5C8] text-center">
                No exercises match that filter.
              </p>
            ) : (
              filtered.map((ex) => {
                const isSelected = selected?.id === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setSelected(ex)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/80 dark:bg-[#20D6A1]/15'
                        : 'hover:bg-slate-50/70 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-[#172B3A] dark:text-[#F5F8FC]">{ex.name}</span>
                      <span className="text-xs text-slate-500 dark:text-[#A6B5C8] capitalize">{ex.bodyPart}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1">
                      {ex.targetMuscle} · {ex.equipment} · <span className="capitalize">{ex.difficulty}</span>
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Exercise Form Guide */}
          <div className="lg:col-span-7">
            {selected ? (
              <div className="hm-glass rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#0F9F76] dark:text-[#20D6A1] capitalize">
                      {selected.bodyPart} · {selected.equipment} · {selected.difficulty}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC] mt-0.5">
                      {selected.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#A6B5C8] mt-1">
                      Target Muscle: {selected.targetMuscle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-xs font-mono-num text-slate-700 dark:text-[#C8D4E3] hm-surface rounded-xl px-3 py-2">
                      {selected.defaultSets} sets × {selected.defaultReps} · Rest {selected.restSeconds}s
                    </div>
                    {preferredLanguage !== 'en-IN' && (
                      <button
                        type="button"
                        disabled={translatingKey === activeCacheKey}
                        onClick={() => void handleTranslateSelected(selected)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface hover:border-emerald-400/60 rounded-xl cursor-pointer disabled:opacity-60"
                      >
                        {translatingKey === activeCacheKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Languages className="w-3.5 h-3.5 text-[#0F9F76] dark:text-[#20D6A1]" />
                        )}
                        <span>
                          {activeTranslated
                            ? 'Show English'
                            : `${translateUi(preferredLanguage, 'action.translate')} (${langMeta.nativeName})`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPostureOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F9F76] hover:bg-[#0D8A66] dark:bg-[#20D6A1] dark:text-[#08111F] rounded-xl cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Check Form with Camera</span>
                    </button>
                  </div>
                </div>

                <ExerciseIllustration bodyPart={selected.bodyPart} name={selected.name} />

                <div
                  className="space-y-4 text-sm"
                  dir={activeTranslated && langMeta.rtl ? 'rtl' : 'ltr'}
                >
                  <div>
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] mb-1">
                      Correct Starting Position
                    </h4>
                    <p className="text-slate-600 dark:text-[#A6B5C8] text-xs leading-relaxed">
                      {activeTranslated ? activeTranslated.startingPosition : selected.startingPosition}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-[#C8D4E3] mb-1">
                      Step-by-Step Instructions
                    </h4>
                    <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600 dark:text-[#A6B5C8]">
                      {(activeTranslated ? activeTranslated.steps : selected.steps).map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <div>
                      <h4 className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">
                        Common Mistakes
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-[#A6B5C8]">
                        {(activeTranslated ? activeTranslated.commonMistakes : selected.commonMistakes).map(
                          (m, idx) => (
                            <li key={idx}>{m}</li>
                          )
                        )}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-red-700 dark:text-red-300 mb-1">
                        Safety Precautions
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-[#A6B5C8]">
                        {(activeTranslated
                          ? activeTranslated.safetyPrecautions
                          : selected.safetyPrecautions
                        ).map((p, idx) => (
                          <li key={idx}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                    dir="ltr"
                  >
                    <div className="p-3 rounded-xl hm-surface">
                      <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block mb-1">Beginner</span>
                      <span className="text-slate-600 dark:text-[#A6B5C8]">{selected.variations.beginner}</span>
                    </div>
                    <div className="p-3 rounded-xl hm-surface">
                      <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block mb-1">
                        Intermediate
                      </span>
                      <span className="text-slate-600 dark:text-[#A6B5C8]">
                        {selected.variations.intermediate}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl hm-surface">
                      <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC] block mb-1">Advanced</span>
                      <span className="text-slate-600 dark:text-[#A6B5C8]">{selected.variations.advanced}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {postureOpen && selected && (
        <PostureCheckModal exerciseName={selected.name} onClose={() => setPostureOpen(false)} />
      )}
    </div>
  );
};
