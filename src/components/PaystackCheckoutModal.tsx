import React, { useEffect, useState } from 'react';
import { formatGHC } from '../data/catalogue';
import { BrandLogo } from './BrandLogo';
import { LoadingSpinner } from './LoadingSpinner';

type PaystackChannel = 'mobile_money' | 'card' | 'bank_transfer';

interface PaystackCheckoutModalProps {
  open: boolean;
  amount: number;
  reference: string;
  orderCode: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  verifying: boolean;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

export const PaystackCheckoutModal: React.FC<PaystackCheckoutModalProps> = ({
  open,
  amount,
  reference,
  orderCode,
  customerEmail,
  customerName,
  customerPhone,
  verifying,
  onConfirm,
  onCancel,
}) => {
  const [channel, setChannel] = useState<PaystackChannel>('mobile_money');
  const [momoNetwork, setMomoNetwork] = useState('MTN MoMo');
  const [momoNumber, setMomoNumber] = useState(customerPhone);

  useEffect(() => {
    setMomoNumber(customerPhone);
  }, [customerPhone]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !verifying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, verifying, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paystack-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-on-surface/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !verifying) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md bg-surface border border-outline-variant shadow-2xl overflow-hidden">
        {/* Paystack Modal Top Header */}
        <div className="bg-on-surface text-surface px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo size="sm" surface="dark" />
            <div className="min-w-0">
              <h2
                id="paystack-modal-title"
                className="font-title text-title-md text-surface truncate"
              >
                Paystack Checkout
              </h2>
              <p className="font-mono text-mono-sm text-surface/75 truncate">
                Fphiz&apos;s Drip · {orderCode}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="font-mono text-title-md text-secondary tabular-nums block">
              {formatGHC(amount)}
            </span>
            <span className="font-mono text-[11px] text-surface/70 truncate block max-w-[140px]">
              {customerEmail}
            </span>
          </div>
        </div>

        {/* Channel Switcher */}
        <div className="grid grid-cols-3 border-b border-outline-variant bg-surface-container-low">
          {[
            { id: 'mobile_money' as PaystackChannel, label: 'Mobile Money', icon: 'smartphone' },
            { id: 'card' as PaystackChannel, label: 'Card', icon: 'credit_card' },
            { id: 'bank_transfer' as PaystackChannel, label: 'Bank', icon: 'account_balance' },
          ].map((tab) => {
            const active = channel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={verifying}
                onClick={() => setChannel(tab.id)}
                className={`py-3 px-2 flex flex-col items-center gap-1 border-b-2 transition-colors ${
                  active
                    ? 'border-primary bg-surface text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {tab.icon}
                </span>
                <span className="font-label text-[11px] uppercase tracking-wider">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Channel Body */}
        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {channel === 'mobile_money' && (
            <div className="flex flex-col gap-gutter-sm">
              <div>
                <label
                  htmlFor="psk-momo-network"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-1"
                >
                  Mobile Money Provider
                </label>
                <select
                  id="psk-momo-network"
                  value={momoNetwork}
                  onChange={(e) => setMomoNetwork(e.target.value)}
                  className="w-full bg-surface border border-outline-variant px-3 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="MTN MoMo">MTN Mobile Money</option>
                  <option value="Telecel Cash">Telecel Cash</option>
                  <option value="AT Money">AT Money</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="psk-momo-phone"
                  className="font-label text-label-md uppercase text-on-surface-variant block mb-1"
                >
                  MoMo Number
                </label>
                <input
                  id="psk-momo-phone"
                  type="tel"
                  value={momoNumber}
                  onChange={(e) => setMomoNumber(e.target.value)}
                  placeholder="024 000 0000"
                  className="w-full bg-surface border border-outline-variant px-3 py-2.5 font-mono text-mono-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          {channel === 'card' && (
            <div className="p-gutter-md border border-outline-variant bg-surface-container-low">
              <p className="font-title text-body-md text-on-surface mb-1">
                Visa · Mastercard · Verve
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Authorizing charge for{' '}
                <span className="font-medium text-on-surface">{customerName}</span> under Paystack
                reference <span className="font-mono text-on-surface">{reference}</span>.
              </p>
            </div>
          )}

          {channel === 'bank_transfer' && (
            <div className="p-gutter-md border border-outline-variant bg-surface-container-low">
              <p className="font-title text-body-md text-on-surface mb-1">
                Paystack Instant Bank Transfer
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Transfer <span className="font-mono text-primary">{formatGHC(amount)}</span> with
                reference <span className="font-mono text-on-surface">{reference}</span> and confirm
                below.
              </p>
            </div>
          )}

          <div className="px-3 py-2 bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
            <span className="font-label text-label-md uppercase text-on-surface-variant">
              Reference
            </span>
            <span className="font-mono text-mono-sm text-on-surface truncate">{reference}</span>
          </div>

          <div className="flex flex-col gap-gutter-xs pt-1">
            <button
              type="button"
              disabled={verifying}
              onClick={() => void onConfirm()}
              className="w-full py-3.5 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
            >
              {verifying ? (
                <LoadingSpinner size="sm" tone="light" label="Verifying with Paystack..." />
              ) : (
                `Pay ${formatGHC(amount)}`
              )}
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={onCancel}
              className="w-full py-2.5 border border-outline-variant text-on-surface-variant font-label text-label-md uppercase tracking-widest hover:text-on-surface hover:border-on-surface transition-colors disabled:opacity-50"
            >
              Cancel Payment
            </button>
          </div>

          <p className="font-mono text-[11px] text-on-surface-variant text-center">
            Secured by Paystack · In-App Modal Checkout
          </p>
        </div>
      </div>
    </div>
  );
};
