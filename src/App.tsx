import React, { useState } from 'react';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { BoutiqueHeader } from './components/BoutiqueHeader';
import { BoutiqueFooter } from './components/BoutiqueFooter';
import { QuickViewModal } from './components/QuickViewModal';
import { CartDrawer } from './components/CartDrawer';
import { ToastBanner } from './components/ToastBanner';
import { BrandWatermark } from './components/BrandWatermark';
import { HomeView } from './views/HomeView';
import { CatalogueView } from './views/CatalogueView';
import { ProductDetailsView } from './views/ProductDetailsView';
import { CheckoutView } from './views/CheckoutView';
import { CustomerAccountView } from './views/CustomerAccountView';
import { AdminGateView } from './views/AdminGateView';

function AtelierShell() {
  const { view, navigate } = useAtelier();
  const [accountTab, setAccountTab] = useState<'orders' | 'wishlist' | 'profile'>('orders');

  const handleOpenWishlist = () => {
    setAccountTab('wishlist');
    navigate('account');
  };

  const handleOpenOrders = () => {
    setAccountTab('orders');
    navigate('account');
  };

  if (view === 'checkout') {
    return (
      <>
        <CheckoutView />
        <ToastBanner />
      </>
    );
  }

  if (view === 'admin') {
    return (
      <>
        <AdminGateView />
        <ToastBanner />
      </>
    );
  }

  return (
    <div id="top" className="relative min-h-screen flex flex-col bg-surface text-on-surface overflow-x-clip">
      <BrandWatermark />

      <BoutiqueHeader
        onOpenAccountWishlist={handleOpenWishlist}
        onOpenAccountOrders={handleOpenOrders}
      />

      <main className="relative z-10 flex-1 flex flex-col">
        {view === 'home' && <HomeView />}
        {view === 'catalogue' && <CatalogueView />}
        {view === 'product' && <ProductDetailsView />}
        {view === 'account' && (
          <CustomerAccountView key={accountTab} initialTab={accountTab} />
        )}
      </main>

      <BoutiqueFooter />
      <QuickViewModal />
      <CartDrawer />
      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <AtelierProvider>
      <AtelierShell />
    </AtelierProvider>
  );
}
