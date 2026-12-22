import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from '../components/AtelierImage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import type { Category } from '../types/atelier';

type PriceFilter = 'all' | 'under3000' | '3000to6000' | 'over6000';
type SortOption = 'featured' | 'popular' | 'newest' | 'price-asc' | 'price-desc';

const ALL_DEPARTMENTS: { value: Category; label: string }[] = [
  { value: 'Apparel', label: 'Apparel & Unisex' },
  { value: 'Dresses', label: 'Dresses & Tailoring' },
  { value: 'Shoes', label: 'Shoes' },
  { value: 'Watches', label: 'Watches' },
  { value: 'Bags', label: 'Bags & Carry' },
  { value: 'Accessories', label: 'Accessories' },
];

const deptStateFor = (dept: Category | 'All'): Category[] =>
  dept === 'All' ? [] : dept === 'Apparel' ? ['Apparel', 'Dresses'] : [dept];

export const CatalogueView: React.FC = () => {
  const {
    products,
    productsLoading,
    catalogueDept,
    setCatalogueDept,
    searchQuery,
    setSearchQuery,
    wishlist,
    toggleWishlist,
    recentlyViewed,
    addToCart,
    openQuickView,
    openProductDetails,
    navigate,
    showToast,
  } = useAtelier();

  const [selectedDepts, setSelectedDepts] = useState<Category[]>(deptStateFor(catalogueDept));
  const [priceRange, setPriceRange] = useState<PriceFilter>('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setSelectedDepts(deptStateFor(catalogueDept));
  }, [catalogueDept]);

  const toggleDept = (dept: Category) => {
    setSelectedDepts((prev) => {
      const next = prev.includes(dept) ? prev.filter((d) => d !== dept) : [...prev, dept];
      setCatalogueDept(next.length === 1 ? next[0] : 'All');
      return next;
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedDepts([]);
    setCatalogueDept('All');
    setPriceRange('all');
    setOnlyInStock(false);
    setOnlyNew(false);
    setOnlyFeatured(false);
    setSortBy('featured');
    showToast('Catalogue filters reset', 'info');
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedDepts.length > 0 && !selectedDepts.includes(p.category)) return false;
      if (priceRange === 'under3000' && p.price >= 3000) return false;
      if (priceRange === '3000to6000' && (p.price < 3000 || p.price > 6000)) return false;
      if (priceRange === 'over6000' && p.price <= 6000) return false;
      if (onlyInStock && !p.inStock) return false;
      if (onlyNew && !p.isNew) return false;
      if (onlyFeatured && !p.featured) return false;
      if (
        q &&
        !(
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.desc.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'popular') sorted.sort((a, b) => b.popularity - a.popularity);
    else if (sortBy === 'newest') sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    else sorted.sort((a, b) => Number(b.featured) - Number(a.featured));

    return sorted;
  }, [
    products,
    selectedDepts,
    priceRange,
    onlyInStock,
    onlyNew,
    onlyFeatured,
    searchQuery,
    sortBy,
  ]);

  const activeFiltersList = useMemo(() => {
    const labels: string[] = [];
    if (selectedDepts.length > 0) labels.push(...selectedDepts);
    else labels.push('All Departments');
    if (onlyInStock) labels.push('In Stock');
    if (onlyNew) labels.push('New Arrivals');
    if (onlyFeatured) labels.push('Featured');
    if (priceRange === 'under3000') labels.push('Under GH₵ 3,000');
    if (priceRange === '3000to6000') labels.push('GH₵ 3,000 – 6,000');
    if (priceRange === 'over6000') labels.push('Above GH₵ 6,000');
    return labels;
  }, [selectedDepts, onlyInStock, onlyNew, onlyFeatured, priceRange]);

  const recentItems = useMemo(
    () =>
      recentlyViewed
        .slice(0, 4)
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [recentlyViewed, products]
  );

  return (
    <div id="catalogue-top">
      {/* Editorial Catalogue Header */}
      <section className="bg-surface-container-low/75 border-b border-outline-variant py-gutter-xl md:py-section-md">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin flex flex-col md:flex-row md:items-end justify-between gap-gutter-md md:gap-gutter-lg">
          <div>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-gutter-xs font-label text-label-md uppercase text-on-surface-variant mb-gutter-sm"
            >
              <button
                type="button"
                onClick={() => navigate('home')}
                className="hover:text-primary"
              >
                Home
              </button>
              <span aria-hidden="true">/</span>
              <span className="text-primary">Shop All</span>
            </nav>
            <h1 className="font-headline text-display-md-mobile lg:text-display-md text-on-surface">
              The Boutique Catalogue
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-gutter-xs max-w-prose">
              Explore couture dresses, artisanal footwear, Swiss-inspired timepieces, structured leather handbags, and silk accessories.
            </p>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-gutter-md">
            <span className="font-mono text-mono-md text-on-surface-variant tabular-nums">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'Piece' : 'Pieces'}
            </span>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center gap-gutter-xs px-4 py-2.5 bg-surface border border-outline-variant font-label text-label-md uppercase tracking-widest text-on-surface"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                tune
              </span>
              <span>{mobileFiltersOpen ? 'Hide Filters' : 'Filters'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Catalogue Workspace: Filter Sidebar + Product Grid */}
      <section className="bg-transparent py-gutter-xl md:py-section-md border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Filter Sidebar */}
          <aside
            className={`${
              mobileFiltersOpen ? 'block' : 'hidden'
            } lg:block lg:col-span-3 bg-surface-container-low border border-outline-variant p-gutter-lg`}
          >
            <div className="flex items-center justify-between pb-gutter-md mb-gutter-md border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">Refine</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="font-label text-label-md uppercase text-primary hover:underline"
              >
                Reset All
              </button>
            </div>

            {/* Search Input */}
            <div className="mb-gutter-lg">
              <label
                htmlFor="sidebar-search"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Keyword
              </label>
              <input
                id="sidebar-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Emerald, Silk, Watch"
                className="w-full bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            {/* Department Checkboxes */}
            <div className="mb-gutter-lg pb-gutter-lg border-b border-outline-variant">
              <h3 className="font-label text-label-md uppercase text-on-surface-variant mb-gutter-sm">
                Department
              </h3>
              <div className="flex flex-col gap-gutter-sm">
                {ALL_DEPARTMENTS.map((dept) => (
                  <label key={dept.value} className="flex items-center gap-gutter-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedDepts.includes(dept.value)}
                      onChange={() => toggleDept(dept.value)}
                      className="text-primary border-outline-variant focus:ring-primary accent-primary"
                    />
                    <span className="font-body text-body-md text-on-surface">{dept.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Price Filter */}
            <div className="mb-gutter-lg pb-gutter-lg border-b border-outline-variant">
              <h3 className="font-label text-label-md uppercase text-on-surface-variant mb-gutter-sm">
                Price Range
              </h3>
              <div className="flex flex-col gap-gutter-sm">
                {[
                  { val: 'all' as PriceFilter, label: 'All Prices' },
                  { val: 'under3000' as PriceFilter, label: 'Under GH₵ 3,000' },
                  { val: '3000to6000' as PriceFilter, label: 'GH₵ 3,000 – 6,000' },
                  { val: 'over6000' as PriceFilter, label: 'Above GH₵ 6,000' },
                ].map((opt) => (
                  <label key={opt.val} className="flex items-center gap-gutter-sm cursor-pointer">
                    <input
                      type="radio"
                      name="price-range"
                      checked={priceRange === opt.val}
                      onChange={() => setPriceRange(opt.val)}
                      className="text-primary border-outline-variant focus:ring-primary accent-primary"
                    />
                    <span className="font-body text-body-md text-on-surface">{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Availability & Curation */}
            <div className="flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md uppercase text-on-surface-variant mb-gutter-xs">
                Curation
              </h3>
              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="text-primary border-outline-variant focus:ring-primary accent-primary"
                />
                <span className="font-body text-body-md text-on-surface">In Stock Only</span>
              </label>
              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyNew}
                  onChange={(e) => setOnlyNew(e.target.checked)}
                  className="text-primary border-outline-variant focus:ring-primary accent-primary"
                />
                <span className="font-body text-body-md text-on-surface">New Arrivals</span>
              </label>
              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyFeatured}
                  onChange={(e) => setOnlyFeatured(e.target.checked)}
                  className="text-primary border-outline-variant focus:ring-primary accent-primary"
                />
                <span className="font-body text-body-md text-on-surface">Featured Salon</span>
              </label>
            </div>
          </aside>

          {/* Right Grid & Sort Toolbar */}
          <div className="lg:col-span-9 flex flex-col gap-gutter-lg">
            {/* Sort & Active Filters Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
              <div className="flex flex-wrap items-center gap-gutter-sm text-label-md font-label uppercase tracking-widest text-primary">
                {activeFiltersList.map((label, idx) => (
                  <React.Fragment key={label}>
                    {idx > 0 && (
                      <span className="text-outline" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span>{label}</span>
                  </React.Fragment>
                ))}
              </div>

              <div className="flex items-center gap-gutter-sm w-full sm:w-auto">
                <label
                  htmlFor="sort-select"
                  className="font-label text-label-md uppercase text-on-surface-variant whitespace-nowrap shrink-0"
                >
                  Sort By
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="flex-1 sm:flex-initial bg-surface border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="featured">Featured</option>
                  <option value="popular">Popularity</option>
                  <option value="newest">Newest Arrivals</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {/* Product Grid or Loading / Empty State */}
            {productsLoading && products.length === 0 ? (
              <LoadingSpinner fullPanel label="Loading boutique catalogue..." />
            ) : filteredProducts.length === 0 ? (
              <div className="bg-surface-container-low border border-outline-variant p-section-md text-center">
                <p className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
                  {products.length === 0 ? 'Catalogue is awaiting new drops' : 'No matching pieces found'}
                </p>
                <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
                  {products.length === 0
                    ? 'Published outfits, footwear, watches, bags, and accessories will appear here.'
                    : 'Try clearing a filter or exploring another department.'}
                </p>
                {products.length > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-6 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-xl items-stretch">
                {filteredProducts.map((p) => {
                  const isFav = wishlist.includes(p.id);
                  return (
                    <article
                      key={p.id}
                      className="group bg-surface border border-outline-variant flex flex-col justify-between transition-transform duration-garment-hover ease-garment-hover hover:-translate-y-1"
                    >
                      <div>
                        <div className="relative aspect-[3/4] bg-surface-container-low overflow-hidden">
                          <button
                            type="button"
                            onClick={() => openProductDetails(p.id)}
                            className="block w-full h-full"
                            aria-label={`Inspect ${p.name}`}
                          >
                            <AtelierImage
                              src={p.image}
                              alt={p.name}
                              className="w-full h-full object-cover transition-transform duration-garment-hover ease-garment-hover group-hover:scale-105"
                            />
                          </button>
                          {p.isNew && (
                            <span className="absolute top-gutter-sm left-gutter-sm px-2.5 py-1 bg-surface/95 text-primary font-label text-label-md uppercase tracking-widest pointer-events-none">
                              New
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleWishlist(p.id)}
                            aria-label={`Toggle wishlist for ${p.name}`}
                            className={`absolute top-gutter-sm right-gutter-sm w-9 h-9 rounded-full bg-surface/90 flex items-center justify-center transition-colors ${
                              isFav
                                ? 'text-primary'
                                : 'text-on-surface-variant hover:text-primary'
                            }`}
                          >
                            <span
                              className="material-symbols-outlined text-title-md"
                              style={isFav ? { fontVariationSettings: "'FILL' 1" } : undefined}
                              aria-hidden="true"
                            >
                              favorite
                            </span>
                          </button>
                        </div>

                        <div className="p-gutter-md">
                          <div className="flex items-center justify-between gap-gutter-xs">
                            <p className="font-label text-label-md uppercase text-on-surface-variant">
                              {p.category}
                            </p>
                            {p.reviews > 0 && (
                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                {p.rating.toFixed(1)} ★ ({p.reviews})
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openProductDetails(p.id)}
                            className="text-left block w-full"
                          >
                            <h3 className="font-headline text-headline-sm text-on-surface mt-0.5 hover:text-primary transition-colors">
                              {p.name}
                            </h3>
                          </button>
                          <div className="flex items-baseline gap-gutter-sm mt-gutter-xs">
                            <p className="font-mono text-mono-md text-primary tabular-nums">
                              {formatGHC(p.price)}
                            </p>
                            {p.originalPrice && (
                              <p className="font-mono text-mono-sm text-on-surface-variant line-through tabular-nums">
                                {formatGHC(p.originalPrice)}
                              </p>
                            )}
                          </div>
                          <p
                            className={`font-label text-label-md uppercase mt-gutter-xs ${
                              p.inStock ? 'text-primary' : 'text-error'
                            }`}
                          >
                            {p.inStock ? 'In Stock' : 'Waitlist Only'}
                          </p>
                          <p className="font-mono text-mono-sm text-on-surface-variant mt-gutter-xs truncate">
                            Sizes: {p.sizes.join(' · ')}
                          </p>
                        </div>
                      </div>

                      <div className="px-gutter-md pb-gutter-md pt-gutter-sm border-t border-outline-variant flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => openQuickView(p.id)}
                          className="flex-1 py-2 border border-outline-variant font-label text-label-md uppercase tracking-widest text-on-surface hover:border-primary transition-colors whitespace-nowrap"
                        >
                          Quick View
                        </button>
                        <button
                          type="button"
                          disabled={!p.inStock}
                          onClick={() => addToCart(p)}
                          className="flex-1 py-2 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-40 whitespace-nowrap"
                        >
                          {p.inStock ? 'Add to Bag' : 'Sold Out'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recently Viewed Strip */}
      {recentItems.length > 0 && (
        <section className="bg-surface-container-low py-section-md border-b border-outline-variant">
          <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
            <div className="flex items-center justify-between mb-gutter-lg">
              <h2 className="font-headline text-headline-md text-on-surface">Recently Viewed</h2>
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Your Private Edit
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-lg">
              {recentItems.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openProductDetails(p.id)}
                  className="text-left bg-surface border border-outline-variant p-gutter-sm hover:border-primary transition-colors"
                >
                  <div className="aspect-[3/4] bg-surface-container-low overflow-hidden mb-gutter-sm">
                    <AtelierImage
                      src={p.image}
                      alt={p.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <h3 className="font-headline text-title-md text-on-surface truncate">{p.name}</h3>
                  <p className="font-mono text-mono-sm text-primary tabular-nums">
                    {formatGHC(p.price)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
