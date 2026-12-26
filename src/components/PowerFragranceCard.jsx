import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Star, ChevronDown, ChevronUp, Sparkles, TrendingDown, Flame, MessageCircle, ExternalLink, Check, ShoppingBag, Plus, FlaskConical, Package } from 'lucide-react';
import { logWhatsAppClick, logFragranceCardClick } from '../lib/supabaseTelemetry';
import { resolveDnaInspiration } from '../services/inventoryApi';
import { createShopifyCheckout } from '../services/shopifyApi';
import GenderRibbon from './GenderRibbon';
import SeasonRibbon from './SeasonRibbon';

function getWhatsAppUrl(phone, message) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/\D/g, '');
  if (!cleaned) return null;
  const num = cleaned.startsWith('91') ? cleaned : `91${cleaned}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export default function PowerFragranceCard({ 
  fragrance: f, 
  onSelect, 
  isExpanded, 
  onToggleExpand, 
  selectedSeller = 'all',
  selectedFormats = ['retail'],
  selectedDecantSizes = [],
  onAddToCart
}) {
  const isSpecificSeller = selectedSeller && selectedSeller !== 'all';
  const [addedAnimation, setAddedAnimation] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [shopifyError, setShopifyError] = useState('');

  // 1. Extract quotes for the card
  const { allQuotes, currentSellerQuotes, lowestRetail, lowestTester, lowestPartial, lowestDecant, decantSizeOptions = [] } = useMemo(() => {
    const listAll = [];
    const listCurrent = [];

    if (!f) {
      return {
        allQuotes: listAll,
        currentSellerQuotes: listCurrent,
        lowestRetail: null,
        lowestTester: null,
        lowestPartial: null,
        lowestDecant: null
      };
    }

    // Process bottle quotes
    if (Array.isArray(f.community_sellers)) {
      for (const s of f.community_sellers) {
        const p = Number(s.price);
        if (p && !isNaN(p) && p > 0) {
          const isPartialQuote = !!(s.is_partial || (s.size && /partial/i.test(s.size)));
          const isTesterQuote = !isPartialQuote && !!(s.is_tester || (s.size && /tester/i.test(s.size)));
          const quoteType = isPartialQuote ? 'partial' : (isTesterQuote ? 'tester' : 'retail');
          const quoteObj = {
            seller_id: s.seller_id,
            seller_name: s.seller_name,
            label: s.size || (f.bottle_size ? `${f.bottle_size} Retail Bottle` : 'Retail Bottle'),
            price: p,
            whatsapp: s.whatsapp,
            shipping: s.shipping || 'Pan-India Delivery',
            dispatch: s.dispatch || '24-48 hrs',
            isBottle: true,
            type: quoteType,
            isTester: isTesterQuote,
            isPartial: isPartialQuote
          };
          listAll.push(quoteObj);
          if (isSpecificSeller && s.seller_id === selectedSeller) {
            listCurrent.push(quoteObj);
          }
        }
      }
    }

    // Process decant quotes
    if (Array.isArray(f.community_decants)) {
      for (const d of f.community_decants) {
        if (d.sizes && typeof d.sizes === 'object') {
          for (const [sz, val] of Object.entries(d.sizes)) {
            const p = Number(val);
            if (p && !isNaN(p) && p > 0) {
              const mlMatch = sz.match(/(\d+(?:\.\d+)?)\s*ml/i);
              const ml = mlMatch ? parseFloat(mlMatch[1]) : null;
              const pricePerMl = ml ? Math.round(p / ml) : null;
              const isTargetRange = ml && ml >= 8 && ml <= 12;

              const quoteObj = {
                seller_id: d.seller_id,
                seller_name: d.seller_name,
                label: `${sz} Decant`,
                price: p,
                sizeLabel: sz,
                ml,
                pricePerMl,
                isTargetRange,
                whatsapp: d.whatsapp,
                shipping: d.shipping || 'Pan-India Delivery',
                dispatch: d.dispatch || '24-48 hrs',
                isBottle: false,
                type: 'decant'
              };
              listAll.push(quoteObj);
              if (isSpecificSeller && d.seller_id === selectedSeller) {
                listCurrent.push(quoteObj);
              }
            }
          }
        } else {
          const p = Number(d.lowest_price || d.price_10ml || d.price_5ml || d.price);
          if (p && !isNaN(p) && p > 0) {
            const ml = d.price_10ml ? 10 : (d.price_5ml ? 5 : null);
            const pricePerMl = ml ? Math.round(p / ml) : null;
            const isTargetRange = ml && ml >= 8 && ml <= 12;

            const quoteObj = {
              seller_id: d.seller_id,
              seller_name: d.seller_name,
              label: d.price_10ml ? '10ml Decant' : (d.price_5ml ? '5ml Decant' : 'Decant'),
              price: p,
              sizeLabel: d.price_10ml ? '10ml' : (d.price_5ml ? '5ml' : 'Decant'),
              ml,
              pricePerMl,
              isTargetRange,
              whatsapp: d.whatsapp,
              shipping: d.shipping || 'Pan-India Delivery',
              dispatch: d.dispatch || '24-48 hrs',
              isBottle: false,
              type: 'decant'
            };
            listAll.push(quoteObj);
            if (isSpecificSeller && d.seller_id === selectedSeller) {
              listCurrent.push(quoteObj);
            }
          }
        }
      }
    }

    // Sort by price ascending
    listAll.sort((a, b) => a.price - b.price);
    listCurrent.sort((a, b) => a.price - b.price);

    const activeQuotes = isSpecificSeller ? listCurrent : listAll;
    const bRetail = activeQuotes.find(q => q.type === 'retail');
    const bTester = activeQuotes.find(q => q.type === 'tester');
    const bPartial = activeQuotes.find(q => q.type === 'partial');

    // Decant quote resolution respecting selectedDecantSizes if active in filter
    let eligibleDecants = activeQuotes.filter(q => q.type === 'decant');
    if (Array.isArray(selectedDecantSizes) && selectedDecantSizes.length > 0) {
      const targetSizes = selectedDecantSizes.map(s => s.toLowerCase().trim());
      const filteredBySizes = eligibleDecants.filter(q => {
        const sz = (q.sizeLabel || '').toLowerCase().trim();
        return targetSizes.includes(sz);
      });
      if (filteredBySizes.length > 0) {
        eligibleDecants = filteredBySizes;
      }
    }

    let bDecant = null;
    if (eligibleDecants.length > 0) {
      eligibleDecants.sort((a, b) => a.price - b.price);
      bDecant = eligibleDecants[0];
    }

    // Group all decant quotes per size (sorted cheapest first) for Concept A Size Matrix + multi-seller comparison
    const decantBySizeMap = new Map();
    for (const q of activeQuotes) {
      if (q.type !== 'decant') continue;
      const sz = (q.sizeLabel || '').trim();
      if (!sz || sz.toLowerCase() === 'decant') continue;
      const k = sz.toLowerCase();
      if (!decantBySizeMap.has(k)) {
        decantBySizeMap.set(k, { size: sz, ml: parseFloat(sz) || 999, quotes: [] });
      }
      decantBySizeMap.get(k).quotes.push(q);
    }
    let bestPerMlVal = Infinity;
    let bestPerMlSize = null;
    const decantSizeOptions = Array.from(decantBySizeMap.values())
      .map((entry) => {
        entry.quotes.sort((a, b) => a.price - b.price);
        const cheapest = entry.quotes[0];
        const perMl = cheapest?.pricePerMl || (entry.ml > 0 && entry.ml < 999 ? cheapest.price / entry.ml : Infinity);
        if (entry.ml >= 5 && perMl < bestPerMlVal) {
          bestPerMlVal = perMl;
          bestPerMlSize = entry.size.toLowerCase();
        }
        return { ...entry, quote: cheapest };
      })
      .sort((a, b) => a.ml - b.ml)
      .map((entry) => ({ ...entry, isBestValue: entry.size.toLowerCase() === bestPerMlSize }));

    return {
      allQuotes: listAll,
      currentSellerQuotes: listCurrent,
      lowestRetail: bRetail,
      lowestTester: bTester,
      lowestPartial: bPartial,
      lowestDecant: bDecant,
      decantSizeOptions
    };
  }, [f, selectedSeller, isSpecificSeller, selectedDecantSizes]);



  // Determine active quotes based on seller filter
  const relevantQuotes = isSpecificSeller ? currentSellerQuotes : allQuotes;

  // Active formats selected by user in filter rail (defaults to ['retail'])
  const activeFormats = Array.isArray(selectedFormats) && selectedFormats.length > 0
    ? selectedFormats
    : ['retail'];

  // Quote overrides selected by user from the Compare Rates accordion or Concept A matrix
  const [quoteOverrides, setQuoteOverrides] = useState({});
  const [showAllDecantSellers, setShowAllDecantSellers] = useState(false);

  const activeRetail = quoteOverrides['retail'] || lowestRetail;
  const activeTester = quoteOverrides['tester'] || lowestTester;
  const activePartial = quoteOverrides['partial'] || lowestPartial;
  const activeDecant = quoteOverrides['decant'] || lowestDecant;

  // Available format options for this fragrance card
  const availableFormatTabs = useMemo(() => {
    const tabs = [];
    if (lowestRetail) tabs.push({ id: 'retail', label: 'Bottle', quote: activeRetail });
    if (lowestTester) tabs.push({ id: 'tester', label: 'Tester', quote: activeTester });
    if (lowestPartial) tabs.push({ id: 'partial', label: 'Partial', quote: activePartial });
    if (lowestDecant) tabs.push({ id: 'decant', label: 'Decant', quote: activeDecant });
    return tabs;
  }, [lowestRetail, lowestTester, lowestPartial, lowestDecant, activeRetail, activeTester, activePartial, activeDecant]);

  const activeFormatsKey = (activeFormats || []).slice().sort().join(',');
  const prevActiveFormatsKeyRef = useRef(activeFormatsKey);

  // Active selected format on the card
  const [cardFormat, setCardFormat] = useState(() => {
    if (activeFormats.length === 1 && availableFormatTabs.some(t => t.id === activeFormats[0])) {
      return activeFormats[0];
    }
    if (lowestRetail) return 'retail';
    return availableFormatTabs[0]?.id || 'retail';
  });

  // Filter quotes strictly matching active card format for display and Compare Rates
  const formatQuotes = useMemo(() => {
    const base = isSpecificSeller ? currentSellerQuotes : allQuotes;
    const targetFormat = cardFormat;
    let matching = base.filter(q => q.type === targetFormat);

    // If decant format and user selected decant sizes in sidebar filter, strictly respect them!
    if (targetFormat === 'decant' && Array.isArray(selectedDecantSizes) && selectedDecantSizes.length > 0) {
      const targetSizes = selectedDecantSizes.map(s => s.toLowerCase().trim());
      const filtered = matching.filter(q => {
        const sz = (q.sizeLabel || '').toLowerCase().trim();
        return targetSizes.includes(sz);
      });
      if (filtered.length > 0) {
        matching = filtered;
      }
    }

    const quotes = (matching.length > 0 ? matching : base).slice();

    if (targetFormat === 'decant') {
      quotes.sort((a, b) => a.price - b.price);
    } else {
      quotes.sort((a, b) => a.price - b.price);
    }
    return quotes;
  }, [allQuotes, currentSellerQuotes, cardFormat, isSpecificSeller, selectedDecantSizes]);

  const activeTab = availableFormatTabs.find(t => t.id === cardFormat) || availableFormatTabs[0];
  const primaryQuote = quoteOverrides[cardFormat] || (cardFormat === 'decant' ? formatQuotes[0] : activeTab?.quote) || formatQuotes[0] || lowestRetail;

  const isDecantMode = cardFormat === 'decant';
  const displayPrice = primaryQuote?.price;
  const displaySeller = primaryQuote?.seller_name;
  const displayLabel = primaryQuote?.label;
  const displayWhatsapp = primaryQuote?.whatsapp;

  const bottleDisplaySize = primaryQuote?.label
    ? primaryQuote.label.replace(' Retail Bottle', ' Bottle')
    : (f?.community_bottle_size ? f.community_bottle_size.replace(' Retail Bottle', ' Bottle') : 'Bottle');

  const displayName = f?.brand && !f?.name?.toLowerCase().includes(f.brand.toLowerCase())
    ? `${f.brand} ${f.name}`
    : (f?.name || '');

  const bottleImg = f?.image_data || f?.notes?.image_data || f?.image_url || f?.notes?.image_url || f?.notes?.image_large || null;

  if (!f || relevantQuotes.length === 0 || !primaryQuote) return null;

  const whatsappMessage = isDecantMode
    ? `Hi ${displaySeller || 'there'}, saw your decant rate for ${displayName} (${displayLabel}) quoted at ₹${(displayPrice || 0).toLocaleString()} on FragSeeker. Is this available?`
    : primaryQuote.type === 'tester'
    ? `Hi ${primaryQuote.seller_name || 'there'}, saw your tester quote for ${displayName} quoted at ₹${primaryQuote.price.toLocaleString()} on FragSeeker. Is this in stock?`
    : primaryQuote.type === 'partial'
    ? `Hi ${primaryQuote.seller_name || 'there'}, saw your partial bottle for ${displayName} quoted at ₹${primaryQuote.price.toLocaleString()} on FragSeeker. Can you share level pictures?`
    : `Hi ${primaryQuote.seller_name || 'there'}, saw your price for ${displayName} (${bottleDisplaySize}) quoted at ₹${primaryQuote.price.toLocaleString()} on FragSeeker. Is this in stock?`;

  const whatsappUrl = getWhatsAppUrl(displayWhatsapp || f.community_whatsapp, whatsappMessage);

  const handleAddToCart = () => {
    if (!onAddToCart || !primaryQuote) return;
    const sameSizeSellers = formatQuotes
      .filter(q => q.sizeLabel === primaryQuote.sizeLabel)
      .map(q => ({
        seller_id: q.seller_id,
        seller_name: q.seller_name,
        price: q.price,
        whatsapp: q.whatsapp
      }));

    onAddToCart({
      id: `${f.id}_${primaryQuote.sizeLabel || 'decant'}`,
      fragranceId: f.id,
      fragranceName: f.name,
      brand: f.brand,
      image: bottleImg,
      size: primaryQuote.label || 'Decant',
      price: primaryQuote.price,
      pricePerMl: primaryQuote.pricePerMl,
      sellerId: primaryQuote.seller_id,
      sellerName: primaryQuote.seller_name,
      whatsapp: primaryQuote.whatsapp,
      availableSellers: sameSizeSellers.length > 0 ? sameSizeSellers : [{
        seller_id: primaryQuote.seller_id,
        seller_name: primaryQuote.seller_name,
        price: primaryQuote.price,
        whatsapp: primaryQuote.whatsapp
      }]
    });
    setAddedAnimation(true);
    setTimeout(() => setAddedAnimation(false), 1400);
  };

  const handleShopifyBuyNow = async () => {
    if (!primaryQuote || buyingNow) return;
    setBuyingNow(true);
    setShopifyError('');
    try {
      const cart = await createShopifyCheckout([
        {
          fragranceId: f.id,
          size: primaryQuote.label || primaryQuote.sizeLabel || '100ml Retail Bottle',
          quantity: 1,
        },
      ]);
      window.open(cart.checkoutUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setShopifyError(err.message || 'Could not start Shopify checkout');
      setTimeout(() => setShopifyError(''), 3500);
    } finally {
      setBuyingNow(false);
    }
  };

  return (
    <div 
      className={`bg-white dark:bg-[#12141C] rounded-2xl border transition-all p-4 flex flex-col justify-between space-y-3.5 relative w-full ${
        isDecantMode
          ? 'border-sky-200/90 dark:border-sky-950/60 hover:border-sky-400 dark:hover:border-sky-600/60 shadow-xs hover:shadow-sky-500/5'
          : 'border-slate-200/90 dark:border-[#232738] hover:border-amber-300 dark:hover:border-amber-500/40 shadow-xs hover:shadow-amber-500/5'
      }`}
    >
      <div className="space-y-3">
        {/* Top-of-card Dual Ribbon: Pink/Blue Gender Combo & Summer/Winter */}
        <div className="grid grid-cols-2 gap-3 pb-2 border-b border-slate-100 dark:border-[#1E2230]">
          <GenderRibbon fragrance={f} compact />
          <SeasonRibbon fragrance={f} compact />
        </div>

        {/* Clickable Header Area: Brand, Rating & Deal Flag */}
        <div 
          onClick={() => onSelect && onSelect(f)} 
          className="cursor-pointer space-y-1.5 group"
          title="Click to view notes, longevity & reviews"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="text-[11px] font-mono uppercase tracking-widest text-slate-500 dark:text-zinc-400 font-semibold truncate">
                {f.brand}
              </span>

              {/* IDEA C: DISTINCT VISUAL BADGE FOR BOTTLE VS DECANT */}
              {isDecantMode ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                  <FlaskConical className="w-3 h-3 text-sky-500" />
                  <span>Decant Spray Vial</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  <Package className="w-3 h-3 text-amber-500" />
                  <span>{cardFormat === 'tester' ? 'Tester Bottle' : (cardFormat === 'partial' ? 'Partial Bottle' : 'Retail Bottle')}</span>
                </span>
              )}

              {f.trendingRank ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  <Flame className="w-2.5 h-2.5 text-amber-500 fill-amber-500/30" />
                  <span>#{f.trendingRank}</span>
                </span>
              ) : isDecantMode && f.decant_comparison?.is_decant_price_drop && !isSpecificSeller ? (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                  title={
                    f.decant_comparison.prev_rate_per_ml && f.decant_comparison.rate_per_ml
                      ? `8-10ml rate dropped from ₹${f.decant_comparison.prev_rate_per_ml}/ml to ₹${f.decant_comparison.rate_per_ml}/ml`
                      : undefined
                  }
                >
                  <TrendingDown className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {f.decant_comparison.decant_drop_amount
                      ? `-₹${f.decant_comparison.decant_drop_amount}/ml${f.decant_comparison.decant_drop_pct ? ` (-${f.decant_comparison.decant_drop_pct}%)` : ''}`
                      : (f.decant_comparison.decant_drop_pct ? `-${f.decant_comparison.decant_drop_pct}%` : 'Drop')}
                  </span>
                </span>
              ) : !isDecantMode && f.is_price_drop && !isSpecificSeller ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  <TrendingDown className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{f.price_change_percentage ? `-${f.price_change_percentage}%` : 'Drop'}</span>
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1 font-mono text-xs font-semibold text-slate-700 dark:text-zinc-300 shrink-0">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>{(Number(f.rating_value) || 4.2).toFixed(1)}</span>
            </div>
          </div>

          {/* Fragrance Name, Cloned DNA & Bottle Thumbnail */}
          <div className="flex items-start gap-2.5">
            {bottleImg && (
              <div className="w-11 h-11 rounded-lg bg-slate-50 dark:bg-[#181B26] border border-slate-200/70 dark:border-[#282D3E] p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                <img
                  src={bottleImg}
                  alt={f.name}
                  className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                  onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3 className={`font-heading font-semibold text-base text-slate-900 dark:text-zinc-100 transition-colors truncate ${
                isDecantMode ? 'group-hover:text-sky-600 dark:group-hover:text-sky-400' : 'group-hover:text-amber-600 dark:group-hover:text-amber-400'
              }`}>
                {f.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {(() => {
                  const dupe = resolveDnaInspiration(f);
                  if (dupe && !/original creation/i.test(dupe)) {
                    return (
                      <span>
                        Dupe of: <strong className="font-medium text-slate-700 dark:text-zinc-300">{dupe}</strong>
                      </span>
                    );
                  }
                  return (
                    f.dna_type ||
                    (Array.isArray(f.accords) && f.accords.length > 0
                      ? f.accords.slice(0, 3).map(a => (typeof a === 'string' ? a : a?.name)).filter(Boolean).join(' · ')
                      : (f.collection || 'Original Scent'))
                  );
                })()}
              </p>
            </div>
          </div>
        </div>

        {/* Clean Format Selector (Only shown if multiple formats exist) */}
        {availableFormatTabs.length > 1 && (
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#181B26] rounded-xl border border-slate-200/80 dark:border-[#262B3D] text-[11px] font-mono">
            {availableFormatTabs.map(tab => {
              const isActive = cardFormat === tab.id;
              const isDec = tab.id === 'decant';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCardFormat(tab.id)}
                  className={`flex-1 py-1 px-2 rounded-lg text-center transition-all cursor-pointer font-medium flex items-center justify-center gap-1.5 ${
                    isActive
                      ? isDec
                        ? 'bg-sky-700 text-white font-bold shadow-2xs'
                        : 'bg-white dark:bg-[#232738] text-slate-900 dark:text-white font-bold shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    isDec ? (isActive ? 'bg-white' : 'bg-sky-400') : (isActive ? 'bg-amber-400' : 'bg-slate-400')
                  }`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* STREAMLINED PRICE & SELLER BLOCK */}
        <div className="pt-1 space-y-2.5">
          {isDecantMode && decantSizeOptions.length > 0 ? (() => {
            const activeSizeGroup =
              decantSizeOptions.find((opt) => opt.size.toLowerCase() === (primaryQuote?.sizeLabel || '').toLowerCase()) ||
              decantSizeOptions[0];
            const sizeSellers = activeSizeGroup?.quotes || [primaryQuote];
            const extraSizeSellers = sizeSellers.slice(2);

            const activeSizeIdx = Math.max(
              0,
              decantSizeOptions.findIndex((opt) => opt.size.toLowerCase() === activeSizeGroup?.size.toLowerCase())
            );
            const activeMl = activeSizeGroup?.ml && activeSizeGroup.ml < 999 ? activeSizeGroup.ml : 10;
            const maxMl = Math.max(30, decantSizeOptions[decantSizeOptions.length - 1]?.ml || 30);
            const fillPct = Math.min(100, Math.max(15, Math.round((activeMl / maxMl) * 100)));
            const bottlePrice = Number(f.community_price || 0);
            const savePct = bottlePrice > Number(displayPrice || 0)
              ? Math.round(((bottlePrice - Number(displayPrice || 0)) / bottlePrice) * 100)
              : null;

            return (
              <div className="space-y-2.5">
                {/* Concept B: Interactive Glass Vial + Spray Meter + Slider */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#181B26] border border-slate-200 dark:border-[#262B3D]">
                  <div className="w-10 h-16 rounded-b-lg rounded-t-sm border-2 border-slate-300 dark:border-zinc-600 bg-white dark:bg-[#0D1017] relative overflow-hidden shrink-0 flex items-end">
                    <div
                      className="w-full bg-gradient-to-t from-sky-500 to-cyan-300 transition-all duration-300"
                      style={{ height: `${fillPct}%` }}
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-extrabold text-slate-900 dark:text-white">
                      {activeSizeGroup?.size || 'Decant'}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-1.5">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-mono font-extrabold text-sky-600 dark:text-sky-400">
                          ₹{Number(displayPrice || 0).toLocaleString()}
                        </span>
                        {primaryQuote.pricePerMl && (
                          <span className="text-[10px] font-mono text-slate-500 inline-flex items-baseline gap-1">
                            <span>(₹{primaryQuote.pricePerMl}/ml)</span>
                            {f.decant_comparison?.is_decant_price_drop && f.decant_comparison?.prev_rate_per_ml && (
                              <span className="line-through text-slate-400/80">
                                ₹{f.decant_comparison.prev_rate_per_ml}/ml
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                      {savePct && savePct > 0 && (
                        <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          Save {savePct}%
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-sky-600 dark:text-sky-300">
                      ~{Math.round(activeMl * 10)} sprays · {Math.max(1, Math.round((activeMl * 10) / 6))} wears
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-zinc-300 truncate">
                      {displaySeller}
                    </div>
                  </div>
                </div>

                {decantSizeOptions.length > 1 && (
                  <div className="space-y-1 px-0.5">
                    <input
                      type="range"
                      min={0}
                      max={decantSizeOptions.length - 1}
                      value={activeSizeIdx}
                      onChange={(e) => {
                        const chosen = decantSizeOptions[Number(e.target.value)];
                        if (chosen) {
                          setQuoteOverrides((prev) => ({ ...prev, decant: chosen.quote }));
                          setShowAllDecantSellers(false);
                        }
                      }}
                      className="w-full accent-sky-500 cursor-pointer h-1.5"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-slate-500">
                      {decantSizeOptions.map((opt) => {
                        const isSelectedSize = activeSizeGroup?.size.toLowerCase() === opt.size.toLowerCase();
                        return (
                          <button
                            key={opt.size}
                            type="button"
                            onClick={() => {
                              setQuoteOverrides((prev) => ({ ...prev, decant: opt.quote }));
                              setShowAllDecantSellers(false);
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelectedSize ? 'text-sky-600 dark:text-sky-400 font-bold' : 'hover:text-slate-800 dark:hover:text-zinc-200'
                            }`}
                          >
                            {opt.size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Concept A: Clickable Top 2 Sellers Side-by-Side */}
                {sizeSellers.length > 1 ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {sizeSellers.slice(0, 2).map((s, idx) => {
                      const isChosen = primaryQuote?.seller_id === s.seller_id && primaryQuote?.price === s.price;
                      return (
                        <button
                          key={`${s.seller_id}-${idx}`}
                          type="button"
                          onClick={() => setQuoteOverrides((prev) => ({ ...prev, decant: s }))}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                            isChosen
                              ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30'
                              : 'bg-slate-50 dark:bg-[#181B26] border-slate-200 dark:border-[#262B3D] hover:border-sky-400'
                          }`}
                        >
                          <div className={`text-[9px] font-mono uppercase font-bold ${idx === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'}`}>
                            {idx === 0 ? `Cheapest (${activeSizeGroup.size})` : '2nd Option'}
                          </div>
                          <div className="text-sm font-mono font-extrabold text-slate-900 dark:text-white leading-snug">
                            ₹{Number(s.price).toLocaleString()}{' '}
                            {s.pricePerMl && <span className="text-[10px] font-normal text-slate-500">(₹{s.pricePerMl}/ml)</span>}
                          </div>
                          <div className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 truncate">{s.seller_name || s.sellerName || s.seller}</div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xl font-bold tracking-tight text-sky-600 dark:text-sky-400">
                          ₹{Number(displayPrice || 0).toLocaleString()}
                        </span>
                        {primaryQuote.pricePerMl && (
                          <span className="text-[11px] font-mono text-sky-700/80 dark:text-sky-300/80">
                            (₹{primaryQuote.pricePerMl}/ml)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                        {displayLabel} · <strong className="font-medium text-slate-700 dark:text-zinc-300">{displaySeller}</strong>
                      </p>
                    </div>
                  </div>
                )}

                {/* Expandable "+X more sellers" for the selected size */}
                {extraSizeSellers.length > 0 && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAllDecantSellers((v) => !v)}
                      className="text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {showAllDecantSellers
                        ? `Hide extra sellers for ${activeSizeGroup.size}`
                        : `+${extraSizeSellers.length} more ${extraSizeSellers.length === 1 ? 'seller' : 'sellers'} for ${activeSizeGroup.size} (view all ${sizeSellers.length})`}
                    </button>
                    {showAllDecantSellers && (
                      <div className="divide-y divide-slate-100 dark:divide-[#232738] rounded-xl border border-slate-200 dark:border-[#262B3D] bg-slate-50 dark:bg-[#181B26] overflow-hidden">
                        {extraSizeSellers.map((s, idx) => {
                          const isChosen = primaryQuote?.seller_id === s.seller_id && primaryQuote?.price === s.price;
                          return (
                            <button
                              key={`${s.seller_id}-extra-${idx}`}
                              type="button"
                              onClick={() => setQuoteOverrides((prev) => ({ ...prev, decant: s }))}
                              className={`w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-mono cursor-pointer transition-colors ${
                                isChosen
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold'
                                  : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-[#232738]'
                              }`}
                            >
                              <span className="truncate">#{idx + 3} · {s.seller_name || s.sellerName || s.seller}</span>
                              <span className="shrink-0 ml-2">
                                ₹{Number(s.price).toLocaleString()}
                                {s.pricePerMl && <span className="text-[10px] text-slate-400 ml-1">(₹{s.pricePerMl}/ml)</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })() : (
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="flex items-baseline gap-2">
                  <span className={`font-mono text-xl font-bold tracking-tight ${
                    isDecantMode
                      ? 'text-sky-600 dark:text-sky-400'
                      : (f.is_price_drop && !isSpecificSeller ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-zinc-100')
                  }`}>
                    ₹{Number(displayPrice || 0).toLocaleString()}
                  </span>
                  {f.is_price_drop && f.previous_price && !isDecantMode && (
                    <span className="text-xs text-slate-400 line-through font-mono">
                      ₹{Number(f.previous_price).toLocaleString()}
                    </span>
                  )}
                  {isDecantMode && primaryQuote.pricePerMl && (
                    <span className="text-[11px] font-mono text-sky-700/80 dark:text-sky-300/80">
                      (₹{primaryQuote.pricePerMl}/ml)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  {displayLabel} · <strong className="font-medium text-slate-700 dark:text-zinc-300">{displaySeller}</strong>
                </p>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ACTION CONTROLS */}
      <div className="space-y-2 pt-1">
        {isDecantMode ? (
          <div className="grid grid-cols-2 gap-2">
            {/* WhatsApp Direct */}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => logWhatsAppClick({
                  sellerName: displaySeller,
                  fragranceName: f.name,
                  brand: f.brand,
                  price: displayPrice,
                  format: 'decant',
                  size: primaryQuote.size
                })}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-mono text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer truncate"
                title={`Contact ${displaySeller} on WhatsApp`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Inquire</span>
                <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
              </a>
            )}

            {/* Add to Decant Tray */}
            <button
              type="button"
              onClick={handleAddToCart}
              className={`py-2.5 px-3 rounded-xl font-mono text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                addedAnimation
                  ? 'bg-sky-700 text-white border-sky-600 font-bold'
                  : 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border-sky-500/30'
              }`}
              title="Add this decant to your Discovery Tray"
            >
              {addedAnimation ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>Added!</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 text-sky-500" />
                  <span>+ Tray</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleShopifyBuyNow}
                disabled={buyingNow}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 active:scale-[0.99] text-white font-mono text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer truncate"
                title="Buy directly via Shopify Checkout"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{buyingNow ? 'Opening...' : 'Buy Now'}</span>
                <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleAddToCart}
                className={`py-2.5 px-3 rounded-xl font-mono text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                  addedAnimation
                    ? 'bg-emerald-700 text-white border-emerald-600 font-bold'
                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-500/30'
                }`}
                title="Add to FragFever Cart"
              >
                {addedAnimation ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>Added!</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>
            </div>
            {shopifyError && (
              <p className="text-[10px] font-mono text-amber-600 dark:text-amber-400 truncate">
                {shopifyError}
              </p>
            )}
          </div>
        )}

        {/* Compare Quotes & Sub-Toolbar */}
        {isDecantMode ? (
          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (!isExpanded && f) {
                  logFragranceCardClick({
                    fragranceName: f.name,
                    brand: f.brand,
                    price: primaryQuote.price,
                    format: primaryQuote.type
                  });
                }
                onToggleExpand && onToggleExpand(f.id);
              }}
              className="w-full py-2 px-3 rounded-xl bg-sky-50 hover:bg-sky-100/90 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200/90 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 font-mono text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer shadow-2xs group"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <FlaskConical className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Compare {formatQuotes.length} Quotes</span>
                {Array.isArray(selectedDecantSizes) && selectedDecantSizes.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-200/80 dark:bg-sky-800/60 text-sky-900 dark:text-sky-100 font-bold shrink-0">
                    {selectedDecantSizes.join(', ')}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium flex items-center gap-1 text-sky-600 dark:text-sky-400 shrink-0 ml-auto">
                <span>{isExpanded ? 'Hide' : 'Rates'}</span>
                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>

            <div className="flex items-center justify-between text-xs px-0.5">
              <span className="text-[10px] text-slate-400 font-mono">
                {formatQuotes.length > 1 ? `${formatQuotes.length} seller options` : 'Best verified rate'}
              </span>
              <button
                type="button"
                onClick={() => onSelect && onSelect(f)}
                className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Notes & Review →</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                if (!isExpanded && f) {
                  logFragranceCardClick({
                    fragranceName: f.name,
                    brand: f.brand,
                    price: primaryQuote.price,
                    format: primaryQuote.type
                  });
                }
                onToggleExpand && onToggleExpand(f.id);
              }}
              className="py-1 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-mono text-slate-700 dark:text-zinc-300 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-slate-500" />
              <span>Compare {formatQuotes.length} quotes</span>
              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={() => onSelect && onSelect(f)}
              className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>Notes & Review →</span>
            </button>
          </div>
        )}
      </div>

      {/* Expanded Direct Quotes Drawer */}
      {isExpanded && (
        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-[#232738] space-y-1.5 bg-slate-50 dark:bg-[#0E1017] p-2.5 rounded-xl animate-in fade-in duration-150">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-slate-400 dark:text-zinc-500 font-semibold">
            <span>
              {isDecantMode ? 'Decant Quotes' : 'Direct Quotes'} ({formatQuotes.length})
            </span>
            <span>Ranked by Price ↑</span>
          </div>

          <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
            {formatQuotes.map((q, qIdx) => {
              const isSelected = primaryQuote.seller_id === q.seller_id && primaryQuote.price === q.price && primaryQuote.label === q.label;

              return (
                <div 
                  key={qIdx}
                  onClick={() => setQuoteOverrides(prev => ({ ...prev, [q.type]: q }))}
                  className={`p-2 rounded-xl cursor-pointer transition-all flex items-center justify-between text-xs border ${
                    isSelected
                      ? (isDecantMode
                          ? 'bg-sky-50/90 dark:bg-[#201530] border-sky-300 dark:border-sky-700/70 shadow-2xs'
                          : 'bg-white dark:bg-[#1C202F] border-slate-300 dark:border-[#383E54] shadow-2xs')
                      : 'hover:bg-white/60 dark:hover:bg-[#161822] border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-1">
                    <span className={`w-4 h-4 rounded-full ${
                      isSelected
                        ? (isDecantMode ? 'bg-sky-700 text-white font-bold' : 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-slate-900 font-bold')
                        : 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                    } text-[9px] font-mono flex items-center justify-center shrink-0`}>
                      {isSelected ? <Check className="w-2.5 h-2.5" /> : qIdx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-[11px] text-slate-900 dark:text-zinc-200 truncate">
                        <span>{q.seller_name}</span>
                        {q.sizeLabel && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 shrink-0">
                            {q.sizeLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                        {q.label} • {q.dispatch || '24-48 hrs'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                      ₹{q.price.toLocaleString()}
                    </div>
                    {q.pricePerMl && (
                      <div className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                        ₹{q.pricePerMl}/ml
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
