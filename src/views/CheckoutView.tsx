import React, { useEffect, useMemo, useState } from 'react';
import PaystackPop from '@paystack/inline-js';
import { useAtelier } from '../context/AtelierContext';
import { formatGHC } from '../data/catalogue';
import { AtelierImage } from '../components/AtelierImage';
import { BrandLogo } from '../components/BrandLogo';
import { BrandWatermark } from '../components/BrandWatermark';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PaystackCheckoutModal } from '../components/PaystackCheckoutModal';
import { matchDeliveryLocation } from '../lib/deliveryMatch';
import type { Order } from '../types/atelier';

export const CheckoutView: React.FC = () => {
  const {
    cart,
    updateCartQty,
    profile,
    deliveryLocations,
    deliveryLocationsLoading,
    refreshDeliveryLocations,
    gatewayConfig,
    pendingCheckoutRef,
    clearPendingCheckoutRef,
    initializeCheckout,
    verifyCheckoutReference,
    navigate,
    showToast,
  } = useAtelier();

  const [custName, setCustName] = useState(profile.name);
  const [custPhone, setCustPhone] = useState(profile.phone);
  const [custEmail, setCustEmail] = useState(profile.email);
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [custAddress, setCustAddress] = useState(profile.address);
  const [custNotes, setCustNotes] = useState('');

  const [isVerifying, setIsVerifying] = useState(false);
  const [modalVerifying, setModalVerifying] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [paystackModalTx, setPaystackModalTx] = useState<{
    amount: number;
    reference: string;
    orderCode: string;
    customerEmail: string;
    customerName: string;
    customerPhone: string;
  } | null>(null);

  useEffect(() => {
    void refreshDeliveryLocations();
  }, [refreshDeliveryLocations]);

  useEffect(() => {
    setCustName((prev) => prev || profile.name);
    setCustPhone((prev) => prev || profile.phone);
    setCustEmail((prev) => prev || profile.email);
    setCustAddress((prev) => prev || profile.address);
  }, [profile]);

  const locationMatch = useMemo(
    () => matchDeliveryLocation(deliveryLocation, custAddress, deliveryLocations),
    [deliveryLocation, custAddress, deliveryLocations]
  );

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const delivery = cart.length === 0 || !deliveryLocation.trim() ? 0 : locationMatch.fee;
  const total = subtotal + delivery;

  useEffect(() => {
    if (!pendingCheckoutRef) return;
    let cancelled = false;
    setIsVerifying(true);
    setCheckoutError(null);

    verifyCheckoutReference(pendingCheckoutRef)
      .then((res) => {
        if (cancelled) return;
        setConfirmedOrder(res.order);
        clearPendingCheckoutRef();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to verify Paystack transaction.';
        setCheckoutError(msg);
        showToast(msg, 'error');
        clearPendingCheckoutRef();
      })
      .finally(() => {
        if (!cancelled) setIsVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingCheckoutRef, verifyCheckoutReference, clearPendingCheckoutRef, showToast]);

  const handleVerifyAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (cart.length === 0) {
      showToast('Your shopping bag is empty', 'error');
      return;
    }
    if (!deliveryLocation.trim()) {
      showToast('Please enter your delivery location before proceeding', 'error');
      return;
    }
    if (!custName.trim() || !custEmail.trim() || !custPhone.trim() || !custAddress.trim()) {
      showToast('Please complete your name, phone, email, and street address', 'error');
      return;
    }

    setIsVerifying(true);
    try {
      const initResult = await initializeCheckout({
        customerName: custName.trim(),
        customerEmail: custEmail.trim(),
        customerPhone: custPhone.trim(),
        deliveryLocation: deliveryLocation.trim(),
        deliveryAddress: custAddress.trim(),
        deliveryNotes: custNotes.trim(),
      });

      if (initResult.mode === 'live' && initResult.accessCode) {
        const popup = new PaystackPop();
        popup.resumeTransaction(initResult.accessCode, {
          onLoad: () => {
            setIsVerifying(false);
          },
          onSuccess: (trx) => {
            const ref = trx.reference || initResult.payment.reference;
            setIsVerifying(true);
            void verifyCheckoutReference(ref)
              .then((verified) => {
                setConfirmedOrder(verified.order);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              })
              .catch((err: unknown) => {
                const msg =
                  err instanceof Error ? err.message : 'Unable to verify Paystack payment.';
                setCheckoutError(msg);
                showToast(msg, 'error');
              })
              .finally(() => {
                setIsVerifying(false);
              });
          },
          onCancel: () => {
            setIsVerifying(false);
            showToast('Paystack payment was cancelled', 'info');
          },
          onError: (err) => {
            setIsVerifying(false);
            const msg = err?.message || 'Unable to open Paystack modal.';
            setCheckoutError(msg);
            showToast(msg, 'error');
          },
        });
        return;
      }

      setIsVerifying(false);
      setPaystackModalTx({
        amount: initResult.order.total,
        reference: initResult.payment.reference,
        orderCode: initResult.order.id,
        customerEmail: initResult.order.customerEmail,
        customerName: initResult.order.customerName,
        customerPhone: custPhone.trim(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout verification failed.';
      setCheckoutError(msg);
      showToast(msg, 'error');
      setIsVerifying(false);
    }
  };

  const handleConfirmPreviewModal = async () => {
    if (!paystackModalTx) return;
    setModalVerifying(true);
    setCheckoutError(null);
    try {
      const verified = await verifyCheckoutReference(paystackModalTx.reference);
      setPaystackModalTx(null);
      setConfirmedOrder(verified.order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to confirm Paystack payment.';
      setCheckoutError(msg);
      showToast(msg, 'error');
    } finally {
      setModalVerifying(false);
    }
  };

  const handleCancelPreviewModal = () => {
    setPaystackModalTx(null);
    showToast('Paystack payment cancelled', 'info');
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-surface-container-low overflow-x-clip">
      <BrandWatermark />

      {/* Focused Task-Flow Header */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-gutter-sm sm:px-gutter-md lg:px-page-margin h-16 sm:h-20 flex items-center justify-between gap-gutter-xs sm:gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('catalogue')}
            className="inline-flex items-center gap-1 font-label text-label-md uppercase text-on-surface-variant hover:text-primary whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span className="hidden sm:inline">Continue Shopping</span>
            <span className="sm:hidden">Shop</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-1.5 sm:gap-gutter-sm min-w-0"
          >
            <BrandLogo size="sm" surface="light" />
            <span className="font-headline text-title-md sm:text-headline-sm uppercase tracking-wide text-on-surface truncate">
              Fphiz&apos;s Drip
            </span>
          </button>

          <div className="flex items-center gap-gutter-xs text-primary whitespace-nowrap shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              lock
            </span>
            <span className="font-label text-label-md uppercase hidden sm:inline">
              Secured by Paystack
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 bg-transparent py-gutter-xl md:py-section-md">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
          {pendingCheckoutRef && isVerifying && !confirmedOrder ? (
            <div className="max-w-xl mx-auto">
              <LoadingSpinner
                fullPanel
                size="lg"
                label="Confirming your Paystack payment..."
              />
            </div>
          ) : confirmedOrder ? (
            /* Order Confirmation View */
            <div className="max-w-2xl mx-auto bg-surface border border-outline-variant p-gutter-md sm:p-gutter-xl text-center">
              <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center mx-auto mb-gutter-md">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  check_circle
                </span>
              </div>
              <span className="font-label text-label-md uppercase text-primary tracking-widest">
                Payment Verified via Paystack
              </span>
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-gutter-xs mb-gutter-sm">
                Thank You, {confirmedOrder.customerName.split(' ')[0]}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mb-gutter-lg">
                Your order{' '}
                <span className="font-mono text-on-surface">{confirmedOrder.id}</span> is confirmed and has entered preparation at Fphiz&apos;s Drip for delivery to{' '}
                {confirmedOrder.deliveryAddress}. An SMS confirmation has been queued via Arkesel to{' '}
                <span className="font-mono text-on-surface">{custPhone || profile.phone}</span>.
              </p>

              <div className="bg-surface-container-low border border-outline-variant p-gutter-md sm:p-gutter-lg text-left mb-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Order Status
                  </span>
                  <span className="font-label text-label-md uppercase text-primary">
                    Confirmed · {confirmedOrder.status}
                  </span>
                </div>
                {confirmedOrder.deliveryLocationName && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span className="font-label text-label-md uppercase text-on-surface-variant">
                      Delivery Zone
                    </span>
                    <span className="font-body text-body-md text-on-surface">
                      {confirmedOrder.deliveryLocationName} (
                      {confirmedOrder.deliveryFee === 0
                        ? 'Complimentary'
                        : formatGHC(confirmedOrder.deliveryFee ?? 0)}
                      )
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Paystack Reference
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface break-all">
                    {confirmedOrder.paymentRef}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Total Paid
                  </span>
                  <span className="font-mono text-mono-md text-primary tabular-nums">
                    {formatGHC(confirmedOrder.total)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-md uppercase text-on-surface-variant">
                    Estimated Arrival
                  </span>
                  <span className="font-mono text-mono-md text-on-surface">
                    {confirmedOrder.estimatedArrival}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-gutter-md">
                <button
                  type="button"
                  onClick={() => navigate('account')}
                  className="px-8 py-3.5 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className="px-8 py-3.5 border border-on-surface text-on-surface font-label text-label-lg uppercase tracking-widest hover:bg-surface-container-low transition-colors"
                >
                  Return to Boutique
                </button>
              </div>
            </div>
          ) : (
            /* Checkout Form View */
            <form
              onSubmit={handleVerifyAndPay}
              className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
            >
              {checkoutError && (
                <div
                  role="alert"
                  className="lg:col-span-12 px-4 py-3 border border-error bg-error/5 text-error font-body text-body-sm"
                >
                  {checkoutError}
                </div>
              )}

              {/* Left: Client Delivery & Paystack Checkout (7 cols) */}
              <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
                <div className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg lg:p-gutter-xl">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs border-b border-outline-variant pb-gutter-md mb-gutter-lg">
                    <div>
                      <span className="font-label text-label-md uppercase text-primary">
                        Step 01
                      </span>
                      <h1 className="font-headline text-headline-md text-on-surface">
                        Client &amp; Delivery Location
                      </h1>
                    </div>
                    <span className="font-label text-label-md uppercase text-on-surface-variant">
                      Guest Checkout Enabled
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div>
                      <label
                        htmlFor="cust-name"
                        className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                      >
                        Full Name *
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        required
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cust-phone"
                        className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                      >
                        Phone Number (SMS Updates) *
                      </label>
                      <input
                        id="cust-phone"
                        type="tel"
                        required
                        value={custPhone}
                        onChange={(e) => setCustPhone(e.target.value)}
                        placeholder="024 000 0000"
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-mono text-mono-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="cust-email"
                        className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                      >
                        Email Address (Paystack Receipt) *
                      </label>
                      <input
                        id="cust-email"
                        type="email"
                        required
                        value={custEmail}
                        onChange={(e) => setCustEmail(e.target.value)}
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>

                    {/* Buyer Free-Text Delivery Location Input */}
                    <div className="sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-gutter-xs">
                        <label
                          htmlFor="delivery-location"
                          className="font-label text-label-md uppercase text-on-surface-variant"
                        >
                          Delivery Location (City / Area) *
                        </label>
                        {deliveryLocationsLoading ? (
                          <LoadingSpinner size="sm" label="Checking delivery rates..." />
                        ) : deliveryLocation.trim() ? (
                          <span className="font-mono text-mono-sm text-primary">
                            {locationMatch.matchedZone
                              ? `${
                                  locationMatch.fee === 0
                                    ? 'Free Delivery'
                                    : formatGHC(locationMatch.fee)
                                } · ${locationMatch.estimatedTime}`
                              : 'Rate confirmed on dispatch'}
                          </span>
                        ) : null}
                      </div>

                      <input
                        id="delivery-location"
                        type="text"
                        required
                        value={deliveryLocation}
                        onChange={(e) => setDeliveryLocation(e.target.value)}
                        placeholder="Type your neighborhood, city, or town (e.g. East Legon, Tema, Kumasi)"
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="cust-address"
                        className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                      >
                        Street Address / Landmark *
                      </label>
                      <input
                        id="cust-address"
                        type="text"
                        required
                        value={custAddress}
                        onChange={(e) => setCustAddress(e.target.value)}
                        placeholder="House number, street name, or nearest landmark"
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="cust-notes"
                        className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
                      >
                        Delivery Instructions
                      </label>
                      <textarea
                        id="cust-notes"
                        rows={2}
                        value={custNotes}
                        onChange={(e) => setCustNotes(e.target.value)}
                        placeholder="Gate code, concierge handoff, or preferred courier window..."
                        className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Step 02: Paystack Payment Only */}
                <div className="bg-surface border border-outline-variant p-gutter-md sm:p-gutter-lg lg:p-gutter-xl">
                  <div className="border-b border-outline-variant pb-gutter-md mb-gutter-lg">
                    <span className="font-label text-label-md uppercase text-primary">
                      Step 02
                    </span>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      Paystack Checkout
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-gutter-xs">
                      Fphiz&apos;s Drip processes all payments exclusively through Paystack with server-side verification.
                    </p>
                  </div>

                  <div className="p-gutter-md border border-primary bg-primary-container flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-sm">
                    <div className="flex items-start gap-gutter-sm min-w-0">
                      <span
                        className="material-symbols-outlined text-headline-sm text-primary shrink-0"
                        aria-hidden="true"
                      >
                        verified_user
                      </span>
                      <div className="min-w-0">
                        <span className="font-title text-title-md text-on-surface block">
                          Paystack Secure Payment Gateway
                        </span>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {gatewayConfig?.paystackConfigured
                            ? 'Paystack’s encrypted payment modal will open directly inside this page.'
                            : 'Clicking Pay opens the Paystack payment modal directly inside this page.'}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-mono-sm uppercase text-primary shrink-0">
                      Paystack Only
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Order Summary & Verification CTA (5 cols) */}
              <aside className="lg:col-span-5 bg-surface border border-outline-variant p-gutter-lg lg:p-gutter-xl lg:sticky lg:top-28">
                <h2 className="font-headline text-headline-md text-on-surface border-b border-outline-variant pb-gutter-md mb-gutter-lg">
                  Order Summary
                </h2>

                {cart.length === 0 ? (
                  <div className="py-gutter-lg text-center border-b border-outline-variant">
                    <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
                      Your shopping bag is currently empty.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('catalogue')}
                      className="px-6 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest"
                    >
                      Browse Catalogue
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-md pb-gutter-lg border-b border-outline-variant">
                    {cart.map((item, idx) => (
                      <div key={`${item.productId}-${item.variant}`} className="flex gap-gutter-md items-start">
                        <AtelierImage
                          src={item.image}
                          alt={item.name}
                          className="w-16 h-20 object-cover bg-surface-container-low border border-outline-variant shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-headline text-title-md text-on-surface truncate">
                            {item.name}
                          </h3>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {item.variant}
                          </p>
                          <div className="flex items-center justify-between mt-gutter-xs">
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, -1)}
                                aria-label="Decrease quantity"
                                className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary"
                              >
                                -
                              </button>
                              <span className="font-mono text-mono-sm tabular-nums px-1">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, 1)}
                                aria-label="Increase quantity"
                                className="w-6 h-6 border border-outline-variant text-on-surface hover:border-primary"
                              >
                                +
                              </button>
                            </div>
                            <span className="font-mono text-mono-md text-primary tabular-nums">
                              {formatGHC(item.price * item.qty)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-gutter-sm py-gutter-lg border-b border-outline-variant">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-body-md text-on-surface-variant">Subtotal</span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {formatGHC(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-body text-body-md text-on-surface-variant truncate">
                      {deliveryLocation.trim()
                        ? `Delivery (${deliveryLocation.trim()})`
                        : 'Delivery Location'}
                    </span>
                    <span className="font-mono text-mono-md text-primary tabular-nums shrink-0">
                      {!deliveryLocation.trim()
                        ? 'Enter location'
                        : delivery === 0
                        ? locationMatch.matchedZone
                          ? 'Free'
                          : 'Confirmed on dispatch'
                        : formatGHC(delivery)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-gutter-sm border-t border-outline-variant">
                    <span className="font-title text-title-lg text-on-surface">Total Due</span>
                    <span className="font-mono text-headline-sm text-primary tabular-nums">
                      {formatGHC(total)}
                    </span>
                  </div>
                </div>

                <div className="pt-gutter-lg flex flex-col gap-gutter-sm">
                  <button
                    type="submit"
                    disabled={cart.length === 0 || !deliveryLocation.trim() || isVerifying}
                    className="w-full py-4 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
                  >
                    {isVerifying ? (
                      <LoadingSpinner
                        size="sm"
                        tone="light"
                        label="Connecting to Paystack..."
                      />
                    ) : (
                      `Pay with Paystack · ${formatGHC(total)}`
                    )}
                  </button>
                  <p className="font-body text-body-sm text-on-surface-variant text-center">
                    Orders are confirmed only after Paystack transaction verification succeeds.
                  </p>
                </div>
              </aside>
            </form>
          )}
        </div>
      </main>

      <PaystackCheckoutModal
        open={paystackModalTx !== null}
        amount={paystackModalTx?.amount ?? 0}
        reference={paystackModalTx?.reference ?? ''}
        orderCode={paystackModalTx?.orderCode ?? ''}
        customerEmail={paystackModalTx?.customerEmail ?? ''}
        customerName={paystackModalTx?.customerName ?? ''}
        customerPhone={paystackModalTx?.customerPhone ?? ''}
        verifying={modalVerifying}
        onConfirm={handleConfirmPreviewModal}
        onCancel={handleCancelPreviewModal}
      />
    </div>
  );
};
