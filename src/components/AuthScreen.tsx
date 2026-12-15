import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { ArrowLeft, Building2, CheckCircle2, Loader2, Phone, ShieldCheck, UserCheck } from 'lucide-react';
import { AccountSlot, DEMO_ACCOUNT_PRESETS } from '../../shared/types';
import { auth } from '../firebase';
import {
  loginWithDemoAccount,
  RememberedAccountsMap,
  setPhoneSession,
  switchAccountSlot,
} from '../services/authSession';
import { RoomieLogo } from './RoomieLogo';

interface AuthScreenProps {
  intendedRole: AccountSlot;
  rememberedAccounts: RememberedAccountsMap;
  onBack: () => void;
  onSuccess: (slot: AccountSlot) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  intendedRole,
  rememberedAccounts,
  onBack,
  onSuccess,
}) => {
  const [accountSlot, setAccountSlot] = useState<AccountSlot>(intendedRole);
  const [phoneDigits, setPhoneDigits] = useState<string>(
    intendedRole === 'host'
      ? DEMO_ACCOUNT_PRESETS.host.phoneDigits
      : DEMO_ACCOUNT_PRESETS.seeker.phoneDigits,
  );
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState<string>('123456');
  const [loading, setLoading] = useState(false);
  const [quickLoading, setQuickLoading] = useState<AccountSlot | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQuickAccountLogin = async (slot: AccountSlot) => {
    setError(null);
    setQuickLoading(slot);
    try {
      const remembered = rememberedAccounts[slot];
      if (remembered) {
        const res = await switchAccountSlot(slot, true);
        if (res.session) {
          onSuccess(slot);
          return;
        }
      }
      await loginWithDemoAccount(slot);
      onSuccess(slot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
    } finally {
      setQuickLoading(null);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = phoneDigits.replace(/\D/g, '');
    if (cleaned.length < 6 || cleaned.length > 12) {
      setError('Enter any 10-digit mobile number to receive a test OTP.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/auth/phone/send-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ phone: `+91${cleaned}` }),
      });
      const data = await resp.json().catch(() => null);
      if (!data) {
        setError('Phone OTP login requires the backend server. On static hosting, please use "Continue with Google".');
        return;
      }
      if (!resp.ok) {
        setError(data.error || 'Could not send OTP. Please try again.');
        return;
      }
      const code = String(data.demoOtp || '123456');
      setDemoOtpHint(code);
      setOtp(code);
      setOtpSent(true);
    } catch {
      setError('Network error while requesting OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError('Enter any 6-digit OTP (for example, 123456).');
      return;
    }

    setLoading(true);
    try {
      const cleanedPhone = phoneDigits.replace(/\D/g, '');
      const resp = await fetch('/api/auth/phone/verify-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          phone: `+91${cleanedPhone}`,
          otp: cleanedOtp,
          accountSlot,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!data) {
        setError('Phone OTP login requires the backend server. On static hosting, please use "Continue with Google".');
        return;
      }
      if (!resp.ok || !data.token) {
        setError(data.error || 'Could not verify OTP. Please try again.');
        return;
      }

      const resolvedSlot: AccountSlot = data.slot === 'host' ? 'host' : 'seeker';
      setPhoneSession(
        {
          uid: data.uid,
          phoneNumber: data.phoneNumber,
          token: data.token,
          slot: resolvedSlot,
        },
        data.remembered,
      );
      onSuccess(resolvedSlot);
    } catch {
      setError('Network error while verifying OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setPhoneSession(null);
      onSuccess(accountSlot);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code: string }).code) : '';
      if (code.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing. Please try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to home</span>
      </button>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-7">
        <div className="space-y-3 border-b border-slate-100 pb-5">
          <RoomieLogo variant="auth" showTagline />
          <p className="text-sm text-slate-600">
            Seeker and Property Publisher accounts are remembered separately so you can sign in once and switch seamlessly.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed"
          >
            {error}
          </div>
        )}

        {/* Separate Quick Demo / Remembered Accounts */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-bold text-[#0D1B2A] font-display">
              Instant sign-in with separate Seeker &amp; Publisher accounts
            </h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Seeker Account Card */}
            <div className="p-4 rounded-xl border border-slate-200 bg-[#F7F6F2]/70 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F95738] inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Room Seeker Account</span>
                  </span>
                  {rememberedAccounts.seeker && (
                    <span className="text-teal-800 font-medium">Saved login</span>
                  )}
                </div>
                <p className="text-sm font-bold text-[#0D1B2A] font-display">
                  {rememberedAccounts.seeker?.name || DEMO_ACCOUNT_PRESETS.seeker.name}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {rememberedAccounts.seeker
                    ? `${rememberedAccounts.seeker.phoneNumber} · ${rememberedAccounts.seeker.city}`
                    : `${DEMO_ACCOUNT_PRESETS.seeker.phoneNumber} · ${DEMO_ACCOUNT_PRESETS.seeker.subtitle}`}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(quickLoading) || loading || googleLoading}
                onClick={() => handleQuickAccountLogin('seeker')}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {quickLoading === 'seeker' && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {rememberedAccounts.seeker ? 'Continue as Seeker' : 'Sign in as Demo Seeker'}
                </span>
              </button>
            </div>

            {/* Publisher Account Card */}
            <div className="p-4 rounded-xl border border-slate-200 bg-[#F7F6F2]/70 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-teal-800 inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Property Publisher Account</span>
                  </span>
                  {rememberedAccounts.host && (
                    <span className="text-teal-800 font-medium">Saved login</span>
                  )}
                </div>
                <p className="text-sm font-bold text-[#0D1B2A] font-display">
                  {rememberedAccounts.host?.name || DEMO_ACCOUNT_PRESETS.host.name}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {rememberedAccounts.host
                    ? `${rememberedAccounts.host.phoneNumber} · ${rememberedAccounts.host.city}`
                    : `${DEMO_ACCOUNT_PRESETS.host.phoneNumber} · ${DEMO_ACCOUNT_PRESETS.host.subtitle}`}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(quickLoading) || loading || googleLoading}
                onClick={() => handleQuickAccountLogin('host')}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-slate-800 rounded-xl disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {quickLoading === 'host' && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {rememberedAccounts.host ? 'Continue as Publisher' : 'Sign in as Demo Publisher'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink mx-3 text-xs text-slate-400">or sign in with any mobile number</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Custom Phone + OTP with Account Role Choice */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">Save this login under</span>
            <div
              role="group"
              aria-label="Account type for mobile login"
              className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200"
            >
              <button
                type="button"
                onClick={() => {
                  setAccountSlot('seeker');
                  if (!otpSent) setPhoneDigits(DEMO_ACCOUNT_PRESETS.seeker.phoneDigits);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  accountSlot === 'seeker'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Seeker Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountSlot('host');
                  if (!otpSent) setPhoneDigits(DEMO_ACCOUNT_PRESETS.host.phoneDigits);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  accountSlot === 'host'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Publisher Login
              </button>
            </div>
          </div>

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="phone-input" className="block text-sm font-medium text-slate-800">
                  Mobile number (India +91)
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-teal-700 focus-within:border-teal-700 bg-white">
                  <span className="px-3.5 flex items-center bg-slate-50 border-r border-slate-200 text-sm font-mono font-medium text-slate-700 select-none">
                    +91
                  </span>
                  <input
                    id="phone-input"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    value={phoneDigits}
                    onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9800002222"
                    className="flex-1 px-3.5 py-3 text-sm font-mono text-slate-900 focus:outline-none"
                    required
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Any 10-digit mobile number works with any 6-digit OTP (default{' '}
                  <span className="font-mono font-medium text-slate-700">123456</span>). Your login is remembered automatically.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || googleLoading || Boolean(quickLoading)}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Phone className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{loading ? 'Sending OTP...' : 'Send OTP'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Test OTP ready for <strong className="font-mono">+91 {phoneDigits}</strong>. Enter{' '}
                  <strong className="font-mono">{demoOtpHint}</strong> (or any 6 digits) to continue.
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="otp-input" className="block text-sm font-medium text-slate-800">
                    Enter 6-digit OTP
                  </label>
                  <button
                    type="button"
                    onClick={() => setOtp(demoOtpHint)}
                    className="text-xs font-medium text-teal-800 hover:text-teal-900 cursor-pointer"
                  >
                    Fill {demoOtpHint}
                  </button>
                </div>
                <input
                  id="otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full px-3.5 py-3 text-center text-lg tracking-[0.35em] font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Verifying...' : 'Verify & Remember Login'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                  setError(null);
                }}
                className="w-full text-xs text-slate-600 hover:text-slate-900 py-1 cursor-pointer"
              >
                Change mobile number
              </button>
            </form>
          )}
        </div>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink mx-3 text-xs text-slate-400">or sign in with Google</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || googleLoading || Boolean(quickLoading)}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {googleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
          )}
          <span>{googleLoading ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        <div className="flex items-start gap-2.5 pt-1 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            roomie! is strictly for individuals. Contact details and live chat unlock only after the publisher reviews and approves a request.
          </span>
        </div>
      </div>
    </div>
  );
};
