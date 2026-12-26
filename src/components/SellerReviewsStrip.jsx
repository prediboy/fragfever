import React, { useState } from 'react';
import { ShieldCheck, ChevronDown, ChevronUp, ExternalLink, AlertTriangle, Video } from 'lucide-react';

const SELLER_REVIEWS = [
  {
    name: 'ScentVerse',
    owner: 'Harkirat Singh',
    status: 'Legit & Trusted',
    tone: 'emerald',
    summary: 'Competitive pricing on partials, designer & ME full bottles; secure packing & prompt replies.',
    threads: [
      { label: 'Is ScentVerse legit? (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1qaqkwe/is_the_scentverse_site_legit/' },
      { label: 'Seller Review (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1oovvmj/seller_review_scentverse_aka_harkirat_singh/' },
      { label: 'Appreciation Post (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xvcd3k/appreciation_post_scentverse/' }
    ]
  },
  {
    name: 'Sovereign Scents',
    owner: 'Himanshu',
    status: 'Legit & Popular',
    tone: 'emerald',
    summary: 'Go-to for ME/designer decants; praised for premium decant bottles & fast shipping.',
    threads: [
      { label: 'Tried Sovereign Scents? (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1ym4v62/has_anyone_tried_sovereign_scents/' },
      { label: 'Recent Pickups (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1lv4t0s/my_recent_pickups/' }
    ]
  },
  {
    name: 'FragFever',
    owner: 'Saurabh Ramola',
    status: 'Legit & Trusted',
    tone: 'emerald',
    summary: 'Very competitive rates, quick WhatsApp responses, heavy bubble-wrap, 2–5 day DTDC/Delhivery.',
    threads: [
      { label: 'Seller Appreciation (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1qckm9s/seller_appreciation_post_frag_feversaurabh_ramola/' }
    ]
  },
  {
    name: 'Apex Aroma',
    owner: 'Mohammed Arsalan',
    status: 'Legit & Reputable',
    tone: 'emerald',
    summary: 'Regular appreciation posts on Reddit; popular for decant sales & trending ME releases.',
    threads: [
      { label: 'Seller Appreciation (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1o3pd1w/seller_appreciation_apex_aroma/' },
      { label: 'Appreciation Post 2 (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1s3zjw0/seller_appreciation_post_apex_aroma_mohammed/' }
    ]
  },
  {
    name: 'Aromatic Rabbit',
    owner: 'Bhupi',
    status: 'Legit & Well-Liked',
    tone: 'emerald',
    summary: 'Neat/unique decant bottles, communicative service & strong repeat buyer vouches.',
    threads: [
      { label: 'Appreciation Post (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1v3fpje/appreciation_post_for_aromatic_rabbit/' },
      { label: 'Verified Intro (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1u6n8f5/introduction_post_aromatic_rabbit/' }
    ]
  },
  {
    name: 'Enigma Perfumes',
    owner: 'Ishan',
    status: 'Legit',
    tone: 'emerald',
    summary: 'Known for BNIB designer, niche, ME & partial deals with smooth transactions.',
    threads: [
      { label: 'Vouch Post (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vrkh01/vouch_post_enigma_perfumes/' },
      { label: 'Verified Intro (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vbn2im/enigma_perfumes_introduction_post/' }
    ]
  },
  {
    name: 'Second Theory',
    owner: 'Pranav Sharma',
    status: 'Legit',
    tone: 'emerald',
    summary: 'Authentic designer & ME bottles/decants; knowledgeable fraghead (occasional peak-hour reply delays).',
    threads: [
      { label: 'Seller Appreciation (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xxlei1/seller_appreciation_the_second_theory/' },
      { label: 'Appreciation Post 2 (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1tjgsym/seller_appreciation_second_theory_pranav/' }
    ]
  },
  {
    name: 'Well Scented',
    owner: 'Gur Updesh',
    status: 'Legit & Established',
    tone: 'emerald',
    summary: 'Long-standing staple seller for ME/designer bottles & decants (minor festival rush delays noted).',
    threads: [
      { label: 'Gur Updesh Decants (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/yhacid/new_decants_from_gur_updesh_well_scented/' }
    ]
  },
  {
    name: 'IRAM Perfume',
    owner: 'Mohd Shabahat (iramperfume.in)',
    status: 'Legit',
    tone: 'emerald',
    summary: 'Recent Reddit buyers confirm authentic decant juices matching expectations.',
    threads: [
      { label: '9 Decants Review (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1yned3s/my_decants_are_here_ordered_9_of_them/' }
    ]
  },
  {
    name: 'GRYV Scents',
    owner: 'Arun (Hyderabad)',
    status: 'Legit',
    tone: 'emerald',
    summary: 'Independent Hyderabad-based community decanter offering 3–10ml designer & ME splits.',
    threads: [
      { label: 'Decants Thread (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1xw3flp/gryv_scents_150_genuine_decants_310ml_designer/' }
    ]
  },
  {
    name: 'RP Decants',
    owner: 'Ravi Patel',
    status: 'Legit',
    tone: 'emerald',
    summary: 'Budget-friendly, unadulterated decant splits for testing before full-bottle purchases.',
    threads: [
      { label: 'Decants Review (DFA)', url: 'https://www.reddit.com/r/DesiFragranceAddicts/comments/1l326bp/decants_review_from_a_novice_fraghead/' },
      { label: 'Quality & Pricing Review (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1orxycw/rp_decants_great_quality_affordable_pricing_with/' }
    ]
  },
  {
    name: 'BWF Decants (Blue Wings)',
    owner: 'Kumar Gaurav (bluewingsfnd.com)',
    status: 'Legit & Transparent',
    tone: 'emerald',
    summary: 'Designer, ME & Scentedelic decants (5–35ml); sends unprompted uncut decanting videos with buyer name/date.',
    threads: [
      { label: 'Seller Appreciation (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1wasjpj/seller_appreciation_blue_wings_fd/' },
      { label: 'Appreciation Post (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1vov5k8/blue_wings_fragrances_decants_appreciation_post/' },
      { label: 'Store & Splits (IFM)', url: 'https://www.reddit.com/r/IndiaFragMarketplace/comments/1twxv1g/blue_wings_fragrances_decants/' }
    ]
  }
];

export default function SellerReviewsStrip() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="mb-4 w-full max-w-full">
      <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/40 bg-emerald-50/70 dark:bg-[#10161D] px-3.5 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-xs font-mono">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-zinc-100">
              Reddit Seller Trust &amp; Reviews
            </span>
            <span className="hidden sm:inline text-slate-500 dark:text-zinc-400">
              • 12 community sellers vetted on r/DesiFragranceAddicts &amp; r/IndiaFragMarketplace
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#181B26] border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 cursor-pointer hover:border-emerald-400 transition-colors shrink-0"
          >
            <span>{expanded ? 'Hide Reviews' : 'View All 12 Reviews & Threads'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-emerald-200/70 dark:border-emerald-900/40 space-y-3">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] font-mono text-amber-800 dark:text-amber-300">
              <Video className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>Buyer Tip (per Reddit):</strong> Always record a continuous, unedited unboxing video for transit leakage or damage claims.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {SELLER_REVIEWS.map((s) => (
                <div
                  key={s.name}
                  className="p-3 rounded-xl bg-white dark:bg-[#12141C] border border-slate-200/80 dark:border-[#232738] text-xs font-mono space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{s.name}</div>
                      <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">{s.owner}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 flex items-center gap-1 ${
                        s.tone === 'amber'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {s.tone === 'amber' && <AlertTriangle className="w-3 h-3" />}
                      {s.status}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed font-sans">
                    {s.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {s.threads.map((t) => (
                      <a
                        key={t.url}
                        href={t.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#181B26] hover:bg-slate-200 dark:hover:bg-[#232738] text-[10px] text-sky-700 dark:text-sky-400 font-semibold transition-colors"
                      >
                        <span>{t.label}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
