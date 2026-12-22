import React, { useEffect } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from './AtelierImage';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    closeCartDrawer,
    updateCartQty,
    removeCartItem,
    clearCart,
    navigate,
  } = useAtelier();

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCartDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartOpen, closeCartDrawer]);

  if (!cartOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-on-surface/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCartDrawer();
      }}
    >
      <div className="bg-surface text-on-surface border-l border-outline-variant h-full w-full max-w-md flex flex-col justify-between shadow-2xl">
        <div className="flex-1 overflow-y-auto">
          <header className="flex items-center justify-between p-gutter-lg border-b border-outline-variant sticky top-0 bg-surface z-10">
            <h2 id="cart-drawer-title" className="font-headline text-headline-sm text-on-surface">
              Shopping Bag
            </h2>
            <div className="flex items-center gap-gutter-sm">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="font-label text-label-md uppercase text-on-surface-variant hover:text-error"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={closeCartDrawer}
                aria-label="Close shopping bag"
                className="p-1 text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
          </header>

          <div className="p-gutter-lg flex flex-col gap-gutter-md">
            {cart.length === 0 ? (
              <div className="py-section-md text-center">
                <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
                  Your shopping bag is currently empty.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('catalogue')}
                  className="px-6 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest"
                >
                  Explore Catalogue
                </button>
              </div>
            ) : (
              cart.map((item, idx) => (
                <div
                  key={`${item.productId}-${item.variant}`}
                  className="flex gap-gutter-md pb-gutter-md border-b border-outline-variant"
                >
                  <AtelierImage
                    src={item.image}
                    alt={item.name}
                    className="w-16 h-20 object-cover bg-surface-container-low shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-headline text-title-md text-on-surface truncate">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeCartItem(idx)}
                        aria-label={`Remove ${item.name}`}
                        className="text-on-surface-variant hover:text-error text-body-sm"
                      >
                        <span className="material-symbols-outlined text-title-md">close</span>
                      </button>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">{item.variant}</p>
                    <div className="flex items-center justify-between mt-gutter-xs">
                      <div className="flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => updateCartQty(idx, -1)}
                          aria-label="Decrease quantity"
                          className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary"
                        >
                          -
                        </button>
                        <span className="font-mono text-mono-sm tabular-nums">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(idx, 1)}
                          aria-label="Increase quantity"
                          className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-mono text-mono-sm text-primary tabular-nums">
                        {formatGHC(item.price * item.qty)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <footer className="p-gutter-lg border-t border-outline-variant bg-surface-container-low">
          <div className="flex items-center justify-between mb-gutter-xs">
            <span className="font-body text-body-md text-on-surface-variant">Subtotal</span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              {formatGHC(subtotal)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-gutter-sm mb-gutter-md">
            <span className="font-body text-body-sm text-on-surface-variant">
              Delivery Fee
            </span>
            <span className="font-body text-body-sm text-primary text-right">
              Calculated by location at checkout
            </span>
          </div>
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => navigate('checkout')}
            className="w-full py-3.5 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-40"
          >
            Proceed to Checkout
          </button>
        </footer>
      </div>
    </div>
  );
};
