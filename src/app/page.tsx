'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslation } from '@/lib/i18n';
import { LanguageDropdown } from '@/components/layout/LanguageDropdown';
import {
  ShieldAlert,
  ArrowRight,
  MapPin,
  Camera,
  CheckCircle2,
  TrendingUp,
  FileCheck,
  Scale,
  CopyPlus,
  Compass,
  Clock,
  Layers,
  ListChecks
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useConfirmationBadge } from '@/context/ConfirmationBadgeContext';

export default function HomePage() {
  const { t } = useTranslation();

  const [liveStats, setLiveStats] = React.useState({
    reported: 3,
    resolved: 2,
    avgHours: 24,
    reopenRate: 0.0,
    activeIssues: 1
  });
  const { needsConfirmationCount, setNeedsConfirmationCount } = useConfirmationBadge();
  const [isLoggedIn, setIsLoggedIn] = React.useState(false);

  React.useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;
        setIsLoggedIn(Boolean(session));
      } catch (e) {
        if (isMounted) setIsLoggedIn(false);
      }
    }

    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      setIsLoggedIn(Boolean(session));
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch {}
    setIsLoggedIn(false);
    setNeedsConfirmationCount(0);
  };

  React.useEffect(() => {
    fetch('/api/scoreboard')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.summary) {
          const rep = data.summary.totalReported ?? 0;
          const resCount = data.summary.totalResolved ?? 0;
          const avgH = data.summary.cityAvgResolutionHours ?? 24;
          const reRate = data.summary.cityReopenRate ?? 0;
          const active = Math.max(0, rep - resCount);
          setLiveStats({
            reported: rep,
            resolved: resCount,
            avgHours: avgH,
            reopenRate: reRate,
            activeIssues: active
          });
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="flex flex-col w-full">
      {/* Mobile Top Header (with Logo and Language Switcher) */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#1E3A8A] flex items-center justify-center text-white">
            <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <span className="font-bold text-base text-slate-900 tracking-tight">
            NagrikOne
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-semibold text-red-600 hover:text-red-700 px-2 py-1 rounded"
            >
              {t('nav.logout')}
            </button>
          ) : (
            <Link
              href="/login"
              className="text-xs font-semibold text-[#1E3A8A] px-2 py-1"
            >
              {t('nav.login')}
            </Link>
          )}
          <LanguageDropdown />
        </div>
      </div>

      {/* 1. Hero Section */}
      <section className="bg-gradient-to-b from-blue-50/60 to-transparent py-10 md:py-16 border-b border-slate-200/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7 flex flex-col items-start">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/80 border border-blue-200 text-[#1E3A8A] text-xs font-semibold mb-4">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse"></span>
                <span>{t('hero.live_indicator')}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
                {t('app.tagline')}
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                {t('app.pitch')}
              </p>

              {/* CTAs */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/report"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-white bg-[#1E3A8A] hover:bg-[#1D4ED8] font-semibold text-base shadow-sm transition-all active:scale-95 touch-target"
                >
                  <span>{t('hero.cta_report')}</span>
                  <ArrowRight className="w-5 h-5 text-[#F59E0B]" />
                </Link>

                <Link
                  href={isLoggedIn ? '/my-issues' : '/login?redirect=/my-issues'}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 font-semibold text-base shadow-xs transition-colors touch-target relative"
                >
                  <ListChecks className="w-5 h-5 text-[#1E3A8A]" />
                  <span>{t('hero.cta_track_issues')}</span>
                  {needsConfirmationCount > 0 && (
                    <span className="inline-flex items-center justify-center px-2 py-0.5 text-xs font-extrabold bg-amber-500 text-white rounded-full ml-1">
                      {needsConfirmationCount}
                    </span>
                  )}
                </Link>
              </div>
            </div>

            {/* Right Mini Map Preview Card */}
            <div className="lg:col-span-5">
              <div className="card-nagrik p-4 bg-white shadow-md">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#1E3A8A]" />
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      {t('home.city_hotspots')}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#16A34A] bg-green-50 px-2 py-0.5 rounded border border-green-200">
                    {liveStats.activeIssues} {t('home.issues_active')}
                  </span>
                </div>

                <div className="mt-3 relative h-48 sm:h-56 w-full rounded-lg bg-slate-100 overflow-hidden border border-slate-200 flex items-center justify-center">
                  <div className="absolute inset-0 opacity-80 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px]"></div>
                  
                  {/* Worked Example Pin */}
                  <div className="relative z-10 flex flex-col items-center animate-bounce">
                    <div className="px-2 py-1 rounded bg-[#DC2626] text-white text-[10px] font-bold shadow-md flex items-center gap-1">
                      <span>{t('categories.pothole')}</span>
                      <span className="bg-white/20 px-1 rounded">Score 73</span>
                    </div>
                    <div className="w-3 h-3 bg-[#DC2626] rotate-45 -mt-1.5 shadow-xs"></div>
                  </div>

                  <div className="absolute bottom-2 left-2 right-2 bg-white/90 backdrop-blur-xs p-2 rounded text-[11px] text-slate-600 border border-slate-200 shadow-xs flex items-center justify-between">
                    <span>{t('home.worked_example_label')}</span>
                    <span className="font-bold text-[#DC2626]">{t('priority.high')}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2 text-center">
                  <Link
                    href="/map"
                    className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    {t('home.open_map')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Stats Strip */}
      <section className="bg-white border-b border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            <div className="pt-2 md:pt-0 text-center">
              <span className="block text-2xl sm:text-3xl font-extrabold text-[#1E3A8A]">
                {liveStats.reported}
              </span>
              <span className="block text-xs sm:text-sm font-medium text-slate-500 mt-1">
                {t('stats.reported')}
              </span>
            </div>

            <div className="pt-2 md:pt-0 md:pl-8 text-center">
              <span className="block text-2xl sm:text-3xl font-extrabold text-[#16A34A]">
                {liveStats.resolved}
              </span>
              <span className="block text-xs sm:text-sm font-medium text-slate-500 mt-1">
                {t('stats.resolved')}
              </span>
            </div>

            <div className="pt-2 md:pt-0 md:pl-8 text-center">
              <span className="block text-2xl sm:text-3xl font-extrabold text-slate-800">
                {liveStats.avgHours} h
              </span>
              <span className="block text-xs sm:text-sm font-medium text-slate-500 mt-1">
                {t('stats.avg_time')}
              </span>
            </div>

            <div className="pt-2 md:pt-0 md:pl-8 text-center">
              <span className="block text-2xl sm:text-3xl font-extrabold text-[#F59E0B]">
                {liveStats.reopenRate}%
              </span>
              <span className="block text-xs sm:text-sm font-medium text-slate-500 mt-1">
                {t('stats.reopen_rate')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. How It Works (4 Steps) */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {t('how_it_works.title')}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Step 1 */}
            <div className="card-nagrik p-5 flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#1E3A8A] flex items-center justify-center mb-4">
                <Camera className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                {t('how_it_works.step1_title')}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('how_it_works.step1_desc')}
              </p>
            </div>

            {/* Step 2 */}
            <div className="card-nagrik p-5 flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-[#F59E0B] flex items-center justify-center mb-4">
                <Scale className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                {t('how_it_works.step2_title')}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('how_it_works.step2_desc')}
              </p>
            </div>

            {/* Step 3 */}
            <div className="card-nagrik p-5 flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#1E3A8A] flex items-center justify-center mb-4">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                {t('how_it_works.step3_title')}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('how_it_works.step3_desc')}
              </p>
            </div>

            {/* Step 4 */}
            <div className="card-nagrik p-5 flex flex-col">
              <div className="w-10 h-10 rounded-lg bg-green-50 text-[#16A34A] flex items-center justify-center mb-4">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                {t('how_it_works.step4_title')}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('how_it_works.step4_desc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Why NagrikOne (3 Gaps Closed) */}
      <section className="bg-slate-100/70 py-12 md:py-16 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {t('why.title')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="card-nagrik p-6 bg-white">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-md bg-blue-100 text-[#1E3A8A] flex items-center justify-center">
                  <Scale className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-slate-900">
                  {t('why.card1_title')}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('why.card1_desc')}
              </p>
            </div>

            <div className="card-nagrik p-6 bg-white">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-md bg-amber-100 text-[#D97706] flex items-center justify-center">
                  <CopyPlus className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-slate-900">
                  {t('why.card2_title')}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('why.card2_desc')}
              </p>
            </div>

            <div className="card-nagrik p-6 bg-white">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-md bg-green-100 text-[#16A34A] flex items-center justify-center">
                  <FileCheck className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-slate-900">
                  {t('why.card3_title')}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('why.card3_desc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Recently Resolved (Before / After Evidence) */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                {t('recently_resolved.title')}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {t('recently_resolved.subtitle')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1 */}
            <div className="card-nagrik overflow-hidden">
              <div className="relative h-48 w-full bg-slate-200">
                <img
                  src="/seed/photos/pothole.jpg"
                  alt="Before fix"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#DC2626] text-white">
                  {t('recently_resolved.card1_badge_before')}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#16A34A] text-white">
                  {t('recently_resolved.card1_badge_after')}
                </span>
              </div>
              <div className="p-4">
                <span className="text-xs font-semibold text-slate-500">DLF Phase 4, Gurugram</span>
                <h4 className="font-bold text-sm text-slate-900 mt-1">
                  {t('recently_resolved.card1_title')}
                </h4>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2">
                  <span>{t('recently_resolved.card1_time')}</span>
                  <span className="text-[#16A34A] font-medium">{t('recently_resolved.card1_verified')}</span>
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="card-nagrik overflow-hidden">
              <div className="relative h-48 w-full bg-slate-200">
                <img
                  src="/seed/photos/garbage.jpg"
                  alt="Garbage dump cleared"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#DC2626] text-white">
                  {t('recently_resolved.card2_badge_before')}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#16A34A] text-white">
                  {t('recently_resolved.card2_badge_after')}
                </span>
              </div>
              <div className="p-4">
                <span className="text-xs font-semibold text-slate-500">Sector 29 Market, Gurugram</span>
                <h4 className="font-bold text-sm text-slate-900 mt-1">
                  {t('recently_resolved.card2_title')}
                </h4>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2">
                  <span>{t('recently_resolved.card2_time')}</span>
                  <span className="text-[#16A34A] font-medium">{t('recently_resolved.card2_verified')}</span>
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="card-nagrik overflow-hidden">
              <div className="relative h-48 w-full bg-slate-200">
                <img
                  src="/seed/photos/broken_streetlight.jpg"
                  alt="Streetlight restored"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#DC2626] text-white">
                  {t('recently_resolved.card3_badge_before')}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-[11px] font-bold bg-[#16A34A] text-white">
                  {t('recently_resolved.card3_badge_after')}
                </span>
              </div>
              <div className="p-4">
                <span className="text-xs font-semibold text-slate-500">Sushant Lok 1, Gurugram</span>
                <h4 className="font-bold text-sm text-slate-900 mt-1">
                  {t('recently_resolved.card3_title')}
                </h4>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2">
                  <span>{t('recently_resolved.card3_time')}</span>
                  <span className="text-[#16A34A] font-medium">{t('recently_resolved.card3_verified')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Open Formula Teaser */}
      <section className="bg-blue-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center max-w-3xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t('scoring_teaser.title')}
          </h2>
          <p className="mt-3 text-blue-100 text-base leading-relaxed">
            {t('scoring_teaser.desc')}
          </p>
          <div className="mt-6">
            <Link
              href="/how-scoring-works"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 font-bold text-sm shadow-md transition-colors"
            >
              <span>{t('scoring_teaser.button')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 7. Footer */}
      <footer className="bg-slate-900 text-slate-400 py-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white text-sm">NagrikOne</span>
            <span>&bull;</span>
            <span>{t('footer.built_for')}</span>
          </div>
          <div className="text-center md:text-right max-w-xl text-slate-400">
            {t('footer.honest_notice')}
          </div>
        </div>
      </footer>
    </div>
  );
}
