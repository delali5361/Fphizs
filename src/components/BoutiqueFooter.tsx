import React from 'react';
import { useAtelier } from '../context/AtelierContext';
import { BrandLogo } from './BrandLogo';

export const BoutiqueFooter: React.FC = () => {
  const { navigate, openCatalogueWithDept } = useAtelier();

  return (
    <footer className="relative z-10 bg-on-surface text-surface py-section-md">
      <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-xl pb-gutter-xl border-b border-on-surface-variant">
          <div className="md:col-span-4 flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <BrandLogo size="md" surface="dark" />
              <span className="font-headline text-headline-sm uppercase tracking-wide text-surface">
                Fphiz&apos;s Drip
              </span>
            </div>
            <p className="font-body text-body-md text-surface-container-high max-w-sm">
              Modern fashion &amp; statement drip for men, women, and unisex styling. Curated apparel, footwear, watches, and leather goods with nationwide express delivery.
            </p>
            <a
              href="https://wa.me/233240004820"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-gutter-sm self-start px-5 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                chat
              </span>
              <span>WhatsApp Concierge</span>
            </a>
          </div>

          <div className="md:col-span-3 flex flex-col gap-gutter-sm">
            <h3 className="font-label text-label-lg uppercase text-accent mb-gutter-xs">Collections</h3>
            <button
              type="button"
              onClick={() => {
                navigate('home');
                window.setTimeout(() => {
                  document.getElementById('showroom')?.scrollIntoView({ behavior: 'smooth' });
                }, 80);
              }}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              3D Drip Salon
            </button>
            <button
              type="button"
              onClick={() => openCatalogueWithDept('Apparel')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Men&apos;s, Women&apos;s &amp; Unisex Apparel
            </button>
            <button
              type="button"
              onClick={() => openCatalogueWithDept('Shoes')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Footwear &amp; Sneakers
            </button>
            <button
              type="button"
              onClick={() => openCatalogueWithDept('Watches')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Luxury Timepieces
            </button>
            <button
              type="button"
              onClick={() => openCatalogueWithDept('Bags')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Bags &amp; Carry
            </button>
          </div>

          <div className="md:col-span-3 flex flex-col gap-gutter-sm">
            <h3 className="font-label text-label-lg uppercase text-accent mb-gutter-xs">Client Services</h3>
            <p className="font-body text-body-md text-surface-container-high">Secured Payments via Paystack</p>
            <p className="font-body text-body-md text-surface-container-high">+233 24 000 4820</p>
            <p className="font-body text-body-md text-surface-container-high">concierge@fphizsdrip.com</p>
            <p className="font-body text-body-md text-surface-container-high">Osu Oxford Street, Accra</p>
            <button
              type="button"
              onClick={() => navigate('account')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface underline underline-offset-4 mt-1"
            >
              Client Account &amp; Order Tracking
            </button>
          </div>

          <div className="md:col-span-2 flex flex-col gap-gutter-sm">
            <h3 className="font-label text-label-lg uppercase text-accent mb-gutter-xs">Boutique</h3>
            <button
              type="button"
              onClick={() => navigate('catalogue')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Full Catalogue
            </button>
            <button
              type="button"
              onClick={() => navigate('checkout')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Paystack Checkout
            </button>
            <button
              type="button"
              onClick={() => navigate('account')}
              className="text-left font-body text-body-md text-surface-container-high hover:text-surface transition-colors"
            >
              Saved Wishlist
            </button>
          </div>
        </div>

        <div className="pt-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md text-surface-container-high">
          <p className="font-body text-body-sm">© 2026 Fphiz&apos;s Drip. All rights reserved.</p>
          <p className="font-mono text-mono-sm">Privacy · Terms · Returns Policy</p>
        </div>
      </div>
    </footer>
  );
};
