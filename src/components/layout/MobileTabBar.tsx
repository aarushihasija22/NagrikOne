'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { Home, MapPin, Plus, ListChecks, User } from 'lucide-react';
import { useConfirmationBadge } from '@/context/ConfirmationBadgeContext';

export function MobileTabBar() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { needsConfirmationCount } = useConfirmationBadge();

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-slate-200 px-2 py-1 shadow-lg"
      aria-label="Mobile Navigation"
    >
      <div className="flex items-center justify-around max-w-md mx-auto relative">
        {/* 1. Home */}
        <Link
          href="/"
          className={`flex flex-col items-center justify-center flex-1 py-1.5 touch-target ${
            pathname === '/' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">{t('nav.home')}</span>
        </Link>

        {/* 2. Map */}
        <Link
          href="/map"
          className={`flex flex-col items-center justify-center flex-1 py-1.5 touch-target ${
            pathname === '/map' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <MapPin className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">{t('nav.map')}</span>
        </Link>

        {/* 3. Center Raised Report Button */}
        <div className="flex-1 flex justify-center -mt-5">
          <Link
            href="/report"
            className="flex flex-col items-center group touch-target"
            aria-label={t('nav.report')}
          >
            <div className="w-12 h-12 rounded-full bg-[#1E3A8A] border-4 border-white shadow-md flex items-center justify-center text-white group-active:scale-95 transition-transform">
              <Plus className="w-6 h-6 text-[#F59E0B] stroke-[3]" />
            </div>
            <span className="text-[10px] font-bold text-[#1E3A8A] mt-0.5">
              {t('nav.report')}
            </span>
          </Link>
        </div>

        {/* 4. My Issues */}
        <Link
          href="/my-issues"
          className={`flex flex-col items-center justify-center flex-1 py-1.5 touch-target relative ${
            pathname === '/my-issues' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="relative">
            <ListChecks className="w-5 h-5 mb-0.5" />
            {needsConfirmationCount > 0 && (
              <span className="absolute -top-1 -right-2.5 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                {needsConfirmationCount}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-tight">{t('nav.my_issues')}</span>
        </Link>

        {/* 5. Profile */}
        <Link
          href="/profile"
          className={`flex flex-col items-center justify-center flex-1 py-1.5 touch-target ${
            pathname === '/profile' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] leading-tight">{t('nav.profile')}</span>
        </Link>
      </div>
    </nav>
  );
}
