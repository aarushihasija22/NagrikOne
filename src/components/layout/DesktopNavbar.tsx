'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { LanguageDropdown } from './LanguageDropdown';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { ShieldCheck, User, LogOut } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useConfirmationBadge } from '@/context/ConfirmationBadgeContext';

export function DesktopNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const { needsConfirmationCount, setNeedsConfirmationCount } = useConfirmationBadge();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;
        if (session) {
          setIsLoggedIn(true);
          setUserEmail(session.user?.email || null);
        } else {
          setIsLoggedIn(false);
          setUserEmail(null);
        }
      } catch (err) {
        if (isMounted) {
          setIsLoggedIn(false);
          setUserEmail(null);
        }
      }
    }

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      if (session) {
        setIsLoggedIn(true);
        setUserEmail(session.user?.email || null);
      } else {
        setIsLoggedIn(false);
        setUserEmail(null);
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Sign out error:', err);
    }
    setIsLoggedIn(false);
    setUserEmail(null);
    setNeedsConfirmationCount(0);
    router.push('/login');
  };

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
                href="/my-issues"
                className={`px-3 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                  pathname === '/my-issues'
                    ? 'text-[#1E3A8A] bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span>{t('nav.my_issues')}</span>
                {needsConfirmationCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                    {needsConfirmationCount}
                  </span>
                )}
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

            {isLoggedIn ? (
              <div className="flex items-center gap-1.5 pl-1">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-[#1E3A8A] px-2.5 py-1.5 rounded-md hover:bg-slate-50 transition-colors"
                  title={userEmail || 'Profile'}
                >
                  <User className="w-4 h-4 text-[#1E3A8A]" />
                  <span>{t('nav.profile')}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:text-red-700 px-2 py-1.5 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('nav.logout')}</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="text-sm font-medium text-slate-700 hover:text-[#1E3A8A] px-2 py-1.5"
              >
                {t('nav.login')}
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
