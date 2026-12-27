import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Heart,
  ShoppingBag,
  ArrowRight,
  ShieldCheck,
  Truck,
  CreditCard,
  Sparkles,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { fetchInventoryPage, fetchCatalogBrands } from './services/inventoryApi.js';
import StorefrontProductCard, { getProductImage } from './components/StorefrontProductCard.jsx';
import StorefrontProductModal from './components/StorefrontProductModal.jsx';
import StorefrontBagDrawer from './components/StorefrontBagDrawer.jsx';

const COLLECTION_PILLS = [
  { id: 'all', label: 'All Perfumes' },
  { id: 'her', label: 'For Her' },
  { id: 'retail', label: 'Full Bottles' },
  { id: 'decant', label: 'Decants' },
  { id: 'tester', label: 'Testers' },
  { id: 'new', label: 'New Arrivals' },
];

const FEATURED_HOUSES = [
  'All Houses',
  'Lattafa',
  'Armaf',
  'Rasasi',
  'Afnan',
  'French Avenue',
  'Maison Alhambra',
  'Dior',
  'Yves Saint Laurent',
];

export default function App() {
  // Storefront state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeCollection, setActiveCollection] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [maxPrice, setMaxPrice] = useState(25000);
  const [sortBy, setSortBy] = useState('price_asc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;

  // Data state
  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(452);
  const [totalPages, setTotalPages] = useState(Math.ceil(452 / 24));
  const [isLoading, setIsLoading] = useState(true);
  const [brandsList, setBrandsList] = useState([]);

  // Interactive UI state
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);

  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = localStorage.getItem('fragfever_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [bag, setBag] = useState(() => {
    try {
      const saved = localStorage.getItem('fragfever_bag');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('fragfever_wishlist', JSON.stringify(wishlist));
    } catch {}
  }, [wishlist]);

  useEffect(() => {
    try {
      localStorage.setItem('fragfever_bag', JSON.stringify(bag));
    } catch {}
  }, [bag]);

  // Load brands once
  useEffect(() => {
    fetchCatalogBrands().then((list) => {
      if (Array.isArray(list) && list.length > 0) {
        setBrandsList(list);
      }
    });
  }, []);

  // Derive API filters from collection pill
  const formats = useMemo(() => {
    if (activeCollection === 'tester') return ['tester'];
    if (activeCollection === 'retail') return ['retail'];
    if (activeCollection === 'decant') return ['decant'];
    return ['retail', 'tester', 'partial', 'decant'];
  }, [activeCollection]);

  const feminineOnly = activeCollection === 'her';
  const dealsOnly = activeCollection === 'new' ? 'new' : null;

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCollection, selectedBrand, maxPrice, sortBy]);

  // Fetch FragFever live inventory
  useEffect(() => {
    let active = true;
    setIsLoading(true);

    fetchInventoryPage({
      page: currentPage,
      pageSize,
      search: searchQuery,
      seller: 'fragfever',
      brand: selectedBrand,
      formats,
      maxBudget: maxPrice,
      sortBy,
      dealsOnly,
      feminineOnly,
    })
      .then((res) => {
        if (!active) return;
        setProducts(res?.items || []);
        setTotalCount(res?.totalCount ?? (res?.items?.length || 0));
        setTotalPages(res?.totalPages || 1);
      })
      .catch(() => {
        if (!active) return;
        setProducts([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentPage, searchQuery, selectedBrand, formats, maxPrice, sortBy, dealsOnly, feminineOnly]);

  const displayedProducts = useMemo(() => {
    if (!wishlistOnly) return products;
    return products.filter((p) => wishlist.includes(p.id));
  }, [products, wishlistOnly, wishlist]);

  const heroImages = useMemo(() => {
    return products
      .map((p) => getProductImage(p))
      .filter(Boolean)
      .slice(0, 3);
  }, [products]);

  const bagItemCount = useMemo(
    () => bag.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0),
    [bag]
  );

  const handleToggleWishlist = (id) => {
    setWishlist((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddToBag = (newItem, openDrawer = true) => {
    setBag((prev) => {
      const idx = prev.findIndex((x) => x.id === newItem.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: (Number(next[idx].quantity) || 1) + (Number(newItem.quantity) || 1),
        };
        return next;
      }
      return [...prev, { ...newItem, quantity: Number(newItem.quantity) || 1 }];
    });
    if (openDrawer) setIsBagOpen(true);
  };

  const handleUpdateQty = (id, qty) => {
    if (qty <= 0) {
      setBag((prev) => prev.filter((x) => x.id !== id));
      return;
    }
    setBag((prev) => prev.map((x) => (x.id === id ? { ...x, quantity: qty } : x)));
  };

  const handleRemoveBagItem = (id) => {
    setBag((prev) => prev.filter((x) => x.id !== id));
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('fragfever-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const selectCollectionAndScroll = (collectionId) => {
    setWishlistOnly(false);
    setActiveCollection(collectionId);
    scrollToCatalog();
  };

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, sans-serif" }}
      className="min-h-screen bg-[#FAF8F5] text-[#181412] flex flex-col"
    >
      {/* 1. TOP ANNOUNCEMENT BAR */}
      <div className="bg-[#6D1A2B] text-[#FBF7F0] text-[11px] tracking-wider uppercase py-2 px-4 text-center font-medium">
        100% Authentic Perfumes • Express Pan-India Dispatch • Direct Shopify Checkout
      </div>

      {/* 2. STICKY EDITORIAL HEADER */}
      <header className="sticky top-0 z-40 bg-[#0C0C0E]/95 backdrop-blur-md border-b border-[#26221E] text-[#F5EFE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 py-2 flex items-center justify-between gap-4">
          {/* Left Nav Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-xs font-medium uppercase tracking-wider text-[#C9C0B3]">
            <button
              type="button"
              onClick={() => selectCollectionAndScroll('all')}
              className={`hover:text-[#E6CFA0] transition-colors cursor-pointer ${
                activeCollection === 'all' && !wishlistOnly ? 'text-[#E6CFA0] font-semibold' : ''
              }`}
            >
              Shop All
            </button>
            <button
              type="button"
              onClick={() => selectCollectionAndScroll('her')}
              className={`hover:text-[#E6CFA0] transition-colors cursor-pointer ${
                activeCollection === 'her' ? 'text-[#E6CFA0] font-semibold' : ''
              }`}
            >
              For Her
            </button>
            <button
              type="button"
              onClick={() => selectCollectionAndScroll('tester')}
              className={`hover:text-[#E6CFA0] transition-colors cursor-pointer ${
                activeCollection === 'tester' ? 'text-[#E6CFA0] font-semibold' : ''
              }`}
            >
              Testers
            </button>
            <button
              type="button"
              onClick={() => selectCollectionAndScroll('new')}
              className={`hover:text-[#E6CFA0] transition-colors cursor-pointer ${
                activeCollection === 'new' ? 'text-[#E6CFA0] font-semibold' : ''
              }`}
            >
              New Arrivals
            </button>
          </nav>

          {/* Center Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedBrand('all');
              setActiveCollection('all');
              setWishlistOnly(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="FragFever Home"
            className="flex items-center justify-center cursor-pointer py-1"
          >
            <img
              src="/fragfever-logo.png"
              alt="FragFever"
              className="h-11 sm:h-12 w-auto object-contain"
            />
          </button>

          {/* Right Utilities */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Toggle search"
              className="p-2 rounded-full hover:bg-white/10 text-[#F5EFE6] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setWishlistOnly((v) => !v);
                scrollToCatalog();
              }}
              aria-label="Wishlist"
              className={`relative p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer ${
                wishlistOnly ? 'bg-[#6D1A2B] text-white' : 'text-[#F5EFE6]'
              }`}
            >
              <Heart className={`w-4 h-4 ${wishlistOnly ? 'fill-white' : ''}`} />
              {wishlist.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E6CFA0] text-[#0C0C0E] text-[10px] font-bold flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsBagOpen(true)}
              aria-label="Open bag"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E6CFA0] hover:bg-[#D8BC83] text-[#0C0C0E] text-xs font-bold transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bag</span>
              <span className="px-1.5 py-0.2 rounded-full bg-[#0C0C0E]/15 text-[11px]">
                {bagItemCount}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#EAE5DC] bg-[#FCFBF8] px-4 py-3">
            <div className="max-w-2xl mx-auto relative flex items-center">
              <Search className="w-4 h-4 text-[#7A7267] absolute left-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search perfumes, houses, notes (e.g. Khamrah, Armaf, Oud)..."
                autoFocus
                className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-white border border-[#DCD5C9] text-sm text-[#181412] placeholder-[#8B8275] focus:outline-none focus:border-[#6D1A2B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 text-[#7A7267] hover:text-[#181412] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 3. EDITORIAL LUXURY HERO */}
      <section className="relative bg-gradient-to-br from-[#231216] via-[#1A1312] to-[#2C1A1D] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] uppercase tracking-[0.16em] text-[#E6CFA0]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Curated Fragrance House</span>
            </div>

            <h1
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] tracking-tight"
            >
              Signature Scents,{' '}
              <span className="italic font-normal text-[#E6CFA0]">Delivered Authentic.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#D7CFC4] max-w-xl leading-relaxed">
              Explore FragFever&apos;s ready-to-ship collection of authentic Middle Eastern icons, designer classics, and sealed testers — backed by secure Shopify checkout.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => selectCollectionAndScroll('all')}
                className="px-6 py-3 rounded-lg bg-[#E6CFA0] hover:bg-[#D8BC83] text-[#181412] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => selectCollectionAndScroll('her')}
                className="px-6 py-3 rounded-lg border border-white/30 hover:border-white text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Shop For Her
              </button>
            </div>
          </div>

          {/* Right: Real Bottle Trio Showcase */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-3 items-end">
            {(heroImages.length > 0 ? heroImages : [null, null, null]).map((src, i) => (
              <div
                key={i}
                className={`rounded-2xl bg-white/95 p-3 sm:p-4 flex items-center justify-center shadow-xl ${
                  i === 1 ? 'h-48 sm:h-60 -translate-y-2' : 'h-40 sm:h-52'
                }`}
              >
                {src ? (
                  <img src={src} alt="Featured perfume" className="w-full h-full object-contain" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#F3EFE6]" />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Trust Strip */}
        <div className="bg-[#140D0E]/80 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] uppercase tracking-wider text-[#E6DDD0]">
            <div className="flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E6CFA0]" />
              <span>100% Authentic Bottles</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Truck className="w-4 h-4 text-[#E6CFA0]" />
              <span>24–48 Hr Pan-India Dispatch</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <CreditCard className="w-4 h-4 text-[#E6CFA0]" />
              <span>Shopify Secure Checkout</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E6CFA0]" />
              <span>{totalCount} In-Stock Fragrances</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SHOP FOR HIM / FOR HER SPLIT CARDS */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-10 pb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => selectCollectionAndScroll('all')}
            className="group text-left p-6 sm:p-8 rounded-2xl bg-[#EFEAE0] hover:bg-[#E7E0D2] border border-[#E2DDD3] transition-colors flex items-center justify-between cursor-pointer"
          >
            <div>
              <div className="text-[11px] uppercase tracking-[0.16em] text-[#6D1A2B] font-semibold">
                Curated Edit
              </div>
              <h2
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                className="text-2xl sm:text-3xl font-semibold text-[#181412] mt-1"
              >
                Signature &amp; Woody Icons
              </h2>
              <p className="text-xs text-[#5E574E] mt-1">
                Oud, amber, spicy &amp; fresh designer staples
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-[#181412] group-hover:translate-x-1 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => selectCollectionAndScroll('her')}
            className="group text-left p-6 sm:p-8 rounded-2xl bg-[#F6ECEE] hover:bg-[#EFE0E3] border border-[#EBD8DC] transition-colors flex items-center justify-between cursor-pointer"
          >
            <div>
              <div className="text-[11px] uppercase tracking-[0.16em] text-[#6D1A2B] font-semibold">
                Women&apos;s Edit
              </div>
              <h2
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                className="text-2xl sm:text-3xl font-semibold text-[#181412] mt-1"
              >
                Shop For Her
              </h2>
              <p className="text-xs text-[#5E574E] mt-1">
                Floral, vanilla, gourmand &amp; musky favourites
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-[#6D1A2B] group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </section>

      {/* 5. COLLECTION & HOUSE PILLS + MAIN CATALOG */}
      <main id="fragfever-catalog" className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 flex-1 space-y-6">
        {/* Horizontal Pill Bars (Whiff Culture style) */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {COLLECTION_PILLS.map((pill) => {
              const active = activeCollection === pill.id && !wishlistOnly;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setWishlistOnly(false);
                    setActiveCollection(pill.id);
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#181412] text-white'
                      : 'bg-[#EFEAE0] text-[#4A443C] hover:bg-[#E4DDD0]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {FEATURED_HOUSES.map((house) => {
              const value = house === 'All Houses' ? 'all' : house;
              const active = selectedBrand === value;
              return (
                <button
                  key={house}
                  type="button"
                  onClick={() => setSelectedBrand(value)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#6D1A2B] text-white border-[#6D1A2B]'
                      : 'bg-white text-[#4A443C] border-[#E2DDD3] hover:border-[#181412]'
                  }`}
                >
                  {house}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-[#EAE5DC]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D2C5] bg-white text-xs font-semibold cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>
            <p className="text-xs sm:text-sm text-[#5E574E]">
              {wishlistOnly ? (
                <>Showing <strong className="text-[#181412]">{displayedProducts.length}</strong> wishlisted fragrances</>
              ) : (
                <>Showing <strong className="text-[#181412]">{totalCount}</strong> fragrances</>
              )}
              {selectedBrand !== 'all' ? ` in ${selectedBrand}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs text-[#7A7267]">
              Sort by
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#DCD5C9] bg-white text-xs font-medium text-[#181412] focus:outline-none focus:border-[#6D1A2B] cursor-pointer"
            >
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
              <option value="newest">New Arrivals</option>
            </select>
          </div>
        </div>

        {/* Sidebar + Product Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Filter Sidebar */}
          <aside
            className={`lg:col-span-3 space-y-6 bg-white p-5 rounded-xl border border-[#EAE5DC] ${
              mobileFiltersOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#181412]">
                Refine Collection
              </h3>
              {(selectedBrand !== 'all' || activeCollection !== 'all' || maxPrice < 25000 || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedBrand('all');
                    setActiveCollection('all');
                    setMaxPrice(25000);
                    setWishlistOnly(false);
                  }}
                  className="text-[11px] text-[#6D1A2B] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Search inside sidebar */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#4A443C]">Search</label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Perfume or brand..."
                className="w-full px-3 py-2 rounded-lg border border-[#E2DDD3] bg-[#FAF8F5] text-xs text-[#181412] focus:outline-none focus:border-[#6D1A2B]"
              />
            </div>

            {/* Format */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#4A443C]">Format</div>
              <div className="space-y-1.5 text-xs">
                {[
                  { id: 'all', label: 'All Bottles, Decants & Testers' },
                  { id: 'retail', label: 'Full Retail Bottles' },
                  { id: 'decant', label: 'Decants' },
                  { id: 'tester', label: 'Tester Units' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActiveCollection(opt.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      activeCollection === opt.id
                        ? 'bg-[#6D1A2B]/10 text-[#6D1A2B] font-semibold'
                        : 'hover:bg-[#FAF8F5] text-[#4A443C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Brand Dropdown */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#4A443C]">Perfume House</label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2DDD3] bg-[#FAF8F5] text-xs text-[#181412] focus:outline-none focus:border-[#6D1A2B] cursor-pointer"
              >
                <option value="all">All Houses</option>
                {brandsList.map((b) => {
                  const brandName = typeof b === 'string' ? b : b?.name;
                  if (!brandName) return null;
                  return (
                    <option key={brandName} value={brandName}>
                      {brandName}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Max Price Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#4A443C]">Max Price</span>
                <span className="font-bold text-[#181412]">₹{maxPrice.toLocaleString('en-IN')}</span>
              </div>
              <input
                type="range"
                min={500}
                max={25000}
                step={500}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#6D1A2B] cursor-pointer"
              />
            </div>
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9 space-y-6">
            {isLoading ? (
              <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#7A7267]">
                <Loader2 className="w-7 h-7 animate-spin text-[#6D1A2B]" />
                <span className="text-xs uppercase tracking-wider">Loading FragFever Vault...</span>
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="py-20 text-center bg-white rounded-2xl border border-[#EAE5DC] space-y-3">
                <p
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  className="text-2xl font-semibold text-[#181412]"
                >
                  No fragrances matched your selection
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedBrand('all');
                    setActiveCollection('all');
                    setMaxPrice(25000);
                    setWishlistOnly(false);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#181412] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  View All Perfumes
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5">
                {displayedProducts.map((fragrance) => (
                  <StorefrontProductCard
                    key={fragrance.id}
                    fragrance={fragrance}
                    isWishlisted={wishlist.includes(fragrance.id)}
                    onToggleWishlist={handleToggleWishlist}
                    onOpenProduct={(f, variant) => {
                      setSelectedProduct(f);
                      setSelectedVariant(variant);
                    }}
                    onQuickAdd={(item) => handleAddToBag(item, true)}
                  />
                ))}
              </div>
            )}

            {/* Clean Pagination */}
            {!wishlistOnly && totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    scrollToCatalog();
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#DCD5C9] bg-white text-xs font-semibold text-[#181412] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <span className="text-xs font-medium text-[#5E574E]">
                  Page <strong className="text-[#181412]">{currentPage}</strong> of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    scrollToCatalog();
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#DCD5C9] bg-white text-xs font-semibold text-[#181412] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* 6. LUXURY FOOTER */}
      <footer className="bg-[#0C0C0E] text-[#E6DDD0] mt-12 border-t border-[#26221E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <img
              src="/fragfever-logo.png"
              alt="FragFever"
              className="h-12 w-auto object-contain"
            />
            <p className="text-xs text-[#A99F94] leading-relaxed">
              Curated designer &amp; Middle Eastern fragrances in India. Every bottle is 100% authentic and dispatched directly with secure Shopify checkout.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-white">Collections</div>
            <ul className="space-y-1.5 text-[#A99F94]">
              <li>
                <button type="button" onClick={() => selectCollectionAndScroll('all')} className="hover:text-white cursor-pointer">
                  All Perfumes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => selectCollectionAndScroll('her')} className="hover:text-white cursor-pointer">
                  For Her
                </button>
              </li>
              <li>
                <button type="button" onClick={() => selectCollectionAndScroll('tester')} className="hover:text-white cursor-pointer">
                  Testers
                </button>
              </li>
              <li>
                <button type="button" onClick={() => selectCollectionAndScroll('new')} className="hover:text-white cursor-pointer">
                  New Arrivals
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-white">Promise</div>
            <ul className="space-y-1.5 text-[#A99F94]">
              <li>100% Original Products</li>
              <li>24–48 Hr Pan-India Dispatch</li>
              <li>Shopify Protected Payments</li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-white">Contact</div>
            <p className="text-[#A99F94]">prediboy@gmail.com</p>
            <p className="text-[#A99F94]">Storefront powered by Shopify</p>
          </div>
        </div>
      </footer>

      {/* PDP Modal */}
      {selectedProduct && (
        <StorefrontProductModal
          fragrance={selectedProduct}
          initialVariant={selectedVariant}
          onClose={() => {
            setSelectedProduct(null);
            setSelectedVariant(null);
          }}
          onAddToBag={(item) => handleAddToBag(item, true)}
        />
      )}

      {/* Slide-Over Bag Drawer */}
      <StorefrontBagDrawer
        isOpen={isBagOpen}
        onClose={() => setIsBagOpen(false)}
        bag={bag}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveBagItem}
        onClearBag={() => setBag([])}
      />

      <Analytics />
    </div>
  );
}
