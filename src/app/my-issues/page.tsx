'use client';

import React, { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useConfirmationBadge } from '@/context/ConfirmationBadgeContext';
import BeforeAfterSlider from '@/components/ui/BeforeAfterSlider';
import ProofOfResolution from '@/components/issues/ProofOfResolution';
import {
  MapPin,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronUp,
  Camera,
  ShieldCheck,
  User,
  ShieldAlert,
  ArrowRight,
  Filter,
  FileText,
  AlertCircle
} from 'lucide-react';

interface TimelineEvent {
  id: string;
  role: 'citizen' | 'officer' | 'admin' | 'system';
  type: string;
  note: string;
  created_at: string;
}

interface IssueItem {
  id: string;
  category: string;
  severity_level: string;
  description: string;
  address: string;
  ward_name: string;
  department_name: string;
  status: string;
  score: number;
  priority_band: string;
  score_breakdown?: any;
  reasons_text?: string;
  reopen_count: number;
  is_anonymous: boolean;
  is_merged_report: boolean;
  photo_url?: string | null;
  after_photo_url?: string | null;
  lat: number;
  lng: number;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
  needs_confirmation: boolean;
  user_confirmed: boolean;
  user_confirmation_fixed: boolean | null;
  days_left_to_verify: number;
  display_status?: string;
  confirmation_status?: 'awaiting_confirmation' | 'confirmed_fixed' | 'reopened_by_citizen' | null;
  resolving_officer_name?: string | null;
  timeline: TimelineEvent[];
}

const STEP_LABELS = [
  { id: 'reported', label: 'Reported' },
  { id: 'verified', label: 'Verified' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'resolved', label: 'Resolved' },
];

export default function MyIssuesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 py-12 text-center text-slate-400">
          Loading tracked issues...
        </div>
      }
    >
      <MyIssuesContent />
    </React.Suspense>
  );
}

function MyIssuesContent() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusId = searchParams.get('focus');

  const [loading, setLoading] = useState(true);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const { needsConfirmationCount, setNeedsConfirmationCount } = useConfirmationBadge();
  const [filter, setFilter] = useState<'all' | 'open' | 'needs_confirmation' | 'resolved_closed'>('all');
  const [expandedTimeline, setExpandedTimeline] = useState<Record<string, boolean>>({});
  const [disputeFormOpen, setDisputeFormOpen] = useState<Record<string, boolean>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [actionMessage, setActionMessage] = useState<Record<string, string>>({});

  // 1. Session check: redirect to /login if logged out
  useEffect(() => {
    let isMounted = true;

    async function initAuth() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();

        if ((error || !session) && isMounted) {
          router.push('/login?redirect=/my-issues');
          return;
        }
        if (session && isMounted) {
          setSessionToken(session.access_token);
          loadIssues(session.access_token);
        }
      } catch (err) {
        console.error('Session check failed:', err);
        if (isMounted) router.push('/login?redirect=/my-issues');
      }
    }

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      if (session) {
        setSessionToken(session.access_token);
        loadIssues(session.access_token);
      } else {
        setSessionToken(null);
        setIssues([]);
        router.push('/login?redirect=/my-issues');
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [router]);

  // Tab focus & visibility change listener to refresh issues automatically when returning to tab
  useEffect(() => {
    const handleFocus = () => {
      if (sessionToken) {
        loadIssues(sessionToken);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && sessionToken) {
        loadIssues(sessionToken);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [sessionToken]);

  // 2. Fetch issues from server-side filtered /api/my-issues
  async function loadIssues(token: string) {
    setLoading(true);
    try {
      const res = await fetch('/api/my-issues', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        router.push('/login?redirect=/my-issues');
        return;
      }
      const data = await res.json();
      if (data.issues) {
        setIssues(data.issues);
        setNeedsConfirmationCount(data.needs_my_confirmation || 0);

        // Auto-expand focused issue if focus param exists
        if (focusId) {
          setExpandedTimeline((prev) => ({ ...prev, [focusId]: true }));
        }
      }
    } catch (e) {
      console.error('Error fetching my-issues:', e);
    } finally {
      setLoading(false);
    }
  }

  // Handle Confirm ("Yes, it's fixed")
  async function handleConfirm(issueId: string) {
    if (!sessionToken) return;
    setActionLoading((prev) => ({ ...prev, [issueId]: true }));
    try {
      const res = await fetch(`/api/issues/${issueId}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ fixed: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Confirmation failed');

      setActionMessage((prev) => ({
        ...prev,
        [issueId]: 'Resolution Confirmed! Issue officially closed (+5 points awarded).',
      }));

      // Update state locally
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: 'closed',
                needs_confirmation: false,
                user_confirmed: true,
                user_confirmation_fixed: true,
                timeline: [
                  ...i.timeline,
                  {
                    id: `conf_${Date.now()}`,
                    role: 'citizen',
                    type: 'closed',
                    note: 'Original reporter confirmed satisfactory resolution. Issue officially closed.',
                    created_at: new Date().toISOString(),
                  },
                ],
              }
            : i
        )
      );
      setNeedsConfirmationCount((c) => Math.max(0, c - 1));
      window.dispatchEvent(new CustomEvent('nagrikone:confirmation_updated'));
    } catch (err: any) {
      alert(err.message || 'Error confirming fix');
    } finally {
      setActionLoading((prev) => ({ ...prev, [issueId]: false }));
    }
  }

  // Handle Dispute ("No, still broken")
  async function handleDispute(issueId: string) {
    if (!sessionToken) return;
    setActionLoading((prev) => ({ ...prev, [issueId]: true }));
    try {
      const notes = disputeNotes[issueId] || '';
      const res = await fetch(`/api/issues/${issueId}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          fixed: false,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispute failed');

      setActionMessage((prev) => ({
        ...prev,
        [issueId]: `Issue disputed and reopened with +${data.scoreBoost || 5} priority boost.`,
      }));
      setDisputeFormOpen((prev) => ({ ...prev, [issueId]: false }));

      // Update state locally
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: 'reopened',
                score: data.newScore || (i.score + 5),
                reopen_count: data.reopenCount || (i.reopen_count + 1),
                needs_confirmation: false,
                user_confirmed: true,
                user_confirmation_fixed: false,
                timeline: [
                  ...i.timeline,
                  {
                    id: `disp_${Date.now()}`,
                    role: 'citizen',
                    type: 'reopened',
                    note: notes ? `Citizen disputed resolution: "${notes}". Reopened.` : 'Citizen disputed resolution. Reopened.',
                    created_at: new Date().toISOString(),
                  },
                ],
              }
            : i
        )
      );
      setNeedsConfirmationCount((c) => Math.max(0, c - 1));
      window.dispatchEvent(new CustomEvent('nagrikone:confirmation_updated'));
    } catch (err: any) {
      alert(err.message || 'Error submitting dispute');
    } finally {
      setActionLoading((prev) => ({ ...prev, [issueId]: false }));
    }
  }

  // Filter logic
  const filteredIssues = issues.filter((issue) => {
    if (filter === 'open') {
      return issue.status !== 'resolved' && issue.status !== 'closed';
    }
    if (filter === 'needs_confirmation') {
      return issue.needs_confirmation;
    }
    if (filter === 'resolved_closed') {
      return issue.status === 'resolved' || issue.status === 'closed';
    }
    return true;
  });

  const getActorBadge = (role: string) => {
    switch (role) {
      case 'citizen':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-[#1E3A8A] border border-blue-200">Citizen</span>;
      case 'officer':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">Officer</span>;
      case 'admin':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300">Admin</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">System</span>;
    }
  };

  const getStatusBadge = (status: string, reopenCount: number, confirmationStatus?: string | null) => {
    if (status === 'closed' || confirmationStatus === 'confirmed_fixed') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
          <span>Confirmed fixed</span>
        </span>
      );
    }
    if (status === 'reopened' || confirmationStatus === 'reopened_by_citizen') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-300 flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5 text-rose-700" />
          <span>Reopened by citizen {reopenCount > 1 ? `(${reopenCount}x)` : ''}</span>
        </span>
      );
    }
    if (status === 'resolved' || confirmationStatus === 'awaiting_confirmation') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-amber-700" />
          <span>Awaiting citizen confirmation</span>
        </span>
      );
    }
    switch (status) {
      case 'in_progress':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-900 border border-blue-300">
            In Progress
          </span>
        );
      case 'assigned':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
            Assigned
          </span>
        );
      case 'verified':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-100 text-cyan-900 border border-cyan-300">
            Verified
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
            Reported
          </span>
        );
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 w-full flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {t('nav.my_issues')}
            </h1>
            {needsConfirmationCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500 text-white animate-pulse">
                {needsConfirmationCount} need confirmation
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Track your submitted reports, monitor repair milestones, and verify completed fixes.
          </p>
        </div>
        <Link
          href="/report"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors self-start sm:self-auto touch-target"
        >
          <Plus className="w-4 h-4 text-[#F59E0B]" />
          <span>New Report</span>
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200 text-xs">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
            filter === 'all'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({issues.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('open')}
          className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
            filter === 'open'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Open ({issues.filter((i) => i.status !== 'resolved' && i.status !== 'closed').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('needs_confirmation')}
          className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
            filter === 'needs_confirmation'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Needs my confirmation</span>
          {needsConfirmationCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
              {needsConfirmationCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setFilter('resolved_closed')}
          className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
            filter === 'resolved_closed'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Resolved & Closed ({issues.filter((i) => i.status === 'resolved' || i.status === 'closed').length})
        </button>
      </div>

      {/* Issues List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 text-sm">
          <div className="w-8 h-8 border-3 border-[#1E3A8A] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p>Loading your tracked issues...</p>
        </div>
      ) : filteredIssues.length === 0 ? (
        <div className="card-nagrik p-10 bg-white text-center rounded-2xl border border-slate-200 space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">No issues in this view</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {filter === 'needs_confirmation'
              ? 'You do not have any resolved issues awaiting your on-site verification.'
              : 'You have not reported any civic issues under this category yet.'}
          </p>
          <Link
            href="/report"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] text-white text-xs font-bold rounded-lg shadow-xs mt-2"
          >
            <Plus className="w-4 h-4 text-[#F59E0B]" />
            <span>File a New Report</span>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredIssues.map((issue) => {
            const historyStatuses = new Set((issue.timeline || []).map((ev) => ev.type));
            const currentStepIdx = STEP_LABELS.findIndex((s) => s.id === issue.status);
            const activeStep =
              issue.status === 'closed'
                ? 4
                : currentStepIdx !== -1
                ? currentStepIdx
                : issue.status === 'reopened'
                ? 3
                : 0;
            const isTimelineOpen = Boolean(expandedTimeline[issue.id]);
            const isDisputeOpen = Boolean(disputeFormOpen[issue.id]);
            const isBusy = Boolean(actionLoading[issue.id]);
            const message = actionMessage[issue.id];

            return (
              <div
                key={issue.id}
                id={`issue-${issue.id}`}
                className={`card-nagrik p-5 bg-white border rounded-2xl shadow-xs space-y-4 transition-all ${
                  issue.id === focusId ? 'ring-2 ring-[#1E3A8A] border-transparent' : 'border-slate-200'
                }`}
              >
                {/* Header: Photo, Category, Address, Score, Status Chip */}
                <div className="flex gap-4 items-start">
                  {issue.photo_url ? (
                    <img
                      src={issue.photo_url}
                      alt={issue.category}
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                  ) : (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-slate-100 shrink-0 flex items-center justify-center text-xs text-slate-400 font-bold border border-slate-200">
                      <Camera className="w-6 h-6 text-slate-300" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E3A8A] px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                          {issue.category.replace('_', ' ')}
                        </span>
                        {issue.is_merged_report && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                            Merged Report
                          </span>
                        )}
                        {issue.is_anonymous && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            Name Hidden
                          </span>
                        )}
                      </div>
                      {getStatusBadge(issue.status, issue.reopen_count, issue.confirmation_status)}
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-1">
                      {issue.address}
                    </h3>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {issue.ward_name} &bull; {issue.department_name}
                    </p>

                    <div className="flex items-center gap-3 mt-2 text-xs text-slate-600">
                      <span className="font-extrabold text-slate-900">
                        Score {issue.score}
                        <span className="ml-1 font-semibold text-slate-500 text-[11px]">
                          ({issue.priority_band})
                        </span>
                      </span>
                      <span>&bull;</span>
                      <span className="text-slate-400 text-[11px]">
                        Updated {new Date(issue.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5-Step Full Status Stepper */}
                <div className="pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-5 gap-1 items-center text-center">
                    {STEP_LABELS.map((step, idx) => {
                      const isHistorical = historyStatuses.has(step.id);
                      const isCompleted =
                        issue.status === 'closed' ||
                        idx < activeStep ||
                        (idx <= activeStep && (isHistorical || currentStepIdx >= idx));
                      const isCurrent = idx === activeStep && issue.status !== 'closed';

                      return (
                        <div key={step.id} className="flex flex-col items-center">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                              isCompleted
                                ? 'bg-emerald-600 text-white'
                                : isCurrent
                                ? 'bg-[#1E3A8A] text-white ring-4 ring-blue-100'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          <span
                            className={`text-[10px] sm:text-xs font-semibold mt-1 leading-tight ${
                              isCurrent
                                ? 'text-[#1E3A8A] font-bold'
                                : isCompleted
                                ? 'text-slate-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Action Feedback Alert */}
                {message && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{message}</span>
                  </div>
                )}

                {/* PROOF OF RESOLUTION EXPERIENCE */}
                {(issue.status === 'resolved' || issue.status === 'closed' || issue.status === 'reopened' || Boolean(issue.after_photo_url)) && (
                  <ProofOfResolution
                    issueId={issue.id}
                    status={issue.status}
                    beforePhotoUrl={issue.photo_url}
                    afterPhotoUrl={issue.after_photo_url}
                    reportDate={issue.created_at}
                    resolvedDate={issue.resolved_at}
                    departmentName={issue.department_name}
                    officerName={issue.resolving_officer_name}
                    confirmationStatus={issue.confirmation_status}
                    userConfirmed={issue.user_confirmed}
                    userConfirmationFixed={issue.user_confirmation_fixed}
                    sessionToken={sessionToken}
                    onConfirmationUpdate={(action, newScore) => {
                      setIssues((prev) =>
                        prev.map((it) => {
                          if (it.id !== issue.id) return it;
                          return {
                            ...it,
                            status: action === 'fixed' ? 'closed' : 'reopened',
                            confirmation_status: action === 'fixed' ? 'confirmed_fixed' : 'reopened_by_citizen',
                            user_confirmed: true,
                            user_confirmation_fixed: action === 'fixed',
                            score: newScore ?? (action === 'disputed' ? it.score + 5 : it.score),
                            reopen_count: action === 'disputed' ? it.reopen_count + 1 : it.reopen_count,
                          };
                        })
                      );
                      if (sessionToken) loadIssues(sessionToken);
                    }}
                  />
                )}

                {/* Expandable Timeline Section */}
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setExpandedTimeline((prev) => ({ ...prev, [issue.id]: !prev[issue.id] }))}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors py-1"
                  >
                    <span>View History & Events ({issue.timeline.length})</span>
                    {isTimelineOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {isTimelineOpen && (
                    <div className="mt-3 space-y-2 pl-2 border-l-2 border-slate-200 animate-in fade-in">
                      {issue.timeline.map((ev) => (
                        <div key={ev.id} className="relative pl-3 text-xs space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 capitalize text-xs">
                              {ev.type?.replace('_', ' ')}
                            </span>
                            {getActorBadge(ev.role)}
                            <span className="text-[11px] text-slate-400">
                              {new Date(ev.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-700 font-medium text-xs mt-0.5">
                            {ev.note}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Footer: Detail Link */}
                <div className="pt-1 flex items-center justify-between text-xs">
                  <Link
                    href={`/issues/${issue.id}`}
                    className="font-bold text-[#1E3A8A] hover:underline flex items-center gap-1"
                  >
                    <span>Full Issue Details & Map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
