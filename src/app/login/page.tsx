'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { Mail, Phone, ArrowRight, ShieldCheck, AlertCircle, RefreshCw, KeyRound, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="w-full min-h-[50vh] flex items-center justify-center text-slate-400 text-sm">Loading...</div>}>
      <LoginForm />
    </React.Suspense>
  );
}

function LoginForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/profile';

  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [otp, setOtp] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (countdown > 0) {
      timerRef.current = setTimeout(() => {
        setCountdown((c) => c - 1);
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown]);

  const getIdentifier = (): string => {
    if (authMethod === 'phone') {
      const clean = phone.replace(/\D/g, '');
      return clean.length === 10 ? `+91${clean}` : phone;
    }
    return email.trim().toLowerCase();
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const identifier = getIdentifier();
    if (!identifier) {
      setErrorMessage(authMethod === 'phone' ? t('auth.invalidPhone') : t('auth.invalidEmail'));
      return;
    }

    if (authMethod === 'phone' && phone.replace(/\D/g, '').length !== 10) {
      setErrorMessage(t('auth.invalidPhone'));
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send OTP.');
      }

      setStep('otp');
      setCountdown(30);
      if (data.demoCode) {
        setDemoCode(data.demoCode);
      } else {
        setDemoCode(null);
      }
      setSuccessMessage(t('auth.otpSent'));
    } catch (err: any) {
      setErrorMessage(err.message || 'Error sending OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const codeToVerify = otp.trim();
    if (codeToVerify.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit OTP code.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: getIdentifier(),
          code: codeToVerify,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed.');
      }

      // Establish client session in browser Supabase instance
      if (data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      setSuccessMessage(t('auth.loginSuccess'));
      setTimeout(() => {
        router.push(redirectUrl);
      }, 700);
    } catch (err: any) {
      setErrorMessage(err.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemoOtp = () => {
    if (demoCode) {
      setOtp(demoCode);
      setErrorMessage(null);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-md p-6 sm:p-8">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center mx-auto mb-3 shadow-xs">
            <ShieldCheck className="w-6 h-6 text-[#F59E0B]" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('auth.title')}</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xs mx-auto">
            {t('auth.subtitle')}
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="p-3 mb-4 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold flex items-start gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMessage}</div>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div className="p-3 mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="flex-1">{successMessage}</div>
          </div>
        )}

        {/* STEP 1: Enter Phone / Email */}
        {step === 'input' && (
          <div>
            {/* Method Toggle */}
            <div className="flex rounded-xl bg-slate-100 p-1 mb-5 border border-slate-200/60">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setErrorMessage(null);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
                  authMethod === 'phone'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{t('auth.phoneTab')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('email');
                  setErrorMessage(null);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
                  authMethod === 'email'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{t('auth.emailTab')}</span>
              </button>
            </div>

            <form onSubmit={handleSendOtp} className="space-y-4">
              {authMethod === 'phone' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('auth.phoneLabel')}
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 text-slate-700 text-sm font-semibold select-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder={t('auth.phonePlaceholder')}
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-r-xl text-sm font-medium focus:ring-2 focus:ring-[#1E3A8A] focus:border-[#1E3A8A] focus:outline-none transition-all"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('auth.emailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-[#1E3A8A] focus:border-[#1E3A8A] focus:outline-none transition-all"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 transition-colors touch-target"
              >
                <span>{loading ? t('auth.sending') : t('auth.sendOtp')}</span>
                <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
              </button>
            </form>
          </div>
        )}

        {/* STEP 2: Enter & Fill OTP */}
        {step === 'otp' && (
          <div className="space-y-4">
            {/* Demo Mode Notice Box */}
            {demoCode && (
              <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-xl text-amber-900 space-y-2.5 animate-in fade-in">
                <div className="flex items-start gap-2">
                  <KeyRound className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold leading-relaxed">
                    {t('auth.demoNotice', { code: demoCode })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleFillDemoOtp}
                  className="w-full py-1.5 px-3 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-2xs flex items-center justify-center gap-1.5 transition-colors touch-target"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('auth.fillOtp')}</span>
                </button>
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('auth.enterOtp')}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder={t('auth.otpPlaceholder')}
                  className="w-full px-3 py-3 border border-slate-300 rounded-xl text-center text-2xl font-mono font-bold tracking-[0.35em] focus:ring-2 focus:ring-[#1E3A8A] focus:border-[#1E3A8A] focus:outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full py-3 px-4 bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 transition-colors touch-target"
              >
                <span>{loading ? t('auth.verifying') : t('auth.verifySignIn')}</span>
                <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
              </button>
            </form>

            {/* Resend & Change Identifier */}
            <div className="flex items-center justify-between text-xs pt-2">
              <button
                type="button"
                disabled={countdown > 0 || loading}
                onClick={() => handleSendOtp()}
                className="text-slate-600 hover:text-slate-900 disabled:text-slate-400 font-semibold flex items-center gap-1 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>
                  {countdown > 0
                    ? t('auth.resendIn', { seconds: countdown })
                    : t('auth.resendOtp')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('input');
                  setOtp('');
                  setDemoCode(null);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="text-[#1E3A8A] hover:underline font-semibold"
              >
                {t('auth.changeIdentifier')}
              </button>
            </div>
          </div>
        )}

        {/* Staff Portal Link */}
        <div className="mt-6 pt-5 border-t border-slate-100 text-center">
          <Link
            href="/officer"
            className="text-xs font-semibold text-slate-500 hover:text-[#1E3A8A] transition-colors inline-flex items-center gap-1"
          >
            <span>{t('auth.staffPortalLink')}</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </Link>
        </div>
      </div>
    </div>
  );
}
