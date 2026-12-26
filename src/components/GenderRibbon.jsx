import React from 'react';
import { Users } from 'lucide-react';

/**
 * Parse community gender votes (or fallback gender string) into Pink (Female) vs Blue (Male) percentages & raw counts.
 */
export function parseGenderDistribution(fragrance) {
  const gv = fragrance?.gender_votes || fragrance?.notes?.gender_votes;
  if (gv && typeof gv === 'object') {
    const female = Number(gv.female || 0);
    const moreFemale = Number(gv.more_female || 0);
    const unisex = Number(gv.unisex || 0);
    const moreMale = Number(gv.more_male || 0);
    const male = Number(gv.male || 0);
    const total = Number(gv.total || (female + moreFemale + unisex + moreMale + male));

    if (total > 0) {
      const fSide = female + moreFemale + unisex * 0.5;
      const pinkPct = Math.round((fSide / total) * 100);
      const bluePct = Math.max(0, 100 - pinkPct);
      return {
        hasVotes: true,
        total,
        pinkPct,
        bluePct,
        raw: { female, moreFemale, unisex, moreMale, male },
      };
    }
  }

  const g = (fragrance?.gender || '').trim().toLowerCase();
  if (g === 'female' || g === 'women') {
    return { hasVotes: false, total: 0, pinkPct: 100, bluePct: 0, raw: null };
  }
  if (g === 'male' || g === 'men') {
    return { hasVotes: false, total: 0, pinkPct: 0, bluePct: 100, raw: null };
  }
  if (g === 'unisex') {
    return { hasVotes: false, total: 0, pinkPct: 50, bluePct: 50, raw: null };
  }
  return { hasVotes: false, total: 0, pinkPct: 50, bluePct: 50, raw: null };
}

function formatCompactLabel(dist) {
  if (!dist) return '50/50';
  if (!dist.hasVotes) {
    if (dist.pinkPct === 100) return '100% F';
    if (dist.bluePct === 100) return '100% M';
    return '50/50';
  }
  if (dist.pinkPct === dist.bluePct) return '50/50';
  if (dist.pinkPct >= 65) return `${dist.pinkPct}% F`;
  if (dist.bluePct >= 65) return `${dist.bluePct}% M`;
  return `${dist.pinkPct}F · ${dist.bluePct}M`;
}

/**
 * Visual Pink (Female) vs Blue (Male) community vote ribbon.
 */
export default function GenderRibbon({ fragrance, compact = false }) {
  const dist = parseGenderDistribution(fragrance);
  if (!dist) return null;

  const tooltip = dist.raw
    ? `Community Gender Votes (${dist.total.toLocaleString()}): Female ${dist.raw.female}, More Female ${dist.raw.moreFemale}, Unisex ${dist.raw.unisex}, More Male ${dist.raw.moreMale}, Male ${dist.raw.male}`
    : `Target Gender: ${formatCompactLabel(dist)}`;

  if (compact) {
    return (
      <div className="min-w-0" title={tooltip}>
        <div className="flex items-center justify-between text-[10px] font-mono leading-none mb-1">
          <span className="text-pink-500 font-bold">♀</span>
          <span className="text-blue-500 font-bold">♂</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
          {dist.pinkPct > 0 && (
            <div
              className="h-full bg-gradient-to-r from-pink-500 to-pink-400 transition-all"
              style={{ width: `${dist.pinkPct}%` }}
            />
          )}
          {dist.bluePct > 0 && (
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all"
              style={{ width: `${dist.bluePct}%` }}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full" title={tooltip}>
      <div className="flex items-center justify-between text-[11px] font-mono font-semibold mb-1.5 gap-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-pink-400">
            <span className="w-2 h-2 rounded-full bg-pink-500" />
            Female {dist.pinkPct}%
          </span>
          <span className="inline-flex items-center gap-1 text-blue-400">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            Male {dist.bluePct}%
          </span>
        </div>
        {dist.hasVotes && (
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
            <Users className="w-3 h-3" />
            {dist.total.toLocaleString()}
          </span>
        )}
      </div>
      <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
        {dist.pinkPct > 0 && (
          <div
            className="h-full bg-gradient-to-r from-pink-500 to-pink-400 transition-all"
            style={{ width: `${dist.pinkPct}%` }}
          />
        )}
        {dist.bluePct > 0 && (
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all"
            style={{ width: `${dist.bluePct}%` }}
          />
        )}
      </div>
    </div>
  );
}
