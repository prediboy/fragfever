import React, { useMemo, useState } from 'react';
import { Heart, Star, Check, ShoppingBag } from 'lucide-react';

/**
 * Extracts FragFever's sellable bottle & decant variants from Supabase row.
 */
export function getFragFeverVariants(fragrance) {
  const variants = [];
  if (!fragrance) return variants;

  if (Array.isArray(fragrance.community_sellers)) {
    for (const s of fragrance.community_sellers) {
      if (s.seller_id !== 'fragfever') continue;
      const price = Number(s.price);
      if (!price || Number.isNaN(price) || price <= 0) continue;

      const isPartial = !!(s.is_partial || (s.size && /partial/i.test(s.size)));
      const isTester = !isPartial && !!(s.is_tester || (s.size && /tester/i.test(s.size)));
      const format = isPartial ? 'partial' : (isTester ? 'tester' : 'retail');
      const rawSize = s.size ? String(s.size).trim() : (isTester ? 'Tester' : '100ml Retail');

      variants.push({
        key: `${fragrance.id}-${format}-${rawSize}-${price}`,
        label: rawSize,
        shortLabel: isTester ? 'Tester' : rawSize.replace(/\s*Retail\s*Bottle/i, '').trim() || 'Retail',
        price,
        format,
        isTester,
        isPartial,
        isDecant: false,
        whatsapp: s.whatsapp || '',
      });
    }
  }

  if (Array.isArray(fragrance.community_decants)) {
    for (const d of fragrance.community_decants) {
      if (d.seller_id !== 'fragfever' || !d.sizes || typeof d.sizes !== 'object') continue;
      for (const [sz, rawPrice] of Object.entries(d.sizes)) {
        const price = Number(rawPrice);
        if (!price || Number.isNaN(price) || price <= 0) continue;
        variants.push({
          key: `${fragrance.id}-decant-${sz}-${price}`,
          label: `${sz} Decant`,
          shortLabel: sz,
          price,
          format: 'decant',
          isTester: false,
          isPartial: false,
          isDecant: true,
          whatsapp: d.whatsapp || '',
        });
      }
    }
  }

  variants.sort((a, b) => a.price - b.price);
  return variants;
}

export function getProductImage(fragrance) {
  return (
    fragrance?.image_data ||
    fragrance?.notes?.image_data ||
    fragrance?.image_url ||
    fragrance?.notes?.image_url ||
    fragrance?.notes?.image_large ||
    null
  );
}

export default function StorefrontProductCard({
  fragrance,
  isWishlisted = false,
  onToggleWishlist,
  onOpenProduct,
  onQuickAdd,
}) {
  const variants = useMemo(() => getFragFeverVariants(fragrance), [fragrance]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [justAdded, setJustAdded] = useState(false);

  const activeVariant = variants[selectedIdx] || variants[0] || null;
  const imageUrl = getProductImage(fragrance);
  const rating = fragrance?.rating_value ? Number(fragrance.rating_value).toFixed(1) : null;

  const handleQuickAdd = (e) => {
    e.stopPropagation();
    if (!activeVariant || !onQuickAdd) return;
    onQuickAdd({
      id: `${fragrance.id}__${activeVariant.label}`,
      fragranceId: fragrance.id,
      fragranceName: fragrance.name,
      brand: fragrance.brand,
      size: activeVariant.label,
      price: activeVariant.price,
      quantity: 1,
      image: imageUrl,
      format: activeVariant.format,
      whatsapp: activeVariant.whatsapp,
    });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article
      onClick={() => onOpenProduct?.(fragrance, activeVariant)}
      className="group bg-white border border-[#EAE5DC] rounded-xl overflow-hidden flex flex-col cursor-pointer transition-all duration-300 hover:shadow-[0_12px_32px_rgba(24,20,18,0.08)] hover:border-[#D6CFC2]"
    >
      {/* Product Media */}
      <div className="relative aspect-[4/5] bg-[#F7F5F0] p-5 flex items-center justify-center overflow-hidden">
        {activeVariant?.isTester && (
          <span className="absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-full bg-[#6D1A2B] text-white text-[10px] font-semibold tracking-wider uppercase">
            Tester
          </span>
        )}
        {!activeVariant?.isTester && activeVariant?.isDecant && (
          <span className="absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-full bg-[#1B4332] text-white text-[10px] font-semibold tracking-wider uppercase">
            Decant
          </span>
        )}
        {!activeVariant?.isTester && !activeVariant?.isDecant && fragrance?.is_new_arrival && (
          <span className="absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-full bg-[#6D1A2B] text-white text-[10px] font-semibold tracking-wider uppercase">
            New
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist?.(fragrance.id);
          }}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs border border-[#E5DFD3] flex items-center justify-center text-[#181412] hover:border-[#6D1A2B] transition-colors"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isWishlisted ? 'fill-[#6D1A2B] text-[#6D1A2B]' : 'text-[#5E574E]'
            }`}
          />
        </button>

        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${fragrance.brand} ${fragrance.name}`}
            loading="lazy"
            className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="w-20 h-20 rounded-full bg-[#EFEAE0] flex items-center justify-center text-[#8B8275] font-serif text-2xl font-semibold">
            {(fragrance.brand || 'F')[0]}
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#7A7267] truncate">
              {fragrance.brand}
            </span>
            {rating && Number(rating) > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D1A2B] shrink-0">
                <Star className="w-3 h-3 fill-[#C29B48] text-[#C29B48]" />
                {rating}
              </span>
            )}
          </div>

          <h3
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            className="text-lg font-semibold leading-snug text-[#181412] line-clamp-2 min-h-[2.75rem]"
          >
            {fragrance.name}
          </h3>

          {/* Fragrantica Conversion Signals (Accords + Season/Longevity) */}
          {(Array.isArray(fragrance.accords) && fragrance.accords.length > 0) && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {fragrance.accords.slice(0, 3).map((acc) => {
                const label = typeof acc === 'string' ? acc : acc?.name;
                if (!label) return null;
                return (
                  <span
                    key={label}
                    className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EAE5DC] text-[10px] text-[#5E574E] capitalize"
                  >
                    {label}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Variants & Quick Add */}
        <div className="space-y-2.5 pt-2 border-t border-[#F0ECE3]">
          {variants.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {variants.slice(0, 6).map((v, idx) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedIdx(idx);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'bg-[#6D1A2B] text-white'
                      : 'bg-[#F3EFE6] text-[#4A443C] hover:bg-[#E8E1D3]'
                  }`}
                >
                  {v.shortLabel}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div>
              <div className="text-base font-bold text-[#181412]">
                {activeVariant ? `₹${activeVariant.price.toLocaleString('en-IN')}` : 'Sold Out'}
              </div>
              {activeVariant && (
                <div className="text-[10px] text-[#8B8275] truncate max-w-[120px]">
                  {activeVariant.label}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!activeVariant}
              onClick={handleQuickAdd}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 ${
                justAdded
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#181412] hover:bg-[#6D1A2B] text-white'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Quick Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
