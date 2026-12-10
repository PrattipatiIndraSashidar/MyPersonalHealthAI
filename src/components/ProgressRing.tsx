import React from 'react';

interface ProgressRingProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: 'emerald' | 'aqua' | 'amber' | 'indigo';
  centerLabel?: string;
  centerSublabel?: string;
  ariaLabel?: string;
}

const STROKE_COLORS: Record<NonNullable<ProgressRingProps['color']>, { light: string; dark: string }> = {
  emerald: { light: '#0F9F76', dark: '#20D6A1' },
  aqua: { light: '#0284C7', dark: '#39C6E6' },
  amber: { light: '#D97706', dark: '#FBBF24' },
  indigo: { light: '#4F46E5', dark: '#818CF8' },
};

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  max,
  size = 92,
  strokeWidth = 8,
  color = 'emerald',
  centerLabel,
  centerSublabel,
  ariaLabel,
}) => {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const palette = STROKE_COLORS[color];

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel || `${pct}% complete`}
    >
      <svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200/80 dark:stroke-white/10"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-700 ease-out dark:hidden"
          stroke={palette.light}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-700 ease-out hidden dark:block"
          stroke={palette.dark}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight pointer-events-none px-1">
        <span className="font-mono-num text-sm font-bold text-[#172B3A] dark:text-[#F5F8FC]">
          {centerLabel ?? `${pct}%`}
        </span>
        {centerSublabel && (
          <span className="text-[10px] text-slate-500 dark:text-[#A6B5C8] truncate max-w-full">
            {centerSublabel}
          </span>
        )}
      </div>
    </div>
  );
};
