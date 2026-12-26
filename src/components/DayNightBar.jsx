import React from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * Parse day_night metadata (object, JSON string, or keyword string) into normalized day/night weights.
 */
export function parseDayNight(raw) {
  let dn = raw;
  if (typeof dn === 'string') {
    const trimmed = dn.trim();
    if (trimmed.startsWith('{')) {
      try {
        dn = JSON.parse(trimmed);
      } catch {
        dn = null;
      }
    } else if (/night/i.test(trimmed) && !/day/i.test(trimmed)) {
      dn = { day: 30, night: 70 };
    } else if (/day/i.test(trimmed) && !/night/i.test(trimmed)) {
      dn = { day: 70, night: 30 };
    } else {
      dn = null;
    }
  }

  const rawDay = Number(dn?.day);
  const rawNight = Number(dn?.night);
  const hasDay = !Number.isNaN(rawDay) && rawDay >= 0;
  const hasNight = !Number.isNaN(rawNight) && rawNight >= 0;

  if (!hasDay && !hasNight) {
    return { dayWidth: 50, nightWidth: 50 };
  }

  const d = hasDay ? rawDay : Math.max(0, 100 - rawNight);
  const n = hasNight ? rawNight : Math.max(0, 100 - rawDay);
  const total = d + n;
  if (total <= 0) {
    return { dayWidth: 50, nightWidth: 50 };
  }

  return {
    dayWidth: Math.round((d / total) * 100),
    nightWidth: Math.round((n / total) * 100),
  };
}

/**
 * Visual Day / Night split bar (Sun vs Moon) without percentage text.
 */
export default function DayNightBar({ dayNight, compact = false, ribbon = false }) {
  const { dayWidth, nightWidth } = parseDayNight(dayNight);

  if (ribbon) {
    const label = dayWidth === nightWidth
      ? '50/50'
      : dayWidth >= 60
        ? `${dayWidth}% Day`
        : nightWidth >= 60
          ? `${nightWidth}% Night`
          : `${dayWidth}D · ${nightWidth}N`;

    return (
      <div className="min-w-0" title={`Day ${dayWidth}% · Night ${nightWidth}%`}>
        <div className="flex items-center justify-between text-[10px] font-mono leading-none mb-1">
          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold shrink-0">
            <Sun className="w-2.5 h-2.5" />
            <span>/</span>
            <Moon className="w-2.5 h-2.5 text-indigo-500 dark:text-sky-400" />
          </span>
          <span className="text-slate-700 dark:text-zinc-300 font-bold truncate ml-1">
            {label}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all"
            style={{ width: `${dayWidth}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-all"
            style={{ width: `${nightWidth}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={compact ? 'w-44 sm:w-52' : 'w-full'}>
      <div className="flex items-center justify-between text-[10px] font-mono font-semibold mb-1">
        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
          <Sun className="w-3 h-3" />
          Day
        </span>
        <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-sky-400">
          Night
          <Moon className="w-3 h-3" />
        </span>
      </div>
      <div
        className="w-full h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800"
        title="Day vs Night wearability"
      >
        <div
          className="h-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all"
          style={{ width: `${dayWidth}%` }}
        />
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-all"
          style={{ width: `${nightWidth}%` }}
        />
      </div>
    </div>
  );
}
