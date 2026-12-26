import React from 'react';
import { Sun, Snowflake } from 'lucide-react';

/**
 * Compute Summer vs Winter ratio from notes.summer_winter_ratio, seasons, or community_votes.
 */
export function parseSummerWinter(fragrance) {
  const swr = fragrance?.summer_winter_ratio || fragrance?.notes?.summer_winter_ratio;
  if (swr && typeof swr === 'object' && swr.summer_pct != null && swr.winter_pct != null) {
    const s = Math.round(Number(swr.summer_pct));
    const w = Math.max(0, 100 - s);
    if (!Number.isNaN(s)) return { summerPct: s, winterPct: w, hasData: true };
  }

  const cv = fragrance?.notes?.community_votes;
  if (cv && typeof cv === 'object' && (cv.summer != null || cv.winter != null)) {
    const s = Number(cv.summer || 0);
    const w = Number(cv.winter || 0);
    if (s + w > 0) {
      const summerPct = Math.round((s / (s + w)) * 100);
      return { summerPct, winterPct: 100 - summerPct, hasData: true };
    }
  }

  const seasons = fragrance?.seasons;
  if (seasons && typeof seasons === 'object' && (seasons.summer != null || seasons.winter != null)) {
    const s = Number(seasons.summer || 0);
    const w = Number(seasons.winter || 0);
    if (s + w > 0) {
      const summerPct = Math.round((s / (s + w)) * 100);
      return { summerPct, winterPct: 100 - summerPct, hasData: true };
    }
  }

  const ps = (fragrance?.primary_season || '').toLowerCase();
  if (/summer|spring/.test(ps)) return { summerPct: 75, winterPct: 25, hasData: true };
  if (/winter|fall|autumn/.test(ps)) return { summerPct: 25, winterPct: 75, hasData: true };

  return { summerPct: 50, winterPct: 50, hasData: false };
}

/**
 * Visual Summer (Amber/Orange) vs Winter (Cyan/Blue) ribbon.
 */
export default function SeasonRibbon({ fragrance, compact = false }) {
  const { summerPct, winterPct } = parseSummerWinter(fragrance);

  if (compact) {
    return (
      <div className="min-w-0" title={`Summer ${summerPct}% · Winter ${winterPct}%`}>
        <div className="flex items-center justify-between text-[10px] font-mono leading-none mb-1">
          <Sun className="w-2.5 h-2.5 text-amber-500" />
          <Snowflake className="w-2.5 h-2.5 text-sky-400" />
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
          {summerPct > 0 && (
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
              style={{ width: `${summerPct}%` }}
            />
          )}
          {winterPct > 0 && (
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-sky-500 transition-all"
              style={{ width: `${winterPct}%` }}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full" title={`Summer ${summerPct}% · Winter ${winterPct}%`}>
      <div className="flex items-center justify-between text-[11px] font-mono font-semibold mb-1.5 gap-2">
        <span className="inline-flex items-center gap-1 text-amber-400">
          <Sun className="w-3.5 h-3.5" />
          Summer {summerPct}%
        </span>
        <span className="inline-flex items-center gap-1 text-sky-300">
          Winter {winterPct}%
          <Snowflake className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
        {summerPct > 0 && (
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
            style={{ width: `${summerPct}%` }}
          />
        )}
        {winterPct > 0 && (
          <div
            className="h-full bg-gradient-to-r from-sky-400 to-sky-500 transition-all"
            style={{ width: `${winterPct}%` }}
          />
        )}
      </div>
    </div>
  );
}
