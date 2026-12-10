import React from 'react';
import { useTheme } from '../context/ThemeContext.tsx';
import type { ExerciseRecord } from '../types/health.ts';

const BODY_PART_COLORS: Record<
  ExerciseRecord['bodyPart'],
  { bgLight: string; bgDark: string; label: string }
> = {
  chest: { bgLight: '#ECFDF5', bgDark: 'rgba(16, 185, 129, 0.08)', label: 'Pectorals' },
  back: { bgLight: '#F0FDF4', bgDark: 'rgba(32, 214, 161, 0.08)', label: 'Lats & Mid-Back' },
  biceps: { bgLight: '#EFF6FF', bgDark: 'rgba(57, 198, 230, 0.08)', label: 'Biceps Brachii' },
  triceps: { bgLight: '#EFF6FF', bgDark: 'rgba(57, 198, 230, 0.08)', label: 'Triceps Brachii' },
  shoulders: { bgLight: '#F0F9FF', bgDark: 'rgba(56, 189, 248, 0.08)', label: 'Deltoids' },
  legs: { bgLight: '#F0FDF4', bgDark: 'rgba(32, 214, 161, 0.08)', label: 'Quads & Glutes' },
  core: { bgLight: '#ECFDF5', bgDark: 'rgba(16, 185, 129, 0.08)', label: 'Core Stabilizers' },
  cardio: { bgLight: '#F8FAFC', bgDark: 'rgba(148, 163, 184, 0.08)', label: 'Cardiorespiratory' },
};

export const ExerciseIllustration: React.FC<{
  bodyPart: ExerciseRecord['bodyPart'];
  name: string;
}> = ({ bodyPart, name }) => {
  const { isDark } = useTheme();
  const theme = BODY_PART_COLORS[bodyPart] || BODY_PART_COLORS.core;

  const bodyStroke = isDark ? '#E2E8F0' : '#0F172A';
  const accentStroke = isDark ? '#20D6A1' : '#0F9F76';
  const guideStroke = isDark ? 'rgba(255,255,255,0.22)' : '#CBD5E1';

  return (
    <div
      className="relative w-full aspect-[4/3] rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col justify-between p-4 dark:bg-[#0D1829]"
      style={{ backgroundColor: isDark ? theme.bgDark : theme.bgLight }}
      aria-label={`${name} anatomical form diagram`}
    >
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-[#C8D4E3] font-medium">
        <span className="capitalize">{bodyPart} Focus</span>
        <span className="text-slate-500 dark:text-[#A6B5C8]">{theme.label}</span>
      </div>

      <svg
        viewBox="0 0 240 130"
        className="w-full h-28 mx-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-hidden="true"
      >
        {/* Alignment baseline */}
        <line x1="20" y1="114" x2="220" y2="114" stroke={guideStroke} strokeWidth="1.5" strokeDasharray="4 4" />

        {bodyPart === 'chest' && (
          <>
            <rect x="65" y="76" width="110" height="10" rx="3" fill={bodyStroke} opacity="0.16" />
            <circle cx="96" cy="54" r="10" fill={bodyStroke} />
            <path d="M96 64 L145 72 L175 96" stroke={bodyStroke} strokeWidth="7" strokeLinecap="round" />
            <path d="M112 66 L112 32" stroke={accentStroke} strokeWidth="6" strokeLinecap="round" />
            <rect x="92" y="26" width="40" height="6" rx="3" fill={accentStroke} />
            <path d="M112 46 L112 22" stroke={accentStroke} strokeWidth="1.5" strokeDasharray="2 2" />
          </>
        )}

        {bodyPart === 'back' && (
          <>
            <circle cx="120" cy="28" r="10" fill={bodyStroke} />
            <path d="M120 38 L120 78" stroke={accentStroke} strokeWidth="10" strokeLinecap="round" />
            <path d="M92 44 L120 42 L148 44" stroke={bodyStroke} strokeWidth="5" strokeLinecap="round" />
            <path d="M92 44 L86 22 M148 44 L154 22" stroke={bodyStroke} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="72" y1="18" x2="168" y2="18" stroke={accentStroke} strokeWidth="4" strokeLinecap="round" />
            <path d="M120 78 L108 112 M120 78 L132 112" stroke={bodyStroke} strokeWidth="6" strokeLinecap="round" />
          </>
        )}

        {(bodyPart === 'biceps' || bodyPart === 'triceps') && (
          <>
            <circle cx="108" cy="28" r="10" fill={bodyStroke} />
            <path d="M108 38 L108 82" stroke={bodyStroke} strokeWidth="8" strokeLinecap="round" />
            <path
              d="M108 44 L124 64 L146 46"
              stroke={accentStroke}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="148" cy="44" r="6" fill={bodyStroke} />
            <path d="M108 82 L100 112 M108 82 L118 112" stroke={bodyStroke} strokeWidth="6" strokeLinecap="round" />
          </>
        )}

        {bodyPart === 'shoulders' && (
          <>
            <circle cx="120" cy="30" r="10" fill={bodyStroke} />
            <path d="M120 40 L120 82" stroke={bodyStroke} strokeWidth="8" strokeLinecap="round" />
            <path d="M84 44 L120 44 L156 44" stroke={accentStroke} strokeWidth="6" strokeLinecap="round" />
            <path d="M84 44 L78 24 M156 44 L162 24" stroke={bodyStroke} strokeWidth="5" strokeLinecap="round" />
            <circle cx="78" cy="20" r="5" fill={accentStroke} />
            <circle cx="162" cy="20" r="5" fill={accentStroke} />
            <path d="M120 82 L110 112 M120 82 L130 112" stroke={bodyStroke} strokeWidth="6" strokeLinecap="round" />
          </>
        )}

        {bodyPart === 'legs' && (
          <>
            <circle cx="102" cy="32" r="10" fill={bodyStroke} />
            <path d="M104 42 L94 74" stroke={bodyStroke} strokeWidth="8" strokeLinecap="round" />
            <path
              d="M94 74 L132 76 L124 112"
              stroke={accentStroke}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M104 46 L132 54" stroke={bodyStroke} strokeWidth="4.5" strokeLinecap="round" />
          </>
        )}

        {bodyPart === 'core' && (
          <>
            <circle cx="66" cy="72" r="9" fill={bodyStroke} />
            <path d="M75 74 L138 78 L184 96" stroke={bodyStroke} strokeWidth="7" strokeLinecap="round" />
            <path
              d="M84 74 L84 98 L98 98"
              stroke={bodyStroke}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="98" y="70" width="36" height="10" rx="5" fill={accentStroke} />
          </>
        )}

        {bodyPart === 'cardio' && (
          <>
            <circle cx="126" cy="28" r="9" fill={bodyStroke} />
            <path d="M122 38 L112 72" stroke={bodyStroke} strokeWidth="7" strokeLinecap="round" />
            <path
              d="M112 72 L138 92 L128 112"
              stroke={accentStroke}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M112 72 L86 92 L74 106"
              stroke={bodyStroke}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M118 46 L142 54 M118 46 L94 58" stroke={bodyStroke} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M46 64 Q64 52 80 64" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 3" />
          </>
        )}
      </svg>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#A6B5C8]">
        <span>Starting Form &amp; Alignment</span>
        <span className="font-mono-num text-[#0F9F76] dark:text-[#20D6A1] font-medium">Controlled Tempo</span>
      </div>
    </div>
  );
};
