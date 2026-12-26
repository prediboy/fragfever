import React, { useState, useMemo } from 'react';
import { FlaskConical, Sparkles, MessageCircle, ShoppingBag, Check, ArrowLeft, Star, SlidersHorizontal, Grid } from 'lucide-react';

const SAMPLE_DECANT_QUOTES = [
  {
    size: '2ml', ml: 2, price: 95, seller: 'RP Decants',
    sellers: [
      { seller: 'RP Decants', price: 95 },
      { seller: 'GRYV Scents', price: 110 },
      { seller: 'IRAM Perfume', price: 120 },
    ],
  },
  {
    size: '5ml', ml: 5, price: 175, seller: 'Sovereign Scents',
    sellers: [
      { seller: 'Sovereign Scents', price: 175 },
      { seller: 'Apex Aroma', price: 190 },
      { seller: 'BWF Decants', price: 195 },
      { seller: 'RP Decants', price: 205 },
    ],
  },
  {
    size: '8ml', ml: 8, price: 245, seller: 'Apex Aroma', sweetSpot: true,
    sellers: [
      { seller: 'Apex Aroma', price: 245 },
      { seller: 'Sovereign Scents', price: 260 },
      { seller: 'BWF Decants', price: 265 },
      { seller: 'Aromatic Rabbit', price: 279 },
    ],
  },
  {
    size: '10ml', ml: 10, price: 299, seller: 'BWF Decants',
    sellers: [
      { seller: 'BWF Decants', price: 299 },
      { seller: 'Enigma Perfumes', price: 320 },
      { seller: 'Sovereign Scents', price: 330 },
      { seller: 'ScentVerse', price: 345 },
      { seller: 'RP Decants', price: 350 },
    ],
  },
  {
    size: '20ml', ml: 20, price: 560, seller: 'ScentVerse',
    sellers: [
      { seller: 'ScentVerse', price: 560 },
      { seller: 'BWF Decants', price: 590 },
    ],
  },
  {
    size: '30ml', ml: 30, price: 810, seller: 'BWF Decants',
    sellers: [
      { seller: 'BWF Decants', price: 810 },
      { seller: 'ScentVerse', price: 840 },
    ],
  },
].map((q) => ({ ...q, runnerUp: q.sellers[1] }));

export default function DecantDesignLab({ onExit }) {
  const [sizeA, setSizeA] = useState('8ml');
  const [selectedSellerA, setSelectedSellerA] = useState(null);
  const [showAllSellersA, setShowAllSellersA] = useState(false);
  const [idxB, setIdxB] = useState(3); // 10ml
  const [sizeC, setSizeC] = useState('8ml');
  const [drawerOpenD, setDrawerOpenD] = useState(true);
  const [selectedD, setSelectedD] = useState({ size: '10ml', seller: 'BWF Decants', price: 299, ml: 10 });

  const qA = useMemo(() => SAMPLE_DECANT_QUOTES.find((x) => x.size === sizeA) || SAMPLE_DECANT_QUOTES[2], [sizeA]);
  const activeSellerA = useMemo(() => {
    if (selectedSellerA && qA.sellers.some((s) => s.seller === selectedSellerA)) {
      return qA.sellers.find((s) => s.seller === selectedSellerA);
    }
    return qA.sellers[0];
  }, [qA, selectedSellerA]);
  const extraSellersA = qA.sellers.slice(2);
  const qB = SAMPLE_DECANT_QUOTES[idxB] || SAMPLE_DECANT_QUOTES[3];
  const qC = useMemo(() => SAMPLE_DECANT_QUOTES.find((x) => x.size === sizeC) || SAMPLE_DECANT_QUOTES[2], [sizeC]);

  const fillPct = Math.min(100, Math.max(15, Math.round((qB.ml / 30) * 100)));

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-bold text-sky-600 dark:text-sky-400">
            <FlaskConical className="w-3.5 h-3.5" />
            Redesign Lab • 4 Decant UX Concepts
          </div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-slate-900 dark:text-white mt-0.5">
            Solving Decant Size &amp; Seller Selection
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Demo perfume: <strong>Rasasi Hawas Kobra</strong> (Dupe of: Louis Vuitton Imagination · Full Bottle ₹2,600)
          </p>
        </div>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer hover:border-sky-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Live Catalog
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* CONCEPT A: Interactive Size Matrix + Runner-Up Seller */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#232738] bg-white dark:bg-[#12141C] p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                Concept A · Segmented Size Matrix + Top 2 Sellers
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> 4.32
              </span>
            </div>

            <div>
              <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white">Hawas Kobra</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Dupe of: <strong className="text-slate-700 dark:text-zinc-200">Louis Vuitton Imagination</strong></p>
            </div>

            {/* Segmented Size Selector with Best Value dot */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1 bg-slate-100 dark:bg-[#181B26] rounded-xl border border-slate-200 dark:border-[#262B3D]">
              {SAMPLE_DECANT_QUOTES.map((opt) => {
                const active = opt.size === sizeA;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setSizeA(opt.size)}
                    className={`relative py-1.5 px-1 rounded-lg text-center font-mono transition-all cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white shadow-xs font-bold'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.sweetSpot && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#181B26]" title="Best ₹/ml" />
                    )}
                    <div className="text-[11px]">{opt.size}</div>
                    <div className={`text-[10px] ${active ? 'text-sky-100' : 'text-slate-400'}`}>₹{opt.price}</div>
                  </button>
                );
              })}
            </div>

            {/* Top 2 Sellers Side-by-Side (Clickable) + Expandable Rest */}
            <div className="grid grid-cols-2 gap-2">
              {qA.sellers.slice(0, 2).map((s, idx) => {
                const isChosen = activeSellerA.seller === s.seller;
                return (
                  <button
                    key={s.seller}
                    type="button"
                    onClick={() => setSelectedSellerA(s.seller)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isChosen
                        ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30'
                        : 'bg-slate-50 dark:bg-[#181B26] border-slate-200 dark:border-[#262B3D] hover:border-sky-400'
                    }`}
                  >
                    <div className={`text-[10px] font-mono uppercase font-bold ${idx === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
                      {idx === 0 ? `Cheapest (${qA.size})` : '2nd Option'}
                    </div>
                    <div className="text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                      ₹{s.price} <span className="text-[11px] font-normal text-slate-500">(₹{Math.round(s.price / qA.ml)}/ml)</span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 truncate">{s.seller}</div>
                  </button>
                );
              })}
            </div>

            {extraSellersA.length > 0 && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowAllSellersA((v) => !v)}
                  className="text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {showAllSellersA ? `Hide extra sellers for ${qA.size}` : `+${extraSellersA.length} more sellers for ${qA.size} (view all ${qA.sellers.length})`}
                </button>
                {showAllSellersA && (
                  <div className="divide-y divide-slate-100 dark:divide-[#232738] rounded-xl border border-slate-200 dark:border-[#262B3D] bg-slate-50 dark:bg-[#181B26] overflow-hidden">
                    {extraSellersA.map((s, idx) => {
                      const isChosen = activeSellerA.seller === s.seller;
                      return (
                        <button
                          key={s.seller}
                          type="button"
                          onClick={() => setSelectedSellerA(s.seller)}
                          className={`w-full px-3 py-1.5 flex items-center justify-between text-xs font-mono cursor-pointer transition-colors ${
                            isChosen ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold' : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-[#232738]'
                          }`}
                        >
                          <span>#{idx + 3} · {s.seller}</span>
                          <span>₹{s.price} <span className="text-[10px] text-slate-400">(₹{Math.round(s.price / qA.ml)}/ml)</span></span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <MessageCircle className="w-3.5 h-3.5" /> Order {qA.size} · {activeSellerA.seller}
            </button>
            <button type="button" className="py-2 rounded-xl border border-slate-200 dark:border-[#262B3D] text-xs font-mono font-semibold text-slate-700 dark:text-zinc-300 flex items-center justify-center gap-1.5 cursor-pointer">
              <ShoppingBag className="w-3.5 h-3.5" /> Add to Bag
            </button>
          </div>
        </div>

        {/* CONCEPT B: Tactile Vial Slider + Spray Estimator */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#232738] bg-white dark:bg-[#12141C] p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                Concept B · Interactive Vial Slider + Spray Meter
              </span>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                Save {Math.round(((2600 - qB.price) / 2600) * 100)}% vs Bottle
              </span>
            </div>

            <div className="flex items-center gap-4">
              {/* Animated Glass Vial */}
              <div className="w-12 h-24 rounded-b-xl rounded-t-md border-2 border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-[#0D1017] relative overflow-hidden shrink-0 flex items-end">
                <div
                  className="w-full bg-gradient-to-t from-sky-500 to-cyan-300 transition-all duration-300"
                  style={{ height: `${fillPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-extrabold text-slate-900 dark:text-white drop-shadow-sm">
                  {qB.size}
                </span>
              </div>

              <div className="flex-1 space-y-1.5 min-w-0">
                <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white truncate">Hawas Kobra</h2>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-mono font-extrabold text-sky-600 dark:text-sky-400">₹{qB.price}</span>
                  <span className="text-xs font-mono text-slate-500">₹{Math.round(qB.price / qB.ml)}/ml · {qB.seller}</span>
                </div>
                <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-300 bg-indigo-500/10 inline-block px-2 py-0.5 rounded-md">
                  ~{qB.ml * 10} sprays · {Math.max(1, Math.round((qB.ml * 10) / 6))} wears
                </div>
              </div>
            </div>

            {/* Range Slider */}
            <div className="space-y-1.5 pt-1">
              <input
                type="range"
                min={0}
                max={SAMPLE_DECANT_QUOTES.length - 1}
                value={idxB}
                onChange={(e) => setIdxB(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                {SAMPLE_DECANT_QUOTES.map((opt, i) => (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setIdxB(i)}
                    className={`cursor-pointer ${i === idxB ? 'text-sky-600 dark:text-sky-400 font-bold' : ''}`}
                  >
                    {opt.size}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button type="button" className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <MessageCircle className="w-3.5 h-3.5" /> Grab {qB.size} Vial from {qB.seller} (₹{qB.price})
          </button>
        </div>

        {/* CONCEPT C: Zero-Click Rate-Card Table */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#232738] bg-white dark:bg-[#12141C] p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                Concept C · Zero-Click Mini Rate Card
              </span>
              <span className="text-[11px] font-mono text-slate-500">Tap any row to select</span>
            </div>

            <div>
              <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white">Hawas Kobra</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">All sizes &amp; cheapest sellers visible while scrolling</p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#232738] rounded-xl border border-slate-200 dark:border-[#262B3D] overflow-hidden">
              {SAMPLE_DECANT_QUOTES.map((opt) => {
                const active = opt.size === sizeC;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setSizeC(opt.size)}
                    className={`w-full px-3 py-2 flex items-center justify-between text-xs font-mono transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-white font-bold'
                        : 'hover:bg-slate-50 dark:hover:bg-[#181B26] text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${active ? 'bg-sky-600 border-sky-600 text-white' : 'border-slate-300 dark:border-zinc-600'}`}>
                        {active && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span className="w-10 text-left font-bold">{opt.size}</span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{opt.seller}</span>
                      {opt.sweetSpot && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">Best ₹/ml</span>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span>₹{opt.price}</span>
                      <span className="text-[10px] text-slate-400 ml-1.5">(₹{Math.round(opt.price / opt.ml)}/ml)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <MessageCircle className="w-3.5 h-3.5" /> Order {qC.size} · ₹{qC.price} ({qC.seller})
          </button>
        </div>

        {/* CONCEPT D: Ultra-Clean Card + Expandable Size × Seller Matrix */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#232738] bg-white dark:bg-[#12141C] p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                Concept D · Clean Card + Size × Seller Grid
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpenD((v) => !v)}
                className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Grid className="w-3 h-3" /> {drawerOpenD ? 'Hide Grid' : 'Open Grid'}
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white">Hawas Kobra</h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Selected: <strong className="text-slate-800 dark:text-zinc-200">{selectedD.size} · {selectedD.seller}</strong>
                </p>
              </div>
              <div className="text-right">
                <div className="text-xl font-mono font-extrabold text-sky-600 dark:text-sky-400">₹{selectedD.price}</div>
                <div className="text-[10px] font-mono text-slate-500">₹{Math.round(selectedD.price / selectedD.ml)}/ml</div>
              </div>
            </div>

            {drawerOpenD && (
              <div className="rounded-xl border border-slate-200 dark:border-[#262B3D] bg-slate-50 dark:bg-[#0D1017] p-2.5 overflow-x-auto">
                <table className="w-full text-[11px] font-mono text-left">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200 dark:border-[#232738]">
                      <th className="py-1 pr-2">Size</th>
                      <th className="py-1 px-2">Cheapest</th>
                      <th className="py-1 pl-2">Runner-up</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-[#232738]/60">
                    {SAMPLE_DECANT_QUOTES.map((opt) => (
                      <tr key={opt.size}>
                        <td className="py-1.5 pr-2 font-bold text-slate-700 dark:text-zinc-300">{opt.size}</td>
                        <td className="py-1.5 px-2">
                          <button
                            type="button"
                            onClick={() => setSelectedD({ size: opt.size, seller: opt.seller, price: opt.price, ml: opt.ml })}
                            className={`px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                              selectedD.size === opt.size && selectedD.seller === opt.seller
                                ? 'bg-sky-600 text-white border-sky-600 font-bold'
                                : 'bg-white dark:bg-[#181B26] border-slate-200 dark:border-[#262B3D] text-slate-800 dark:text-zinc-200 hover:border-sky-400'
                            }`}
                          >
                            ₹{opt.price} · {opt.seller}
                          </button>
                        </td>
                        <td className="py-1.5 pl-2">
                          <button
                            type="button"
                            onClick={() => setSelectedD({ size: opt.size, seller: opt.runnerUp.seller, price: opt.runnerUp.price, ml: opt.ml })}
                            className={`px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                              selectedD.size === opt.size && selectedD.seller === opt.runnerUp.seller
                                ? 'bg-sky-600 text-white border-sky-600 font-bold'
                                : 'bg-white dark:bg-[#181B26] border-slate-200 dark:border-[#262B3D] text-slate-600 dark:text-zinc-400 hover:border-sky-400'
                            }`}
                          >
                            ₹{opt.runnerUp.price} · {opt.runnerUp.seller}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp ({selectedD.size})
            </button>
            <button type="button" className="py-2 rounded-xl border border-slate-200 dark:border-[#262B3D] text-xs font-mono font-semibold text-slate-700 dark:text-zinc-300 flex items-center justify-center gap-1.5 cursor-pointer">
              <ShoppingBag className="w-3.5 h-3.5" /> Add to Bag
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
