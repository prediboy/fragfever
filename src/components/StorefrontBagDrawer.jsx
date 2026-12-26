import React, { useMemo, useState } from 'react';
import { X, Trash2, ShoppingBag, Minus, Plus, ArrowRight, MessageCircle, Loader2, ShieldCheck } from 'lucide-react';
import { createShopifyCheckout } from '../services/shopifyApi';

function getWhatsAppUrl(phone, message) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/\D/g, '');
  if (!cleaned) return null;
  const num = cleaned.startsWith('91') ? cleaned : `91${cleaned}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export default function StorefrontBagDrawer({
  isOpen,
  onClose,
  bag = [],
  onUpdateQty,
  onRemoveItem,
  onClearBag,
}) {
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const itemCount = useMemo(
    () => bag.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0),
    [bag]
  );

  const subtotal = useMemo(
    () => bag.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0),
    [bag]
  );

  const handleShopifyCheckout = async () => {
    if (!bag.length || checkoutLoading) return;
    setCheckoutLoading(true);
    setCheckoutError('');
    try {
      const result = await createShopifyCheckout(bag);
      if (result?.checkoutUrl) {
        window.location.href = result.checkoutUrl;
      } else {
        setCheckoutError('Could not initialize Shopify checkout.');
      }
    } catch (err) {
      setCheckoutError(err?.message || 'Shopify checkout unavailable. Ensure products are imported in Shopify Admin.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (!isOpen) return null;

  const firstPhone = bag.find(i => i.whatsapp)?.whatsapp;
  const waSummary = bag
    .map((it, idx) => `${idx + 1}. ${it.brand} ${it.fragranceName} (${it.size}) × ${it.quantity || 1} — ₹${((it.price || 0) * (it.quantity || 1)).toLocaleString('en-IN')}`)
    .join('\n');
  const waUrl = getWhatsAppUrl(
    firstPhone,
    `Hi FragFever, I'd like to order:\n\n${waSummary}\n\nTotal: ₹${subtotal.toLocaleString('en-IN')}`
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#181412]/55 backdrop-blur-xs flex justify-end"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#FCFBF8] h-full shadow-2xl flex flex-col justify-between border-l border-[#E6E0D5]"
      >
        {/* Header */}
        <div className="p-5 bg-white border-b border-[#EAE5DC] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h3
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              className="text-2xl font-semibold text-[#181412]"
            >
              Your Fragrance Bag
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[#6D1A2B] text-white text-xs font-semibold">
              {itemCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {bag.length > 0 && (
              <button
                type="button"
                onClick={onClearBag}
                className="text-xs text-[#7A7267] hover:text-[#6D1A2B] px-2 py-1 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bag"
              className="p-1.5 rounded-full hover:bg-[#F3EFE6] text-[#181412] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Shipping Notice */}
        <div className="px-5 py-2.5 bg-[#F3EFE6] border-b border-[#E6E0D5] text-[11px] text-[#5E574E] flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#6D1A2B] shrink-0" />
          <span>100% Authentic • Shipping &amp; taxes calculated at Shopify checkout</span>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {bag.length === 0 ? (
            <div className="text-center py-20 space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#F3EFE6] flex items-center justify-center mx-auto text-[#7A7267]">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                className="text-xl font-semibold text-[#181412]"
              >
                Your bag is currently empty
              </p>
              <p className="text-xs text-[#7A7267] max-w-xs mx-auto">
                Explore FragFever&apos;s curated luxury &amp; Middle Eastern perfumes and tap Quick Add to build your order.
              </p>
            </div>
          ) : (
            bag.map((item) => {
              const qty = Number(item.quantity) || 1;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-white border border-[#EAE5DC] flex items-start gap-3"
                >
                  <div className="w-16 h-20 rounded-lg bg-[#F7F5F0] p-1.5 flex items-center justify-center shrink-0">
                    {item.image ? (
                      <img src={item.image} alt={item.fragranceName} className="w-full h-full object-contain" />
                    ) : (
                      <span className="font-serif text-lg text-[#8B8275]">{(item.brand || 'F')[0]}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#7A7267]">
                          {item.brand}
                        </div>
                        <h4
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                          className="text-base font-semibold text-[#181412] truncate"
                        >
                          {item.fragranceName}
                        </h4>
                        <div className="text-[11px] text-[#5E574E] mt-0.5">{item.size}</div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem?.(item.id)}
                        aria-label="Remove item"
                        className="p-1 text-[#8B8275] hover:text-[#6D1A2B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#E2DDD3] rounded-md bg-[#FAF8F5]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty?.(item.id, qty - 1)}
                          className="px-2 py-1 text-[#181412] hover:bg-[#EFECE4] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold text-[#181412]">{qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty?.(item.id, qty + 1)}
                          className="px-2 py-1 text-[#181412] hover:bg-[#EFECE4] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-sm font-bold text-[#181412]">
                        ₹{((Number(item.price) || 0) * qty).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {bag.length > 0 && (
          <div className="p-5 bg-white border-t border-[#EAE5DC] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#5E574E]">Subtotal</span>
              <span className="text-lg font-bold text-[#181412]">
                ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>

            {checkoutError && (
              <div className="p-2.5 rounded-lg bg-[#6D1A2B]/10 border border-[#6D1A2B]/25 text-xs text-[#6D1A2B]">
                {checkoutError}
              </div>
            )}

            <button
              type="button"
              disabled={checkoutLoading}
              onClick={handleShopifyCheckout}
              className="w-full py-3.5 px-4 rounded-lg bg-[#6D1A2B] hover:bg-[#541220] text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {checkoutLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing Shopify Checkout...</span>
                </>
              ) : (
                <>
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-lg border border-[#D8D2C5] hover:border-[#181412] text-[#181412] text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                <span>Order via WhatsApp Concierge</span>
              </a>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
