'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { LanguageDropdown } from './LanguageDropdown';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { ShieldCheck, PlusCircle } from 'lucide-react';

export function DesktopNavbar() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const isOfficerRoute = pathname.startsWith('/officer');

  return (
    <header className="hidden md:block sticky top-0 z-50 bg-white border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-lg bg-[#1E3A8A] flex items-center justify-center text-white shadow-xs group-hover:bg-[#1D4ED8] transition-colors">
                <ShieldCheck className="w-5 h-5 text-[#F59E0B]" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg text-slate-900 tracking-tight leading-none">
                  NagrikOne
                </span>
                <span className="text-[11px] font-medium text-slate-500 tracking-wider uppercase mt-0.5">
                  {t('nav.civicAction')}
                </span>
              </div>
            </Link>

            {/* Main Navigation Links */}
            <nav className="flex items-center gap-1 pl-4">
              <Link
                href="/"
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  pathname === '/'
                    ? 'text-[#1E3A8A] bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {t('nav.home')}
              </Link>
              <Link
                href="/map"
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  pathname === '/map'
                    ? 'text-[#1E3A8A] bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {t('nav.map')}
              </Link>
              <Link
                href="/scoreboard"
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  pathname === '/scoreboard'
                    ? 'text-[#1E3A8A] bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {t('nav.scoreboard')}
              </Link>
              <Link
                href="/how-scoring-works"
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  pathname === '/how-scoring-works'
                    ? 'text-[#1E3A8A] bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {t('nav.how_scoring_works')}
              </Link>
            </nav>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-3">
            <LanguageDropdown />

            {/* In-App Notifications Bell */}
            <NotificationBell />

            <Link
              href="/officer"
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                isOfficerRoute
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t('nav.officer')}
            </Link>

            <Link
              href="/login"
              className="text-sm font-medium text-slate-700 hover:text-[#1E3A8A] px-2 py-1.5"
            >
              {t('nav.login')}
            </Link>

            {/* Header CTA - Report an Issue */}
            <Link
              href="/report"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] shadow-xs transition-colors"
            >
              <PlusCircle className="w-4 h-4 text-[#F59E0B]" />
              <span>{t('nav.report')}</span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
