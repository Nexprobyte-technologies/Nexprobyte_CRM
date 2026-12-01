import React, { useState } from 'react';
import { ArrowForward, VpnKey, VerifiedUser } from '@mui/icons-material';
import { NEXPROBYTE_LOGO } from '../constants/logo';
import { apiPost, setAuthToken } from '../api/client';
import type { CrmBootstrapPayload } from '../types/crm';

interface LoginViewProps {
  availableRoles: string[];
  ownerClaimed: boolean;
  hasEnvPasscode: boolean;
  onAuthenticated: (payload: CrmBootstrapPayload) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  availableRoles,
  ownerClaimed,
  hasEnvPasscode,
  onAuthenticated,
}) => {
  const [identifier, setIdentifier] = useState('owner@nexprobyte.com');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Owner');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [setupMode, setSetupMode] = useState(!ownerClaimed && !hasEnvPasscode);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupEmail, setSetupEmail] = useState('owner@nexprobyte.com');
  const [setupPhone, setSetupPhone] = useState('9500042426');

  const handleLogin = async () => {
    setError('');
    if (!identifier.trim() || !password) {
      setError('Please enter Email / Username and Password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost<{ token: string; bootstrap: CrmBootstrapPayload }>(
        '/api/auth/login',
        { identifier: identifier.trim(), password, role }
      );
      setAuthToken(res.token);
      onAuthenticated(res.bootstrap);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'OWNER_UNCLAIMED') {
        setSetupMode(true);
      }
      setError(e.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerClaim = async () => {
    setError('');
    if (setupPassword.trim().length < 6) {
      setError('Owner password must be at least 6 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost<{ token: string; bootstrap: CrmBootstrapPayload }>(
        '/api/auth/claim-owner',
        {
          password: setupPassword.trim(),
          email: setupEmail.trim() || 'owner@nexprobyte.com',
          phone: setupPhone.trim() || '9500042426',
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.bootstrap);
    } catch (err) {
      setError((err as Error).message || 'Could not set up Owner account.');
    } finally {
      setLoading(false);
    }
  };

  const isCustomer = role === 'Customer';

  return (
    <div
      className="min-h-screen"
      style={{
        background: 'linear-gradient(180deg, var(--navy) 0%, var(--navy-light) 34%, var(--bg) 34%)',
        paddingTop: 'var(--safe-area-inset-top, 0px)',
      }}
    >
      <main className="mx-auto flex min-h-screen w-full max-w-[460px] items-center justify-center px-4 py-10">
        <section className="card w-full p-6 sm:p-8" aria-label="Login">
          <div className="flex flex-col items-center text-center">
            <div
              className="h-[76px] w-[76px] overflow-hidden rounded-2xl border-2 shadow-sm"
              style={{ borderColor: 'var(--gold)' }}
            >
              <img
                src={NEXPROBYTE_LOGO}
                alt="NEXPROBYTE Technologies logo"
                className="h-full w-full object-cover"
              />
            </div>
            <h1
              className="mt-5 text-[clamp(20px,5vw,26px)] font-black leading-tight tracking-tight"
              style={{ color: 'var(--navy)' }}
            >
              Nexprobyte Technologies CRM
            </h1>
            <p className="mt-2 text-sm font-bold uppercase tracking-[.18em] text-[var(--orange)]">
              {setupMode && !ownerClaimed ? 'First-Run Owner Setup' : 'Secure Login'}
            </p>
            <div className="mt-4 h-[3px] w-12 rounded-full bg-[var(--orange)]" aria-hidden="true" />
          </div>

          {setupMode && !ownerClaimed && !hasEnvPasscode ? (
            <div className="mt-7 space-y-4 text-left">
              <div className="rounded-2xl border p-3.5 text-xs font-semibold leading-5" style={{ borderColor: 'var(--line)', background: 'var(--soft)' }}>
                <div className="flex items-center gap-2 font-extrabold" style={{ color: 'var(--navy)' }}>
                  <VerifiedUser sx={{ fontSize: 16 }} />
                  Set your initial Owner credentials
                </div>
                <p className="mt-1 text-[var(--muted)]">
                  Create a strong Owner password once to unlock workspace management and create staff accounts.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="setup-email">
                  Owner Email
                </label>
                <input
                  id="setup-email"
                  className="input"
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="owner@nexprobyte.com"
                />
              </div>

              <div>
                <label className="label" htmlFor="setup-phone">
                  Owner Phone
                </label>
                <input
                  id="setup-phone"
                  className="input"
                  value={setupPhone}
                  onChange={(e) => setSetupPhone(e.target.value)}
                  placeholder="9500042426"
                />
              </div>

              <div>
                <label className="label" htmlFor="setup-pass">
                  Create Owner Password (min 6 chars)
                </label>
                <input
                  id="setup-pass"
                  type={showPass ? 'text' : 'password'}
                  className="input"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create password"
                />
              </div>

              <div>
                <label className="label" htmlFor="setup-confirm">
                  Confirm Password
                </label>
                <input
                  id="setup-confirm"
                  type={showPass ? 'text' : 'password'}
                  className="input"
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleOwnerClaim();
                  }}
                  placeholder="Confirm password"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-[var(--danger-soft)] p-3 text-sm font-bold text-[var(--danger)]">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleOwnerClaim}
                className="btn w-full bg-[var(--orange)] text-white disabled:opacity-50"
              >
                <VpnKey sx={{ fontSize: 17 }} />
                {loading ? 'Setting Up...' : 'Set Owner Password & Enter CRM'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSetupMode(false);
                  setError('');
                }}
                className="w-full text-center text-xs font-extrabold underline"
                style={{ color: 'var(--blue)' }}
              >
                Already configured? Switch to Sign In
              </button>
            </div>
          ) : (
            <div className="mt-7 space-y-4 text-left">
              <div>
                <label className="label" htmlFor="login-email">
                  {isCustomer ? 'Customer Phone / Email' : 'Email / Username'}
                </label>
                <input
                  id="login-email"
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={isCustomer ? 'Registered phone or email' : 'Email / Username'}
                  autoComplete="username"
                />
              </div>

              <div>
                <label className="label" htmlFor="login-password">
                  {isCustomer ? 'Deal ID or Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    className="input !pr-20"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleLogin();
                    }}
                    placeholder={isCustomer ? 'e.g. NXB-2026-001 or password' : 'Password'}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-[var(--bg)] px-2 py-1 text-xs font-extrabold"
                  >
                    {showPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="login-role">
                  Role
                </label>
                <select
                  id="login-role"
                  className="input"
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setRole(nextRole);
                    setError('');
                    if (nextRole !== 'Owner' && identifier === 'owner@nexprobyte.com') {
                      setIdentifier('');
                    } else if (nextRole === 'Owner' && !identifier) {
                      setIdentifier('owner@nexprobyte.com');
                    }
                  }}
                >
                  {availableRoles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {error && (
                <p className="rounded-xl bg-[var(--danger-soft)] p-3 text-sm font-bold text-[var(--danger)]">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleLogin}
                className="btn w-full bg-[var(--orange)] text-white disabled:opacity-50"
              >
                {loading ? 'Signing In...' : 'Login'} <ArrowForward sx={{ fontSize: 17 }} />
              </button>

              {!ownerClaimed && !hasEnvPasscode && (
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(true);
                    setError('');
                  }}
                  className="w-full text-center text-xs font-extrabold underline"
                  style={{ color: 'var(--blue)' }}
                >
                  First time here? Configure Owner Password
                </button>
              )}

              <p className="text-center text-sm text-[var(--muted)]">
                Forgot Password? <b className="text-[var(--ink)]">Contact Owner</b>
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

