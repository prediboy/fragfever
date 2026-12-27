import React, { useMemo, useState } from 'react';
import { X, Star, Minus, Plus, ShoppingBag, ShieldCheck, Truck, CreditCard, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { getFragFeverVariants, getProductImage } from './StorefrontProductCard';
import { createShopifyCheckout } from '../services/shopifyApi';

function normalizeNotes(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(x => (typeof x === 'string' ? x : x?.name)).filter(Boolean);
  if (typeof val === 'string') return val.split(',').map(s => s.trim()).filter(Boolean);
  return [];
}

export default function StorefrontProductModal({
  fragrance,
  initialVariant,
  onClose,
  onAddToBag,
}) {
  const variants = useMemo(() => getFragFeverVariants(fragrance), [fragrance]);
  const initialIdx = useMemo(() => {
    if (!initialVariant) return 0;
    const idx = variants.findIndex(v => v.key === initialVariant.key);
    return idx >= 0 ? idx : 0;
  }, [variants, initialVariant]);

  const [selectedIdx, setSelectedIdx] = useState(initialIdx);
  const [quantity, setQuantity] = useState(1);
  const [notesOpen, setNotesOpen] = useState(true);
  const [buyingNow, setBuyingNow] = useState(false);
  const [buyError, setBuyError] = useState('');

  if (!fragrance) return null;

  const activeVariant = variants[selectedIdx] || variants[0] || null;
  const imageUrl = getProductImage(fragrance);
  const rating = fragrance?.rating_value ? Number(fragrance.rating_value).toFixed(1) : null;

  const topNotes = normalizeNotes(fragrance.top_notes || fragrance.notes?.top);
  const middleNotes = normalizeNotes(fragrance.middle_notes || fragrance.notes?.middle);
  const baseNotes = normalizeNotes(fragrance.base_notes || fragrance.notes?.base);
  const accords = normalizeNotes(fragrance.accords);

  const handleAddToBag = () => {
    if (!activeVariant || !onAddToBag) return;
    onAddToBag({
      id: `${fragrance.id}__${activeVariant.label}`,
      fragranceId: fragrance.id,
      fragranceName: fragrance.name,
      brand: fragrance.brand,
      size: activeVariant.label,
      price: activeVariant.price,
      quantity,
      image: imageUrl,
      format: activeVariant.format,
      whatsapp: activeVariant.whatsapp,
    });
    onClose();
  };

  const handleBuyNow = async () => {
    if (!activeVariant || buyingNow) return;
    setBuyingNow(true);
    setBuyError('');
    try {
      const result = await createShopifyCheckout([
        {
          fragranceId: fragrance.id,
          fragranceName: fragrance.name,
          size: activeVariant.label,
          quantity,
        },
      ]);
      if (result?.checkoutUrl) {
        window.location.href = result.checkoutUrl;
      } else {
        setBuyError('Unable to start Shopify checkout.');
      }
    } catch (err) {
      setBuyError(err?.message || 'Product is not yet synced to Shopify. Please add to bag or contact us.');
    } finally {
      setBuyingNow(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#181412]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#EAE5DC] relative my-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-white/90 border border-[#E5DFD3] flex items-center justify-center text-[#181412] hover:border-[#6D1A2B] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left: Product Image */}
          <div className="bg-[#F7F5F0] p-8 sm:p-12 flex items-center justify-center min-h-[300px] sm:min-h-[460px]">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={`${fragrance.brand} ${fragrance.name}`}
                className="max-h-[360px] w-full object-contain"
              />
            ) : (
              <div className="w-28 h-28 rounded-full bg-[#EFEAE0] flex items-center justify-center text-[#8B8275] font-serif text-4xl font-semibold">
                {(fragrance.brand || 'F')[0]}
              </div>
            )}
          </div>

          {/* Right: Editorial PDP Details */}
          <div className="p-6 sm:p-8 flex flex-col justify-between space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="space-y-4">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[#7A7267] font-medium">
                {fragrance.brand} {fragrance.concentration ? `• ${fragrance.concentration}` : ''}
              </div>

              <div>
                <h2
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  className="text-2xl sm:text-3xl font-semibold text-[#181412] leading-tight"
                >
                  {fragrance.name}
                </h2>
                {rating && Number(rating) > 0 && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D1A2B]">
                    <Star className="w-3.5 h-3.5 fill-[#C29B48] text-[#C29B48]" />
                    <span>{rating}</span>
                    {fragrance.rating_count ? (
                      <span className="text-[#8B8275] font-normal">({fragrance.rating_count.toLocaleString()} reviews)</span>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Price */}
              <div className="pb-3 border-b border-[#EFECE4]">
                <div className="text-2xl font-bold text-[#181412]">
                  {activeVariant ? `₹${activeVariant.price.toLocaleString('en-IN')}` : 'Out of Stock'}
                </div>
                <p className="text-[11px] text-[#7A7267] mt-0.5">
                  Tax included. Shipping calculated at checkout.
                </p>
              </div>

              {/* Fragrantica Performance & Wearability Badges */}
              {(fragrance.primary_season || fragrance.longevity || fragrance.sillage || fragrance.dna_inspiration) && (
                <div className="grid grid-cols-2 gap-2">
                  {fragrance.primary_season && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE5DC]">
                      <div className="text-[10px] uppercase tracking-wider text-[#8B8275]">Best Season</div>
                      <div className="text-xs font-semibold text-[#181412] leading-snug">{fragrance.primary_season}</div>
                    </div>
                  )}
                  {fragrance.longevity && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE5DC]">
                      <div className="text-[10px] uppercase tracking-wider text-[#8B8275]">Longevity</div>
                      <div className="text-xs font-semibold text-[#181412] leading-snug">{fragrance.longevity}</div>
                    </div>
                  )}
                  {fragrance.sillage && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE5DC]">
                      <div className="text-[10px] uppercase tracking-wider text-[#8B8275]">Projection</div>
                      <div className="text-xs font-semibold text-[#181412] leading-snug">{fragrance.sillage}</div>
                    </div>
                  )}
                  {fragrance.dna_inspiration && (
                    <div className="col-span-2 px-2.5 py-1.5 rounded-lg bg-[#F6ECEE] border border-[#EBD8DC]">
                      <span className="text-[10px] uppercase tracking-wider text-[#6D1A2B] font-semibold">Scent DNA / Vibe: </span>
                      <span className="text-xs font-semibold text-[#181412]">{fragrance.dna_inspiration}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Variant Selector */}
              {variants.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#5E574E]">
                    Select Size / Format
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {variants.map((v, idx) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          idx === selectedIdx
                            ? 'bg-[#6D1A2B] text-white border-[#6D1A2B]'
                            : 'bg-[#FAF8F5] text-[#181412] border-[#E2DDD3] hover:border-[#181412]'
                        }`}
                      >
                        {v.label} — ₹{v.price.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity & CTAs */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center border border-[#D8D2C5] rounded-lg bg-[#FAF8F5]">
                    <button
                      type="button"
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      className="p-2.5 text-[#181412] hover:bg-[#EFECE4] rounded-l-lg cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-4 text-sm font-semibold text-[#181412]">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(q => q + 1)}
                      className="p-2.5 text-[#181412] hover:bg-[#EFECE4] rounded-r-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!activeVariant}
                    onClick={handleAddToBag}
                    className="flex-1 py-3 px-4 rounded-lg border border-[#181412] bg-white hover:bg-[#181412] text-[#181412] hover:text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add to Bag</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!activeVariant || buyingNow}
                  onClick={handleBuyNow}
                  className="w-full py-3.5 px-4 rounded-lg bg-[#6D1A2B] hover:bg-[#541220] text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {buyingNow ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opening Shopify Checkout...</span>
                    </>
                  ) : (
                    <span>Buy It Now — ₹{((activeVariant?.price || 0) * quantity).toLocaleString('en-IN')}</span>
                  )}
                </button>

                {buyError && (
                  <p className="text-xs text-[#6D1A2B] bg-[#6D1A2B]/10 px-3 py-2 rounded-lg">
                    {buyError}
                  </p>
                )}
              </div>

              {/* Collapsible Notes */}
              {(topNotes.length > 0 || middleNotes.length > 0 || baseNotes.length > 0 || accords.length > 0) && (
                <div className="border-t border-[#EFECE4] pt-3">
                  <button
                    type="button"
                    onClick={() => setNotesOpen(v => !v)}
                    className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#181412] cursor-pointer"
                  >
                    <span>Fragrance Notes &amp; Accords</span>
                    {notesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {notesOpen && (
                    <div className="mt-3 space-y-2 text-xs text-[#4A443C]">
                      {accords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pb-1">
                          {accords.slice(0, 6).map(a => (
                            <span key={a} className="px-2 py-0.5 rounded-full bg-[#F3EFE6] text-[#4A443C] text-[11px]">
                              {a}
                            </span>
                          ))}
                        </div>
                      )}
                      {topNotes.length > 0 && (
                        <div>
                          <span className="font-semibold text-[#181412]">Top:</span> {topNotes.join(', ')}
                        </div>
                      )}
                      {middleNotes.length > 0 && (
                        <div>
                          <span className="font-semibold text-[#181412]">Heart:</span> {middleNotes.join(', ')}
                        </div>
                      )}
                      {baseNotes.length > 0 && (
                        <div>
                          <span className="font-semibold text-[#181412]">Base:</span> {baseNotes.join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Trust Badges */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EFECE4] text-center">
              <div className="p-2 rounded-lg bg-[#FAF8F5]">
                <ShieldCheck className="w-4 h-4 mx-auto text-[#6D1A2B] mb-1" />
                <div className="text-[10px] font-semibold text-[#181412]">100% Authentic</div>
              </div>
              <div className="p-2 rounded-lg bg-[#FAF8F5]">
                <Truck className="w-4 h-4 mx-auto text-[#6D1A2B] mb-1" />
                <div className="text-[10px] font-semibold text-[#181412]">Pan-India Express</div>
              </div>
              <div className="p-2 rounded-lg bg-[#FAF8F5]">
                <CreditCard className="w-4 h-4 mx-auto text-[#6D1A2B] mb-1" />
                <div className="text-[10px] font-semibold text-[#181412]">Shopify Secure</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
