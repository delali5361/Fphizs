import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from '../components/AtelierImage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProductViewer3D } from '../components/three/ProductViewer3D';

export const ProductDetailsView: React.FC = () => {
  const {
    products,
    productsLoading,
    selectedProductId,
    openProductDetails,
    openCatalogueWithDept,
    navigate,
    addToCart,
    wishlist,
    toggleWishlist,
    showToast,
  } = useAtelier();

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0] ?? null,
    [products, selectedProductId]
  );

  const gallery = useMemo(() => {
    if (!product) return [];
    return product.gallery && product.gallery.length > 0 ? product.gallery : [product.image];
  }, [product]);

  const [viewerMode, setViewerMode] = useState<'photo' | '3d'>('photo');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState(
    product?.sizes[1] || product?.sizes[0] || 'S'
  );
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setSelectedColorIdx(0);
    setSelectedSize(product.sizes[1] || product.sizes[0] || 'S');
    setQty(1);
    setViewerMode('photo');
  }, [product]);

  const relatedProducts = useMemo(
    () => (product ? products.filter((p) => p.id !== product.id).slice(0, 4) : []),
    [products, product]
  );

  if (productsLoading && !product) {
    return (
      <section className="flex-1 bg-surface py-section-md">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
          <LoadingSpinner fullPanel label="Loading piece details..." />
        </div>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="flex-1 bg-surface py-section-md">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin text-center">
          <div className="max-w-lg mx-auto bg-surface-container-low border border-outline-variant p-gutter-xl">
            <h1 className="font-headline text-headline-md text-on-surface mb-gutter-xs">
              No piece selected
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mb-gutter-lg">
              Return to the shop catalogue once pieces are published to inspect sizing, imagery, and 3D previews.
            </p>
            <button
              type="button"
              onClick={() => navigate('catalogue')}
              className="px-6 py-3 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors"
            >
              Back to Catalogue
            </button>
          </div>
        </div>
      </section>
    );
  }

  const selectedColor = product.colors[selectedColorIdx] || {
    name: 'Emerald Green',
    hex: '#046A38',
  };
  const isWishlisted = wishlist.includes(product.id);

  const handleAddToBag = (openDrawer = true) => {
    addToCart(product, {
      variant: `${selectedSize} · ${selectedColor.name}`,
      qty,
      openDrawer,
    });
  };

  const handleBuyNow = () => {
    addToCart(product, {
      variant: `${selectedSize} · ${selectedColor.name}`,
      qty,
      openDrawer: false,
    });
    navigate('checkout');
  };

  return (
    <div>
      {/* Breadcrumb Bar */}
      <div className="bg-surface-container-low/75 border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin py-gutter-sm sm:py-gutter-md flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-gutter-xs font-label text-label-md uppercase text-on-surface-variant overflow-x-auto whitespace-nowrap min-w-0"
          >
            <button
              type="button"
              onClick={() => navigate('home')}
              className="hover:text-primary"
            >
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => openCatalogueWithDept(product.category)}
              className="hover:text-primary"
            >
              {product.category}
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-primary truncate">{product.name}</span>
          </nav>

          <button
            type="button"
            onClick={() => navigate('catalogue')}
            className="font-label text-label-md uppercase text-on-surface-variant hover:text-primary flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span className="hidden sm:inline">Back to Catalogue</span>
            <span className="sm:hidden">Shop</span>
          </button>
        </div>
      </div>

      {/* Main Product Showcase (Gallery / 3D Viewer + Details) */}
      <section className="bg-transparent py-gutter-xl md:py-section-md border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Multi-Image Gallery & Interactive 3D Garment Viewer (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-md min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-xs sm:gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setViewerMode('photo')}
                  className={`px-3 sm:px-4 py-2 font-label text-label-md uppercase tracking-widest transition-colors whitespace-nowrap shrink-0 ${
                    viewerMode === 'photo'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface border border-outline-variant hover:border-primary'
                  }`}
                >
                  Editorial Gallery
                </button>
                <button
                  type="button"
                  onClick={() => setViewerMode('3d')}
                  className={`inline-flex items-center gap-gutter-xs px-3 sm:px-4 py-2 font-label text-label-md uppercase tracking-widest transition-colors whitespace-nowrap shrink-0 ${
                    viewerMode === '3d'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface border border-outline-variant hover:border-primary'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-title-md ${
                      viewerMode === '3d' ? 'text-on-primary' : 'text-primary'
                    }`}
                    aria-hidden="true"
                  >
                    360
                  </span>
                  <span>3D Garment View</span>
                </button>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                SKU {product.sku}
              </span>
            </div>

            {viewerMode === 'photo' ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
                <div className="sm:col-span-2 flex sm:flex-col gap-gutter-sm overflow-x-auto pb-1 sm:pb-0 order-2 sm:order-1">
                  {gallery.map((imgUrl, idx) => (
                    <button
                      key={`${product.id}-thumb-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`w-16 sm:w-full shrink-0 aspect-[3/4] bg-surface-container-low overflow-hidden transition-colors ${
                        activeImageIdx === idx
                          ? 'border-2 border-primary'
                          : 'border border-outline-variant hover:border-primary'
                      }`}
                    >
                      <AtelierImage
                        src={imgUrl}
                        alt={`${product.name} view ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>

                <div className="sm:col-span-10 aspect-[3/4] bg-surface-container-low border border-outline-variant overflow-hidden order-1 sm:order-2">
                  <AtelierImage
                    src={gallery[activeImageIdx] || product.image}
                    alt={product.name}
                    className="w-full h-full object-cover transition-transform duration-garment-hover ease-garment-hover hover:scale-105"
                  />
                </div>
              </div>
            ) : (
              <ProductViewer3D product={product} selectedColorHex={selectedColor.hex} />
            )}
          </div>

          {/* Right: Product Details & Purchase Controls (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <div className="border-b border-outline-variant pb-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-sm mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-primary tracking-widest">
                  Fphiz&apos;s Drip · {product.tag}
                </span>
                <a
                  href="#reviews"
                  className="font-mono text-mono-sm text-on-surface-variant hover:text-primary tabular-nums"
                >
                  {product.reviews > 0
                    ? `${product.rating.toFixed(1)} ★ (${product.reviews} Reviews)`
                    : 'No Reviews Yet'}
                </a>
              </div>

              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mb-gutter-sm">
                {product.name}
              </h1>

              <div className="flex items-baseline gap-gutter-md mb-gutter-sm">
                <p className="font-mono text-headline-md text-primary tabular-nums">
                  {formatGHC(product.price)}
                </p>
                <span
                  className={`font-label text-label-md uppercase ${
                    product.inStock ? 'text-primary' : 'text-error'
                  }`}
                >
                  {product.inStock
                    ? `In Stock · ${product.stock} Pieces Left`
                    : 'Waitlist Only'}
                </span>
              </div>

              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                {product.fullDesc}
              </p>
            </div>

            {/* Color Selector */}
            <div>
              <div className="flex items-center justify-between mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  Colour
                </span>
                <span className="font-body text-body-sm text-on-surface">{selectedColor.name}</span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                {product.colors.map((c, idx) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedColorIdx(idx)}
                    aria-label={c.name}
                    style={{ backgroundColor: c.hex }}
                    className={`w-9 h-9 rounded-full border border-outline-variant transition-all ${
                      selectedColorIdx === idx
                        ? 'ring-2 ring-offset-2 ring-primary'
                        : 'hover:ring-2 hover:ring-offset-2 hover:ring-primary'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Size Selector */}
            <div>
              <div className="flex items-center justify-between mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-on-surface-variant">
                  {product.category === 'Shoes'
                    ? 'Select Shoe Size (EU)'
                    : product.category === 'Watches'
                    ? 'Select Case Size'
                    : 'Select Size'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const msg =
                      product.category === 'Shoes'
                        ? 'Shoe Fit Guide: True to European sizing (EU 36–46) · Men, women & unisex fit'
                        : product.category === 'Watches'
                        ? 'Watch Case Guide: 34–38mm classic profile · 40–44mm bold statement case'
                        : product.category === 'Bags'
                        ? 'Dimensions Guide: Structured leather silhouettes with detachable shoulder strap'
                        : product.category === 'Accessories'
                        ? 'Dimensions Guide: Hand-rolled silk scarves, belts & adjustable vermeil cuffs'
                        : 'Apparel Size Guide: XS to XXL unisex & tailored proportions · Custom tailoring available';
                    showToast(msg);
                  }}
                  className="font-label text-label-md uppercase text-primary hover:underline"
                >
                  Size &amp; Fit Guide
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-gutter-xs">
                {product.sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`py-2.5 border font-mono text-mono-sm transition-colors ${
                      selectedSize === sz
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline-variant text-on-surface hover:border-primary'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity & Primary Actions */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-stretch gap-gutter-sm">
                <div className="flex items-center border border-outline-variant bg-surface">
                  <button
                    type="button"
                    onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                    aria-label="Decrease quantity"
                    className="px-3.5 py-3 text-on-surface hover:bg-surface-container-low"
                  >
                    -
                  </button>
                  <span className="px-4 font-mono text-mono-md tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((prev) => prev + 1)}
                    aria-label="Increase quantity"
                    className="px-3.5 py-3 text-on-surface hover:bg-surface-container-low"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!product.inStock}
                  onClick={() => handleAddToBag(true)}
                  className="flex-1 py-3.5 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-40"
                >
                  {product.inStock ? 'Add to Bag' : 'Waitlist Only'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  disabled={!product.inStock}
                  onClick={handleBuyNow}
                  className="py-3 bg-surface border border-on-surface text-on-surface font-label text-label-md uppercase tracking-widest hover:bg-surface-container-low transition-colors disabled:opacity-40"
                >
                  Buy Now
                </button>
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  className="inline-flex items-center justify-center gap-gutter-xs py-3 bg-surface border border-outline-variant text-on-surface font-label text-label-md uppercase tracking-widest hover:border-primary transition-colors"
                >
                  <span
                    className="material-symbols-outlined text-title-md text-primary"
                    style={isWishlisted ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    favorite
                  </span>
                  <span>{isWishlisted ? 'Wishlisted' : 'Wishlist'}</span>
                </button>
              </div>

              <a
                href={`https://wa.me/233240004820?text=${encodeURIComponent(
                  `Hello Fphiz's Drip, I would like assistance with ${product.name} (${product.sku}).`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-gutter-sm py-3 bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-md uppercase tracking-widest hover:border-primary transition-colors"
              >
                <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
                  chat
                </span>
                <span>WhatsApp Shopping Enquiry</span>
              </a>
            </div>

            {/* Editorial Specifications Accordion */}
            <div className="border-t border-outline-variant divide-y divide-outline-variant">
              <details open className="py-gutter-md">
                <summary className="flex items-center justify-between cursor-pointer font-label text-label-lg uppercase text-on-surface">
                  <span>Composition &amp; Craftsmanship</span>
                  <span className="material-symbols-outlined text-title-md text-on-surface-variant" aria-hidden="true">
                    expand_more
                  </span>
                </summary>
                <p className="font-body text-body-md text-on-surface-variant mt-gutter-sm">
                  {product.craftsmanship}
                </p>
              </details>
              <details className="py-gutter-md">
                <summary className="flex items-center justify-between cursor-pointer font-label text-label-lg uppercase text-on-surface">
                  <span>Delivery &amp; Payment</span>
                  <span className="material-symbols-outlined text-title-md text-on-surface-variant" aria-hidden="true">
                    expand_more
                  </span>
                </summary>
                <p className="font-body text-body-md text-on-surface-variant mt-gutter-sm">
                  Delivery fees are calculated at checkout based on your selected delivery location. All payments are securely processed and verified exclusively via Paystack.
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>

      {/* Client Reviews Section */}
      <section id="reviews" className="bg-surface-container-low py-section-md border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-gutter-xl">
            <div>
              <span className="font-label text-label-md uppercase text-primary tracking-widest">
                Client Impressions
              </span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-gutter-xs">
                Verified Reviews
              </h2>
            </div>
            <div className="flex items-baseline gap-gutter-sm">
              {product.reviews > 0 ? (
                <>
                  <span className="font-headline text-display-md text-on-surface tabular-nums">
                    {product.rating.toFixed(1)}
                  </span>
                  <span className="font-body text-body-md text-on-surface-variant">
                    / 5.0 from {product.reviews} {product.reviews === 1 ? 'client' : 'clients'}
                  </span>
                </>
              ) : (
                <span className="font-body text-body-md text-on-surface-variant">
                  0 client reviews yet
                </span>
              )}
            </div>
          </div>

          <div className="bg-surface border border-outline-variant p-gutter-lg text-center">
            <p className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
              No reviews yet for this piece
            </p>
            <p className="font-body text-body-md text-on-surface-variant">
              Verified client impressions will appear here after completed orders.
            </p>
          </div>
        </div>
      </section>

      {/* Related Products */}
      <section className="bg-surface py-section-md border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
          <div className="flex items-end justify-between mb-gutter-xl">
            <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Complete the Silhouette
            </h2>
            <button
              type="button"
              onClick={() => navigate('catalogue')}
              className="font-label text-label-lg uppercase text-primary border-b border-primary pb-0.5 whitespace-nowrap shrink-0"
            >
              Shop All
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md lg:gap-gutter-xl">
            {relatedProducts.map((rel) => (
              <article
                key={rel.id}
                className="group bg-surface border border-outline-variant flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => openProductDetails(rel.id)}
                    className="block w-full aspect-[3/4] bg-surface-container-low overflow-hidden"
                  >
                    <AtelierImage
                      src={rel.image}
                      alt={rel.name}
                      className="w-full h-full object-cover transition-transform duration-garment-hover group-hover:scale-105"
                    />
                  </button>
                  <div className="p-gutter-md">
                    <p className="font-label text-label-md uppercase text-on-surface-variant">
                      {rel.category}
                    </p>
                    <button
                      type="button"
                      onClick={() => openProductDetails(rel.id)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-headline text-headline-sm text-on-surface hover:text-primary transition-colors">
                        {rel.name}
                      </h3>
                    </button>
                    <p className="font-mono text-mono-md text-primary tabular-nums mt-gutter-xs">
                      {formatGHC(rel.price)}
                    </p>
                  </div>
                </div>
                <div className="px-gutter-md pb-gutter-md">
                  <button
                    type="button"
                    disabled={!rel.inStock}
                    onClick={() => addToCart(rel)}
                    className="w-full py-2 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container disabled:opacity-40"
                  >
                    {rel.inStock ? 'Add to Bag' : 'Waitlist'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
