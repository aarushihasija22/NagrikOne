'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation, LANGUAGES } from '@/lib/i18n';
import { User, Award, Bell, Globe, Smartphone, CheckCircle, Clock, ShieldCheck, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface Badge {
  id: string;
  name: string;
  desc: string;
  icon: string;
  earned: boolean;
  progress: string;
}

interface ProfileData {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  ward: string;
  points: number;
  level: string;
  stats: {
    reportsSubmitted: number;
    duplicatesSupported: number;
    resolutionsConfirmed: number;
  };
  badges: Badge[];
}

interface SandboxLog {
  id: string;
  timestamp: string;
  channel: 'sms' | 'whatsapp';
  recipient: string;
  event: string;
  title: string;
  body: string;
  status: string;
}

export default function ProfilePage() {
  const { language, setLanguage } = useTranslation();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSandboxOpen, setIsSandboxOpen] = useState<boolean>(false);
  const [sandboxLogs, setSandboxLogs] = useState<SandboxLog[]>([]);

  useEffect(() => {
    async function loadProfile() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const session = sessionData?.session;
        const url = session?.user?.id ? `/api/profile?userId=${session.user.id}` : '/api/profile';
        const res = await fetch(url, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          setProfile(data.profile);
        }
      } catch (err) {
        console.error('Failed to load profile:', err);
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  const openSandboxLogs = async () => {
    try {
      const res = await fetch('/api/notifications/sandbox-logs');
      if (res.ok) {
        const data = await res.json();
        setSandboxLogs(data.logs || []);
      }
    } catch {}
    setIsSandboxOpen(true);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 w-full space-y-6">
      {/* 1. Header Profile Card */}
      <div className="card-nagrik p-6 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-xl shadow-xs shrink-0">
            <User className="w-8 h-8 text-[#F59E0B]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {profile?.name || 'Active Citizen'}
            </h1>
            <p className="text-xs text-slate-500">
              {profile?.ward || 'Ward 12 • DLF Phase 4, Gurugram'} &bull; {profile?.phone || '+91 98765 43210'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-[#D97706] border border-amber-200">
                {profile?.level || 'Level 2: Neighborhood Watch'}
              </span>
              <span className="text-xs font-bold text-[#1E3A8A] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                ⭐ {profile?.points ?? 35} Civic Points
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await supabase.auth.signOut();
                  } catch {}
                  window.location.href = '/login';
                }}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>

        {/* Quick Stats Summary */}
        <div className="grid grid-cols-3 gap-2 w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 text-center">
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
            <div className="text-sm font-bold text-slate-800">
              {profile?.stats.reportsSubmitted ?? 1}
            </div>
            <div className="text-[10px] text-slate-500">Reports</div>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
            <div className="text-sm font-bold text-slate-800">
              {profile?.stats.duplicatesSupported ?? 3}
            </div>
            <div className="text-[10px] text-slate-500">Supports</div>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
            <div className="text-sm font-bold text-slate-800">
              {profile?.stats.resolutionsConfirmed ?? 2}
            </div>
            <div className="text-[10px] text-slate-500">Verified</div>
          </div>
        </div>
      </div>

      {/* 2. Gamification Badges */}
      <div className="card-nagrik p-6 bg-white">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#F59E0B]" />
            <h2 className="text-base font-bold text-slate-900">Earned Civic Badges</h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {profile?.badges.filter((b) => b.earned).length || 2} of {profile?.badges.length || 4} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(profile?.badges || [
            { id: 'first_report', name: 'First Report', desc: 'Submitted verified issue (+10 pts)', icon: '🥇', earned: true, progress: '1/1' },
            { id: 'neighborhood_watch', name: 'Neighborhood Watch', desc: 'Supported 3 duplicates (+5 pts each)', icon: '🛡️', earned: true, progress: '3/3' },
            { id: 'fix_verifier', name: 'Fix Verifier', desc: 'Confirmed 2 verified repairs (+5 pts each)', icon: '✅', earned: true, progress: '2/2' },
            { id: 'civic_champion', name: 'Civic Champion', desc: 'Reach 50+ total civic points', icon: '⭐', earned: false, progress: '35/50' },
          ]).map((b) => (
            <div
              key={b.id}
              className={`p-3.5 rounded-lg border flex items-center justify-between transition-all ${
                b.earned
                  ? 'border-amber-200 bg-amber-50/40 shadow-2xs'
                  : 'border-slate-200 bg-slate-50/70 opacity-60'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-3xl shrink-0">{b.icon}</span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900">{b.name}</span>
                    {b.earned && (
                      <span className="px-1.5 py-0.2 text-[9px] font-bold bg-amber-100 text-amber-800 rounded-sm">
                        Earned
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 block leading-tight mt-0.5">
                    {b.desc}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0 pl-2">
                <span className="text-[10px] font-mono text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {b.progress}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Non-farmable policy note */}
        <div className="mt-4 p-3 bg-blue-50/70 rounded-lg border border-blue-100 flex items-start gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
          <span>
            <strong>Anti-Farming Policy:</strong> Points are awarded only for verified actions (+10 for report, +5 for duplicate support, +5 for confirming a fix). Duplicate votes or confirmations on the same issue are strictly blocked.
          </span>
        </div>
      </div>

      {/* 3. Language Preferences */}
      <div className="card-nagrik p-6 bg-white">
        <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
          <Globe className="w-5 h-5 text-[#1E3A8A]" />
          <h2 className="text-base font-bold text-slate-900">Language Preference (भाषा)</h2>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Choose your primary language. Navigation, issue categories, and AI priority reasoning sentences update instantly.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => setLanguage(lang.code)}
              className={`p-3 rounded-lg border text-left transition-all ${
                language === lang.code
                  ? 'border-[#1E3A8A] bg-blue-50/70 font-bold text-[#1E3A8A] ring-1 ring-[#1E3A8A]'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-medium'
              }`}
            >
              <div className="text-sm">{lang.nativeName}</div>
              <div className="text-xs text-slate-400 font-normal">{lang.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Notification Channels */}
      <div className="card-nagrik p-6 bg-white">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#1E3A8A]" />
            <h2 className="text-base font-bold text-slate-900">Notification Channels</h2>
          </div>
          <button
            onClick={openSandboxLogs}
            className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
          >
            <Smartphone className="w-3.5 h-3.5" /> View Sandbox Logs
          </button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200">
            <div>
              <span className="font-semibold text-slate-800 block">In-App Alerts</span>
              <span className="text-xs text-slate-500">Status transitions, assignment, and verification prompts</span>
            </div>
            <span className="text-xs font-bold text-[#16A34A] bg-green-50 px-2 py-1 rounded">Active</span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200">
            <div>
              <span className="font-semibold text-slate-800 block">Email Alerts (Resend API)</span>
              <span className="text-xs text-slate-500">Critical SLA escalation and resolution confirmations</span>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded">Live Adapter</span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200">
            <div>
              <span className="font-semibold text-slate-800 block">Telegram Bot Alerts</span>
              <span className="text-xs text-slate-500">Real-time instant messaging alerts via Telegram Bot</span>
            </div>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded">Live Adapter</span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200">
            <div>
              <span className="font-semibold text-slate-800 block">SMS & WhatsApp Alerts</span>
              <span className="text-xs text-slate-500">Sandbox mock environment (telecom registration needed for live SMS)</span>
            </div>
            <button
              onClick={openSandboxLogs}
              className="text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded border border-amber-200 transition-colors"
            >
              Inspect Logs
            </button>
          </div>
        </div>
      </div>

      {/* Dev Sandbox SMS & WhatsApp Modal */}
      {isSandboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-semibold text-sm">SMS & WhatsApp Sandbox Dev Logs</h3>
                  <p className="text-[11px] text-slate-300">
                    SMS & WhatsApp mock sandbox • Live outgoing alerts
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSandboxOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3 bg-slate-50 font-mono text-xs">
              {sandboxLogs.length === 0 ? (
                <div className="text-center py-12 text-slate-500 font-sans">
                  No sandbox messages recorded yet.
                </div>
              ) : (
                sandboxLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 bg-white rounded-lg border border-slate-200 shadow-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            log.channel === 'whatsapp'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {log.channel === 'whatsapp' ? '💬 WhatsApp' : '📱 SMS'}
                        </span>
                        <span className="text-[11px] text-slate-600 font-sans">
                          To: <strong className="text-slate-900">{log.recipient}</strong>
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-md border border-slate-100 text-slate-800 whitespace-pre-wrap font-sans text-xs">
                      {log.body}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-sans">
                      <span>Event: <strong className="capitalize">{log.event}</strong></span>
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        ● Delivered (Sandbox)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end">
              <button
                onClick={() => setIsSandboxOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#1E3A8A] text-white rounded-md hover:bg-blue-700 font-sans"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer notice */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>Prototype with demo data</span> &bull; <span>Citizen Profile & Gamification Ledger</span>
      </footer>
    </div>
  );
}
