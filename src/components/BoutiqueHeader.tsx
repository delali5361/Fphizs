import React, { useEffect, useRef, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { BrandLogo } from './BrandLogo';
import type { Category } from '../types/atelier';

interface BoutiqueHeaderProps {
  onOpenAccountWishlist?: () => void;
  onOpenAccountOrders?: () => void;
}

export const BoutiqueHeader: React.FC<BoutiqueHeaderProps> = ({
  onOpenAccountWishlist,
  onOpenAccountOrders,
}) => {
  const {
    view,
    navigate,
    catalogueDept,
    openCatalogueWithDept,
    searchQuery,
    setSearchQuery,
    wishlist,
    cart,
    openCartDrawer,
  } = useAtelier();

  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      inputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const totalCartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const navLinkClass = (active: boolean) =>
    `font-label text-label-lg uppercase whitespace-nowrap shrink-0 transition-colors duration-state-change ${
      active
        ? 'text-primary border-b border-primary pb-0.5'
        : 'text-on-surface hover:text-primary'
    }`;

  const handleDeptClick = (dept: Category) => {
    openCatalogueWithDept(dept);
    setMobileMenuOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view !== 'catalogue') {
      navigate('catalogue');
    }
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-outline-variant">
      <div className="max-w-[1440px] mx-auto px-gutter-sm sm:px-gutter-md lg:px-page-margin h-16 sm:h-20 flex items-center justify-between gap-gutter-xs sm:gap-gutter-md lg:gap-gutter-lg">
        {/* Left: Mobile Menu Toggle + Brand Logo */}
        <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="xl:hidden inline-flex items-center justify-center w-9 h-9 border border-outline-variant bg-surface text-on-surface hover:border-primary hover:text-primary shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigate('home');
            }}
            className="flex items-center gap-1.5 sm:gap-gutter-sm group focus-visible:outline-2 focus-visible:outline-primary min-w-0 text-left"
          >
            <BrandLogo size="sm" surface="light" />
            <span className="font-headline text-title-md sm:text-headline-sm tracking-wide text-on-surface uppercase truncate">
              Fphiz&apos;s Drip
            </span>
          </button>
        </div>

        {/* Desktop Primary Navigation */}
        <nav aria-label="Primary Navigation" className="hidden xl:flex items-center gap-gutter-lg">
          <button
            type="button"
            onClick={() => navigate('home')}
            className={navLinkClass(view === 'home')}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => openCatalogueWithDept('All')}
            className={navLinkClass(view === 'catalogue' && catalogueDept === 'All')}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleDeptClick('Apparel')}
            className={navLinkClass(
              (view === 'catalogue' && (catalogueDept === 'Apparel' || catalogueDept === 'Dresses')) ||
                view === 'product'
            )}
          >
            Apparel
          </button>
          <button
            type="button"
            onClick={() => handleDeptClick('Shoes')}
            className={navLinkClass(view === 'catalogue' && catalogueDept === 'Shoes')}
          >
            Shoes
          </button>
          <button
            type="button"
            onClick={() => handleDeptClick('Watches')}
            className={navLinkClass(view === 'catalogue' && catalogueDept === 'Watches')}
          >
            Watches
          </button>
          <button
            type="button"
            onClick={() => handleDeptClick('Bags')}
            className={navLinkClass(view === 'catalogue' && catalogueDept === 'Bags')}
          >
            Bags
          </button>
          <button
            type="button"
            onClick={() => handleDeptClick('Accessories')}
            className={navLinkClass(view === 'catalogue' && catalogueDept === 'Accessories')}
          >
            Accessories
          </button>
        </nav>

        {/* Utility Actions */}
        <div className="flex items-center gap-1 sm:gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search boutique"
            className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 bg-surface text-on-surface border border-transparent hover:border-outline-variant rounded-full transition-colors duration-state-change hover:text-primary"
          >
            <span className="material-symbols-outlined text-title-md sm:text-title-lg" aria-hidden="true">
              search
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAccountWishlist) onOpenAccountWishlist();
              else navigate('account');
            }}
            aria-label="Wishlist"
            className="hidden sm:inline-flex relative items-center justify-center w-10 h-10 bg-surface text-on-surface border border-transparent hover:border-outline-variant rounded-full transition-colors duration-state-change hover:text-primary"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              favorite
            </span>
            <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-5 h-5 px-1 bg-accent text-on-accent rounded-full font-mono text-mono-sm tabular-nums">
              {wishlist.length}
            </span>
          </button>

          <button
            type="button"
            onClick={openCartDrawer}
            aria-label="Shopping cart"
            className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 bg-surface text-on-surface border border-transparent hover:border-outline-variant rounded-full transition-colors duration-state-change hover:text-primary"
          >
            <span className="material-symbols-outlined text-title-md sm:text-title-lg" aria-hidden="true">
              shopping_bag
            </span>
            <span
              role="status"
              className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-4 sm:min-w-5 h-4 sm:h-5 px-1 bg-primary text-on-primary rounded-full font-mono text-mono-sm tabular-nums"
            >
              {totalCartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenAccountOrders) onOpenAccountOrders();
              else navigate('account');
            }}
            aria-label="Customer account"
            className={`hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors duration-state-change ${
              view === 'account'
                ? 'bg-primary-container text-primary border border-primary'
                : 'bg-surface text-on-surface border border-transparent hover:border-outline-variant hover:text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              person
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-outline-variant bg-surface-container-low">
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-[1440px] mx-auto px-gutter-sm sm:px-gutter-md lg:px-page-margin py-gutter-sm sm:py-gutter-md flex items-center gap-gutter-sm sm:gap-gutter-md"
          >
            <span className="material-symbols-outlined text-on-surface-variant shrink-0" aria-hidden="true">
              search
            </span>
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search outfits, streetwear, shoes, watches..."
              className="w-full min-w-0 bg-transparent border-0 focus:outline-none focus:ring-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant"
            />
            {searchQuery && (
              <button
                type="submit"
                className="px-3 py-1.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest whitespace-nowrap shrink-0"
              >
                Go
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="font-label text-label-md uppercase text-on-surface-variant hover:text-on-surface whitespace-nowrap shrink-0"
            >
              Close
            </button>
          </form>
        </div>
      )}

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-outline-variant bg-surface shadow-lg">
          <nav
            aria-label="Mobile Navigation"
            className="max-w-[1440px] mx-auto px-gutter-md py-gutter-md flex flex-col gap-gutter-xs"
          >
            <button
              type="button"
              onClick={() => {
                navigate('home');
                setMobileMenuOpen(false);
              }}
              className={`text-left px-3 py-2.5 font-label text-label-lg uppercase tracking-widest ${
                view === 'home'
                  ? 'bg-primary-container text-primary'
                  : 'text-on-surface hover:bg-surface-container-low'
              }`}
            >
              Home &amp; 3D Salon
            </button>
            <button
              type="button"
              onClick={() => {
                openCatalogueWithDept('All');
                setMobileMenuOpen(false);
              }}
              className={`text-left px-3 py-2.5 font-label text-label-lg uppercase tracking-widest ${
                view === 'catalogue' && catalogueDept === 'All'
                  ? 'bg-primary-container text-primary'
                  : 'text-on-surface hover:bg-surface-container-low'
              }`}
            >
              Shop All Pieces
            </button>

            <div className="grid grid-cols-2 gap-gutter-xs py-gutter-xs border-y border-outline-variant my-gutter-xs">
              {(['Apparel', 'Shoes', 'Watches', 'Bags', 'Accessories'] as Category[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleDeptClick(cat)}
                  className={`text-left px-3 py-2 border font-label text-label-md uppercase tracking-widest ${
                    view === 'catalogue' && catalogueDept === cat
                      ? 'border-primary bg-primary-container text-primary'
                      : 'border-outline-variant text-on-surface hover:border-primary'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (onOpenAccountWishlist) onOpenAccountWishlist();
                  else navigate('account');
                }}
                className="flex items-center justify-between px-3 py-2.5 border border-outline-variant font-label text-label-md uppercase text-on-surface"
              >
                <span>Wishlist</span>
                <span className="font-mono text-mono-sm text-primary">{wishlist.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (onOpenAccountOrders) onOpenAccountOrders();
                  else navigate('account');
                }}
                className="flex items-center justify-between px-3 py-2.5 border border-outline-variant font-label text-label-md uppercase text-on-surface"
              >
                <span>Account</span>
                <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
                  person
                </span>
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
