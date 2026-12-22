import React, { useEffect, useMemo, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from '../components/AtelierImage';
import { LoadingSpinner } from '../components/LoadingSpinner';
import type { OrderStatus } from '../types/atelier';

type AccountTab = 'orders' | 'wishlist' | 'profile';

interface CustomerAccountViewProps {
  initialTab?: AccountTab;
}

function getTrackingSteps(status: OrderStatus) {
  const stepIndex =
    status === 'Pending' ? 1 : status === 'Processing' ? 2 : status === 'Shipped' ? 3 : 4;

  return [
    {
      num: '01',
      title: 'Payment Verified',
      state: stepIndex >= 1 ? 'Complete' : 'Pending',
      done: stepIndex >= 1,
    },
    {
      num: '02',
      title: 'Atelier Inspection',
      state: stepIndex > 2 ? 'Complete' : stepIndex === 2 ? 'In Progress' : 'Pending',
      done: stepIndex >= 2,
    },
    {
      num: '03',
      title: 'Courier Dispatched',
      state: stepIndex > 3 ? 'Complete' : stepIndex === 3 ? 'In Progress' : 'Pending',
      done: stepIndex >= 3,
    },
    {
      num: '04',
      title: 'Delivered',
      state: stepIndex >= 4 ? 'Complete' : 'Pending',
      done: stepIndex >= 4,
    },
  ];
}

export const CustomerAccountView: React.FC<CustomerAccountViewProps> = ({
  initialTab = 'orders',
}) => {
  const {
    orders,
    wishlist,
    products,
    toggleWishlist,
    addToCart,
    profile,
    updateProfile,
    authUser,
    authReady,
    registerCustomer,
    loginCustomer,
    signOutCustomer,
    openProductDetails,
    navigate,
    showToast,
  } = useAtelier();

  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [nameInput, setNameInput] = useState(profile.name);
  const [emailInput, setEmailInput] = useState(profile.email);
  const [phoneInput, setPhoneInput] = useState(profile.phone);
  const [addrInput, setAddrInput] = useState(profile.address);

  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setNameInput(profile.name);
    setEmailInput(profile.email);
    setPhoneInput(profile.phone);
    setAddrInput(profile.address);
  }, [profile]);

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlist.includes(p.id)),
    [products, wishlist]
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Delivered'),
    [orders]
  );
  const pastOrders = useMemo(
    () => orders.filter((o) => o.status === 'Delivered'),
    [orders]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({
        ...profile,
        name: nameInput.trim() || profile.name,
        email: emailInput.trim() || profile.email,
        phone: phoneInput.trim() || profile.phone,
        address: addrInput.trim() || profile.address,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCustomerAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        await registerCustomer({
          name: authName.trim(),
          email: authEmail.trim(),
          password: authPassword,
        });
      } else {
        await loginCustomer({
          email: authEmail.trim(),
          password: authPassword,
        });
      }
      setAuthPassword('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setAuthError(msg);
      showToast(msg, 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutCustomer();
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="flex-1 bg-surface-container-low/75 py-gutter-xl md:py-section-md">
      <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
        {/* Client Identity Header */}
        <div className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg lg:p-gutter-xl mb-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-md md:gap-gutter-lg">
          <div>
            <span className="font-label text-label-md uppercase text-primary tracking-widest">
              Private Client Profile
            </span>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-gutter-xs">
              {profile.name ? `Welcome back, ${profile.name}` : 'Welcome to your client account'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {profile.email ? `${profile.email} · ${profile.tier}` : profile.tier}
            </p>
            {authReady && authUser ? (
              <div className="mt-gutter-sm">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-outline-variant font-label text-label-md uppercase text-on-surface-variant hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                >
                  {authBusy ? (
                    <LoadingSpinner size="sm" label="Signing out..." />
                  ) : (
                    <span>Signed in ({authUser.email}) · Sign Out</span>
                  )}
                </button>
              </div>
            ) : (
              <p className="mt-gutter-xs font-body text-body-sm text-on-surface-variant">
                Register with your name, email, and password below to save your shopping bag, wishlist, and order history.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-gutter-xs sm:gap-gutter-sm">
            {[
              { id: 'orders' as AccountTab, label: 'Orders & Tracking' },
              { id: 'wishlist' as AccountTab, label: `Wishlist (${wishlistProducts.length})` },
              { id: 'profile' as AccountTab, label: 'Delivery & Profile' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 sm:px-5 sm:py-2.5 font-label text-label-md uppercase tracking-widest transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface border border-outline-variant text-on-surface hover:border-primary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Name, Email & Password Registration / Sign In Card */}
        {!authUser && (
          <section className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg lg:p-gutter-xl mb-gutter-xl">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md mb-gutter-lg">
              <div>
                <span className="font-label text-label-md uppercase text-primary">
                  Client Access
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {authMode === 'register' ? 'Create Your Account' : 'Sign In to Your Account'}
                </h2>
              </div>
              <div className="flex border border-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError(null);
                  }}
                  className={`px-4 py-2 font-label text-label-md uppercase tracking-wider transition-colors ${
                    authMode === 'register'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`px-4 py-2 font-label text-label-md uppercase tracking-wider transition-colors ${
                    authMode === 'login'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-gutter-md px-4 py-3 border border-error bg-error/5 text-error font-body text-body-sm"
              >
                {authError}
              </div>
            )}

            <form
              onSubmit={handleCustomerAuthSubmit}
              className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-end"
            >
              {authMode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Full Name *
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Kwame Mensah"
                    className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              <div className={authMode === 'login' ? 'md:col-span-1' : ''}>
                <label
                  htmlFor="auth-email"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Email Address *
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 pr-16 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 font-label text-[11px] uppercase text-on-surface-variant hover:text-primary"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className={authMode === 'login' ? 'md:col-span-1' : 'md:col-span-3'}>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full md:w-auto px-8 py-3 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
                >
                  {authBusy ? (
                    <LoadingSpinner
                      size="sm"
                      tone="light"
                      label={authMode === 'register' ? 'Creating Account...' : 'Signing In...'}
                    />
                  ) : authMode === 'register' ? (
                    'Create Account & Sync Bag'
                  ) : (
                    'Sign In to Account'
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Tab 1: Orders & Live Tracking */}
        {tab === 'orders' && (
          <section className="flex flex-col gap-gutter-lg">
            {orders.length === 0 ? (
              <div className="bg-surface border border-outline-variant p-section-md text-center">
                <p className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
                  No orders yet
                </p>
                <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
                  Once you complete a purchase, live dispatch updates and order history will appear here.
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
              <>
            {activeOrders.map((order) => {
              const steps = getTrackingSteps(order.status);
              return (
                <article
                  key={order.id}
                  className="bg-surface border border-outline-variant p-gutter-lg lg:p-gutter-xl"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant mb-gutter-lg">
                    <div>
                      <span className="font-mono text-mono-sm text-primary uppercase">
                        Active Order · {order.id}
                      </span>
                      <h2 className="font-headline text-headline-md text-on-surface">
                        {order.itemsSummary}
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Placed {order.placedAt} · Paid via {order.paymentChannel}
                        {order.deliveryLocationName ? ` · Zone: ${order.deliveryLocationName}` : ''}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="font-mono text-headline-sm text-primary tabular-nums">
                        {formatGHC(order.total)}
                      </p>
                      <span className="inline-block font-label text-label-md uppercase text-primary mt-1">
                        {order.status === 'Shipped'
                          ? 'Out for Accra Courier'
                          : order.status}
                      </span>
                    </div>
                  </div>

                  {/* 4-Step Tracking Progress */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                    {steps.map((s) => (
                      <div
                        key={s.num}
                        className={`p-gutter-md border ${
                          s.done
                            ? 'bg-primary-container border-primary'
                            : 'bg-surface-container-low border-outline-variant'
                        }`}
                      >
                        <span
                          className={`font-mono text-mono-sm ${
                            s.done ? 'text-primary' : 'text-on-surface-variant'
                          }`}
                        >
                          {s.num} · {s.state}
                        </span>
                        <p
                          className={`font-title text-title-md ${
                            s.done ? 'text-on-surface' : 'text-on-surface-variant'
                          }`}
                        >
                          {s.title}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}

            {pastOrders.map((order) => (
              <article
                key={order.id}
                className="bg-surface border border-outline-variant p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
              >
                <div>
                  <span className="font-mono text-mono-sm text-on-surface-variant uppercase">
                    {order.id} · {order.placedAt}
                  </span>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    {order.itemsSummary}
                  </h3>
                </div>
                <div className="flex items-center gap-gutter-lg">
                  <span className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatGHC(order.total)}
                  </span>
                  <span className="font-label text-label-md uppercase text-primary">
                    {order.status}
                  </span>
                </div>
              </article>
            ))}
              </>
            )}
          </section>
        )}

        {/* Tab 2: Wishlist */}
        {tab === 'wishlist' && (
          <section>
            {wishlistProducts.length === 0 ? (
              <div className="bg-surface border border-outline-variant p-section-md text-center">
                <p className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
                  Your private wishlist is empty
                </p>
                <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
                  Save outfits, apparel, footwear, watches, and bags from the catalogue to curate your look.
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
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md lg:gap-gutter-xl">
                {wishlistProducts.map((p) => (
                  <article
                    key={p.id}
                    className="bg-surface border border-outline-variant flex flex-col justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => openProductDetails(p.id)}
                        className="block w-full aspect-[3/4] bg-surface-container-low overflow-hidden"
                      >
                        <AtelierImage
                          src={p.image}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="p-gutter-md">
                        <h3 className="font-headline text-headline-sm text-on-surface">{p.name}</h3>
                        <p className="font-mono text-mono-md text-primary tabular-nums mt-gutter-xs">
                          {formatGHC(p.price)}
                        </p>
                      </div>
                    </div>
                    <div className="p-gutter-md pt-0 flex flex-col gap-gutter-xs">
                      <button
                        type="button"
                        disabled={!p.inStock}
                        onClick={() => {
                          addToCart(p, { openDrawer: true });
                        }}
                        className="w-full py-2.5 bg-primary text-on-primary text-center font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container disabled:opacity-40"
                      >
                        {p.inStock ? 'Move to Bag' : 'Waitlist Only'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="w-full py-2 border border-outline-variant text-on-surface-variant font-label text-label-md uppercase tracking-widest hover:border-error hover:text-error"
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Delivery & Profile */}
        {tab === 'profile' && (
          <section className="bg-surface border border-outline-variant p-gutter-lg lg:p-gutter-xl max-w-2xl">
            <h2 className="font-headline text-headline-md text-on-surface mb-gutter-lg">
              Saved Delivery Information
            </h2>
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-gutter-md">
              <div>
                <label
                  htmlFor="prof-name"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Client Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div>
                  <label
                    htmlFor="prof-email"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    Email Address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prof-phone"
                    className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                  >
                    WhatsApp / MoMo Phone
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-mono text-mono-md focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="prof-addr"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                >
                  Primary Address
                </label>
                <input
                  id="prof-addr"
                  type="text"
                  value={addrInput}
                  onChange={(e) => setAddrInput(e.target.value)}
                  className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center justify-center px-6 py-3 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50"
                >
                  {savingProfile ? (
                    <LoadingSpinner size="sm" tone="light" label="Saving..." />
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </div>
  );
};
