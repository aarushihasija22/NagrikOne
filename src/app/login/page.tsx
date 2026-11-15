'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/lib/i18n';
import { Mail, Phone, ArrowRight, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const { t } = useTranslation();
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (authMethod === 'email') {
      setStatusMessage('Sending secure OTP to ' + email + '...');
      // Connects to Supabase auth in full integration
      setTimeout(() => {
        setOtpSent(true);
        setStatusMessage('OTP sent! Please check your email inbox.');
      }, 600);
    } else {
      setStatusMessage('Simulated Phone OTP: SMS runs in Sandbox Mock Mode.');
      setTimeout(() => {
        setOtpSent(true);
        setStatusMessage('Mock SMS dispatched! Use code 123456 to verify.');
      }, 600);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 w-full">
      <div className="card-nagrik p-6 sm:p-8 bg-white shadow-md">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
            <ShieldCheck className="w-6 h-6 text-[#F59E0B]" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{t('nav.login')}</h1>
          <p className="text-xs text-slate-500 mt-1">
            Access your civic reports, upvotes, and tracked issues
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-lg bg-slate-100 p-1 mb-6">
          <button
            type="button"
            onClick={() => { setAuthMethod('email'); setOtpSent(false); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-all ${
              authMethod === 'email' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email OTP</span>
          </button>
          <button
            type="button"
            onClick={() => { setAuthMethod('phone'); setOtpSent(false); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-all ${
              authMethod === 'phone' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Phone OTP (Sandbox)</span>
          </button>
        </div>

        <form onSubmit={handleSendOtp} className="space-y-4">
          {!otpSent ? (
            authMethod === 'email' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number (India)
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-slate-300 bg-slate-50 text-slate-500 text-sm">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    pattern="[0-9]{10}"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3 py-2 border border-slate-300 rounded-r-md text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
                  />
                </div>
              </div>
            )
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Enter 6-Digit OTP
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-center tracking-widest font-mono text-lg focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>
          )}

          {statusMessage && (
            <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 p-2.5 rounded-md">
              {statusMessage}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-semibold text-sm rounded-md shadow-xs flex items-center justify-center gap-2 transition-colors touch-target"
          >
            <span>{otpSent ? 'Verify Code' : 'Send One-Time Password'}</span>
            <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
          </button>
        </form>
      </div>
    </div>
  );
}
