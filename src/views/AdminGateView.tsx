import React, { useEffect, useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { BrandLogo } from '../components/BrandLogo';
import { BrandWatermark } from '../components/BrandWatermark';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { AdminDashboardView } from './AdminDashboardView';

export const AdminGateView: React.FC = () => {
  const { adminToken, setAdminToken, navigate, showToast } = useAtelier();

  const [checking, setChecking] = useState(true);
  const [verified, setVerified] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      setChecking(true);
      setErrorMsg(null);
      try {
        if (adminToken) {
          const verifyRes = await fetch('/api/admin/verify', {
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          if (!cancelled && verifyRes.ok) {
            setVerified(true);
            setChecking(false);
            return;
          }
          if (!cancelled) {
            setAdminToken(null);
            setVerified(false);
          }
        }

        const statusRes = await fetch('/api/admin/status');
        if (!statusRes.ok) {
          throw new Error('Unable to reach authentication service');
        }
        const statusData = (await statusRes.json()) as {
          setupRequired?: boolean;
          authenticated?: boolean;
        };
        if (!cancelled) {
          setSetupRequired(Boolean(statusData.setupRequired));
          setVerified(false);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('Unable to verify administrator access right now.');
          setVerified(false);
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }

    void checkAccess();
    return () => {
      cancelled = true;
    };
  }, [adminToken, setAdminToken]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (passcode.trim().length < 8) {
      setErrorMsg('Passcode must be at least 8 characters long.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setErrorMsg('Passcodes do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        const msg = data.error || 'Could not initialize admin passcode.';
        setErrorMsg(msg);
        showToast(msg, 'error');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      setSetupRequired(false);
      setAdminToken(data.token);
      setVerified(true);
      showToast("Admin passcode initialized for Fphiz's Drip", 'success');
    } catch {
      const msg = 'Connection error while initializing admin passcode.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Please enter the administrator passcode.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        const msg = data.error || 'Invalid administrator passcode.';
        setErrorMsg(msg);
        showToast(msg, 'error');
        return;
      }
      setPasscode('');
      setAdminToken(data.token);
      setVerified(true);
      showToast("Signed in to Fphiz's Drip admin console", 'success');
    } catch {
      const msg = 'Connection error while signing in.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (verified && adminToken) {
    return <AdminDashboardView />;
  }

  return (
    <div className="relative min-h-screen bg-surface-container-low flex flex-col justify-center items-center px-gutter-sm sm:px-gutter-md py-gutter-lg sm:py-gutter-xl overflow-hidden">
      <BrandWatermark intensity="soft" />
      <div className="relative z-10 w-full max-w-md bg-surface/95 backdrop-blur-sm border border-outline-variant shadow-sm p-gutter-md sm:p-gutter-xl">
        <div className="flex items-center gap-gutter-sm mb-gutter-md">
          <BrandLogo size="md" surface="light" />
          <span className="font-headline text-headline-sm uppercase tracking-wide text-on-surface">
            Fphiz&apos;s Drip
          </span>
        </div>

        <span className="font-label text-label-md uppercase text-primary tracking-widest block mb-1">
          Restricted Route · Staff Only
        </span>
        <h1 className="font-headline text-headline-md text-on-surface mb-gutter-xs">
          {checking
            ? 'Checking Access…'
            : setupRequired
            ? 'Create Admin Passcode'
            : 'Administrator Sign In'}
        </h1>
        <p className="font-body text-body-sm text-on-surface-variant mb-gutter-lg">
          {checking
            ? 'Verifying secure session status with the server.'
            : setupRequired
            ? "First-time setup: choose an administrator passcode (minimum 8 characters) to lock Fphiz's Drip management console."
            : "This management route is protected and unavailable to shoppers. Enter your Fphiz's Drip administrator passcode to continue."}
        </p>

        {checking && (
          <div className="py-gutter-lg flex flex-col items-center justify-center gap-gutter-sm">
            <LoadingSpinner size="md" label="Checking session..." />
          </div>
        )}

        {!checking && errorMsg && (
          <div
            role="alert"
            className="mb-gutter-md px-3.5 py-2.5 border border-error bg-error/5 text-error font-body text-body-sm"
          >
            {errorMsg}
          </div>
        )}

        {!checking && setupRequired && (
          <form onSubmit={handleClaim} className="flex flex-col gap-gutter-md">
            <div>
              <label
                htmlFor="admin-claim-pass"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                New Admin Passcode *
              </label>
              <input
                id="admin-claim-pass"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-claim-confirm"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Confirm Passcode *
              </label>
              <input
                id="admin-claim-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Re-enter passcode"
                className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
            >
              {submitting ? (
                <LoadingSpinner size="sm" tone="light" label="Securing Console..." />
              ) : (
                'Set Passcode & Enter Console'
              )}
            </button>
          </form>
        )}

        {!checking && !setupRequired && (
          <form onSubmit={handleLogin} className="flex flex-col gap-gutter-md">
            <div>
              <label
                htmlFor="admin-login-pass"
                className="font-label text-label-md uppercase text-on-surface-variant block mb-gutter-xs"
              >
                Administrator Passcode *
              </label>
              <input
                id="admin-login-pass"
                type="password"
                autoComplete="current-password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter administrator passcode"
                className="w-full bg-surface border border-outline-variant px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors disabled:opacity-50 inline-flex items-center justify-center"
            >
              {submitting ? (
                <LoadingSpinner size="sm" tone="light" label="Verifying..." />
              ) : (
                'Unlock Admin Console'
              )}
            </button>
          </form>
        )}

        <div className="mt-gutter-lg pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-label text-label-md uppercase text-on-surface-variant hover:text-primary transition-colors"
          >
            ← Back to Storefront
          </button>
          <span className="inline-flex items-center gap-1 font-mono text-mono-sm text-primary">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              lock
            </span>
            Protected
          </span>
        </div>
      </div>
    </div>
  );
};
