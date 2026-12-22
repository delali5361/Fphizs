import React, { useEffect, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from './AtelierImage';

export const QuickViewModal: React.FC = () => {
  const {
    products,
    quickViewProductId,
    closeQuickView,
    addToCart,
    openProductDetails,
  } = useAtelier();

  const product =
    quickViewProductId !== null
      ? products.find((p) => p.id === quickViewProductId) ?? null
      : null;

  const [selectedSize, setSelectedSize] = useState('S');
  const [selectedColor, setSelectedColor] = useState('');

  useEffect(() => {
    if (product) {
      setSelectedSize(product.sizes[1] || product.sizes[0] || 'One Size');
      setSelectedColor(product.colors[0]?.name || '');
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeQuickView();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, closeQuickView]);

  if (!product) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qv-title"
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-on-surface/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeQuickView();
      }}
    >
      <div
        className="min-h-full flex items-center justify-center p-gutter-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeQuickView();
        }}
      >
      <div className="bg-surface text-on-surface border border-outline-variant max-w-2xl w-full shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <div className="aspect-[3/4] bg-surface-container-low">
          <AtelierImage
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div>
            <div className="flex items-start justify-between gap-gutter-sm mb-gutter-sm">
              <span className="font-label text-label-md uppercase text-primary">
                {product.category}
              </span>
              <button
                type="button"
                onClick={closeQuickView}
                aria-label="Close quick view"
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <h2 id="qv-title" className="font-headline text-headline-md text-on-surface mb-gutter-xs">
              {product.name}
            </h2>
            <p className="font-mono text-title-lg text-primary tabular-nums mb-gutter-xs">
              {formatGHC(product.price)}
            </p>
            <p className="font-label text-label-md uppercase text-on-surface-variant mb-gutter-md">
              {product.inStock ? 'In Stock · Ready to Ship' : 'Atelier Waitlist Only'}
            </p>
            <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
              {product.fullDesc}
            </p>

            <div className="mb-gutter-md">
              <span className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs">
                Select Size
              </span>
              <div className="flex flex-wrap gap-gutter-xs">
                {product.sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`px-3 py-1.5 border font-mono text-mono-sm transition-colors ${
                      selectedSize === sz
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline-variant hover:border-primary'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {product.colors.length > 0 && (
              <div className="mb-gutter-md">
                <span className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs">
                  Colour · <span className="text-on-surface">{selectedColor || product.colors[0]?.name}</span>
                </span>
                <div className="flex flex-wrap gap-gutter-xs">
                  {product.colors.map((c) => {
                    const active = (selectedColor || product.colors[0]?.name) === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedColor(c.name)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 border font-body text-body-sm transition-colors ${
                          active
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-outline-variant hover:border-primary'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-outline-variant inline-block"
                          style={{ backgroundColor: c.hex }}
                          aria-hidden="true"
                        />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <button
              type="button"
              disabled={!product.inStock}
              onClick={() => {
                addToCart(product, {
                  variant: `${selectedSize} · ${selectedColor || product.colors[0]?.name || product.category}`,
                  openDrawer: true,
                });
                closeQuickView();
              }}
              className="w-full py-3 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-40"
            >
              {product.inStock ? 'Add to Bag' : 'Waitlist Only'}
            </button>
            <button
              type="button"
              onClick={() => openProductDetails(product.id)}
              className="w-full py-2.5 border border-on-surface text-center font-label text-label-md uppercase tracking-widest text-on-surface hover:bg-surface-container-low transition-colors"
            >
              Full Details &amp; 3D View
            </button>
            <a
              href={`https://wa.me/233240004820?text=${encodeURIComponent(
                `Hello Fphiz's Drip, I would like assistance with ${product.name}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 border border-outline-variant text-center font-label text-label-md uppercase tracking-widest text-on-surface hover:border-primary transition-colors"
            >
              Enquire via WhatsApp
            </a>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
