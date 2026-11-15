'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import BeforeAfterSlider from '@/components/ui/BeforeAfterSlider';
import {
  ArrowLeft,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ThumbsUp,
  Bookmark,
  Share2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Camera,
  Layers,
  ChevronRight,
  TrendingUp,
  FileCheck,
  User,
  ShieldCheck,
  Cpu,
  Check
} from 'lucide-react';

export default function IssueDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const { t } = useTranslation();

  const [issue, setIssue] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [upvoting, setUpvoting] = useState<boolean>(false);
  const [hasUpvoted, setHasUpvoted] = useState<boolean>(false);
  const [isFollowing, setIsFollowing] = useState<boolean>(false);
  const [scoreBoostAnim, setScoreBoostAnim] = useState<number | null>(null);
  const [confirmedStatus, setConfirmedStatus] = useState<'fixed' | 'disputed' | null>(null);
  const [isConfirming, setIsConfirming] = useState<boolean>(false);

  const fetchIssue = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/issues/${id}`);
      const data = await res.json();
      if (data.issue) {
        setIssue(data.issue);
      }
    } catch (err) {
      console.error('Error fetching issue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssue();
  }, [id]);

  const handleUpvote = async () => {
    if (upvoting || !id) return;
    setUpvoting(true);

    try {
      const res = await fetch(`/api/issues/${id}/upvote`, {
        method: 'POST',
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Upvote failed');

      const boost = data.newScore - (issue.priority_score || issue.score || 0);
      setScoreBoostAnim(boost > 0 ? boost : 1);

      // Update local state with the visibly raised score!
      setIssue((prev: any) => ({
        ...prev,
        priority_score: data.newScore,
        score: data.newScore,
        unique_reporters: data.uniqueReporters,
        priority_band: data.priorityBand,
        reasons_text: data.reasonsText,
      }));

      setHasUpvoted(true);
      setTimeout(() => setScoreBoostAnim(null), 4000);
    } catch (err: any) {
      alert('Upvote: ' + err.message);
    } finally {
      setUpvoting(false);
    }
  };

  const handleConfirmFix = async (isFixed: boolean) => {
    if (isConfirming || !id) return;
    setIsConfirming(true);
    try {
      const res = await fetch(`/api/issues/${id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixed: isFixed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Confirmation failed');

      setConfirmedStatus(isFixed ? 'fixed' : 'disputed');
      if (!isFixed && data.newScore) {
        setIssue((prev: any) => ({
          ...prev,
          status: 'reopened',
          score: data.newScore,
          priority_score: data.newScore,
        }));
        setScoreBoostAnim(5);
        setTimeout(() => setScoreBoostAnim(null), 3000);
      }
    } catch (err: any) {
      alert('Error recording confirmation: ' + err.message);
    } finally {
      setIsConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-slate-500">
        <div className="w-8 h-8 border-3 border-[#1E3A8A] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm">{t('issue.loading')}</p>
      </div>
    );
  }

  if (!issue) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-2" />
        <h2 className="text-lg font-bold text-slate-900">{t('issue.not_found')}</h2>
        <p className="text-xs text-slate-500 mt-1">{t('issue.not_found_desc')}</p>
        <Link
          href="/map"
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] text-white text-xs font-bold rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('issue.back_to_map')}</span>
        </Link>
      </div>
    );
  }

  const score = issue.priority_score || issue.score || 0;
  const isHigh = score >= 70;
  const isMed = score >= 40 && score < 70;
  const band = issue.priority_band || (isHigh ? 'High' : isMed ? 'Medium' : 'Low');

  // Status Stepper Steps
  const steps = [
    { id: 'reported', label: 'Reported' },
    { id: 'verified', label: 'Verified' },
    { id: 'assigned', label: 'Assigned' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'resolved', label: 'Resolved' },
  ];

  const currentStepIndex = steps.findIndex((s) => s.id === issue.status);
  const activeIndex = currentStepIndex !== -1 ? currentStepIndex : issue.status === 'reopened' ? 3 : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 w-full flex flex-col gap-6">
      {/* Back button */}
      <div>
        <Link
          href="/map"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('issue.back_to_map')}</span>
        </Link>
      </div>

      {/* Main Header Card */}
      <div className="card-nagrik p-6 bg-white border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E3A8A] px-2.5 py-1 rounded bg-blue-50 border border-blue-200">
              {issue.category?.replace('_', ' ')}
            </span>
            <span className="text-xs font-bold text-slate-500 capitalize px-2 py-0.5 rounded bg-slate-100">
              {issue.severity_level || issue.severity || 'Moderate'}
            </span>
          </div>

          {/* Priority Score Pill */}
          <div className="flex items-center gap-2">
            {scoreBoostAnim && (
              <span className="text-xs font-extrabold text-[#16A34A] animate-bounce bg-green-50 px-2 py-0.5 rounded border border-green-200">
                +{scoreBoostAnim} pts boost!
              </span>
            )}
            <span
              className={`px-3 py-1 rounded-full text-xs font-black shadow-xs ${
                isHigh
                  ? 'bg-red-100 text-red-800 border border-red-300'
                  : isMed
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-green-100 text-green-800 border border-green-300'
              }`}
            >
              Priority Score: {score}/100 ({band})
            </span>
          </div>
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {issue.address || 'Gurugram Municipal Location'}
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-mono">
            Issue ID: #{issue.id} • {issue.ward_name}
          </p>
        </div>

        {/* Localized Plain-Language Reasoning */}
        <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A]">
            <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{t('issue.ranking_explanation')}</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-medium">
            {issue.reasons_text || 'Prioritized based on public road classification, community reports, and proximity.'}
          </p>
        </div>

        {/* Action Buttons: Upvote & Follow */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={upvoting || issue.status === 'resolved'}
            onClick={handleUpvote}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 ${
              hasUpvoted
                ? 'bg-green-600 text-white'
                : 'bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white disabled:opacity-50'
            }`}
          >
            <ThumbsUp className={`w-3.5 h-3.5 ${hasUpvoted ? 'fill-current' : ''}`} />
            <span>
              {hasUpvoted ? 'Supported' : "I'm Affected Too"} ({issue.unique_reporters || 1})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsFollowing(!isFollowing)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              isFollowing
                ? 'border-blue-300 bg-blue-50 text-[#1E3A8A]'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isFollowing ? 'fill-current' : ''}`} />
            <span>{isFollowing ? 'Subscribed' : 'Follow Updates'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (navigator.share) {
                navigator.share({
                  title: `Civic Issue: ${issue.category}`,
                  text: issue.reasons_text,
                  url: window.location.href,
                });
              } else {
                navigator.clipboard.writeText(window.location.href);
                alert('Issue link copied to clipboard!');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{t('issue.share')}</span>
          </button>
        </div>
      </div>

      {/* Visual Resolution Stepper Pipeline */}
      <div className="card-nagrik p-6 bg-white border border-slate-200 shadow-xs space-y-4">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Resolution Pipeline
        </h2>

        <div className="relative flex items-center justify-between">
          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-200 z-0" />
          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-[#1E3A8A] transition-all duration-500 z-0"
            style={{ width: `${(activeIndex / (steps.length - 1)) * 100}%` }}
          />

          {steps.map((st, i) => {
            const isCompleted = i <= activeIndex;
            const isCurrent = i === activeIndex;

            return (
              <div key={st.id} className="relative z-10 flex flex-col items-center">
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    isCompleted
                      ? 'bg-[#1E3A8A] text-white ring-4 ring-blue-100'
                      : 'bg-white border-2 border-slate-300 text-slate-400'
                  }`}
                >
                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                </div>
                <span
                  className={`text-[10px] sm:text-xs font-bold mt-1.5 ${
                    isCurrent ? 'text-[#1E3A8A]' : isCompleted ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  {st.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Citizen Resolution Confirmation Card (Section 10) */}
      {issue.status === 'resolved' && (
        <div className="card-nagrik p-5 bg-green-50/70 border-2 border-green-300 rounded-xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0" />
              <div>
                <h3 className="text-sm font-extrabold text-green-950">
                  {issue.verified_resolved || confirmedStatus === 'fixed'
                    ? 'Verified Resolved'
                    : 'Citizen Verification: Has this issue been fixed?'}
                </h3>
                <p className="text-xs text-green-800 mt-0.5">
                  {issue.verified_resolved || confirmedStatus === 'fixed'
                    ? 'This resolution has been verified on-site by citizens and confirmed closed.'
                    : 'The municipal department reported this issue resolved with photographic proof. Please verify on-site.'}
                </p>
              </div>
            </div>
            {(confirmedStatus || issue.verified_resolved) && (
              <span className="text-xs font-bold text-green-800 bg-green-100 px-2.5 py-1 rounded-full border border-green-300">
                Verified Resolved
              </span>
            )}
          </div>

          {!confirmedStatus && !issue.verified_resolved ? (
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-green-200">
              <button
                type="button"
                disabled={isConfirming}
                onClick={() => handleConfirmFix(true)}
                className="flex-1 py-2 px-4 rounded-lg bg-green-700 hover:bg-green-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>{t('issue.btn_fixed')}</span>
              </button>
              <button
                type="button"
                disabled={isConfirming}
                onClick={() => handleConfirmFix(false)}
                className="flex-1 py-2 px-4 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('issue.btn_broken')}</span>
              </button>
            </div>
          ) : (
            <p className="text-xs font-bold text-green-900 pt-1">
              {confirmedStatus === 'disputed'
                ? 'Dispute recorded. Issue has been reopened with a +5 priority score boost.'
                : 'Verified Resolved: Recorded and finalized on the municipal ledger.'}
            </p>
          )}
        </div>
      )}

      {/* Photo Proof Gallery (Before and After with Interactive Slider) */}
      <div className="card-nagrik p-6 bg-white border border-slate-200 shadow-xs space-y-4">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-slate-600" />
            <span>{t('issue.verification_proof')}</span>
          </div>
          {issue.after_photo_url && (
            <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded border border-green-200">
              Interactive Slider Active
            </span>
          )}
        </h2>

        {/* If resolved with both photos, show Interactive Before/After Slider */}
        {issue.photo_url && issue.after_photo_url ? (
          <div className="space-y-3">
            <BeforeAfterSlider
              beforeUrl={issue.photo_url}
              afterUrl={issue.after_photo_url}
              className="w-full max-h-[420px]"
            />
            <p className="text-center text-xs text-slate-500 font-medium">
              &larr; Drag slider handle left or right to compare Before and After repair states &rarr;
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Before Photo */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 block">
                Citizen Before-Photo (Verified at Report)
              </span>
              {issue.photo_url ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-100 aspect-video">
                  <img
                    src={issue.photo_url}
                    alt="Citizen report photo"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 aspect-video flex items-center justify-center text-xs text-slate-400">
                  No photo attached
                </div>
              )}
            </div>

            {/* After Photo (Proof of work) */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 block">
                Officer After-Photo (Resolution Proof)
              </span>
              {issue.after_photo_url ? (
                <div className="relative rounded-xl overflow-hidden border border-green-300 bg-slate-100 aspect-video">
                  <img
                    src={issue.after_photo_url}
                    alt="Officer after photo"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-green-600 text-white text-[10px] font-bold">
                    Verified Repaired
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 aspect-video flex flex-col items-center justify-center text-xs text-slate-400 p-4 text-center">
                  <Clock className="w-5 h-5 mb-1 text-slate-300" />
                  <span>{t('issue.no_proof_yet')}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Audit Timeline with Explicit Actor Roles */}
      <div className="card-nagrik p-6 bg-white border border-slate-200 shadow-xs space-y-4">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-slate-600" />
          <span>{t('issue.audit_timeline')}</span>
        </h2>

        <div className="space-y-4 pl-2 border-l-2 border-slate-200">
          {(issue.status_history && issue.status_history.length > 0) ? (
            issue.status_history.map((evt: any, i: number) => {
              const role =
                evt.role ||
                (evt.note?.toLowerCase().includes('officer')
                  ? 'officer'
                  : evt.note?.toLowerCase().includes('citizen')
                  ? 'citizen'
                  : evt.note?.toLowerCase().includes('duplicate') || evt.type === 'duplicate_merged'
                  ? 'system'
                  : 'citizen');

              return (
                <div key={evt.id || i} className="relative pl-4">
                  <div className="absolute -left-[21px] top-1 w-3 h-3 rounded-full bg-[#1E3A8A] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 capitalize">
                      {evt.status?.replace('_', ' ')}
                    </span>

                    {/* Actor Role Badge */}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                        role === 'officer'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : role === 'system'
                          ? 'bg-slate-100 text-slate-700 border border-slate-200'
                          : role === 'admin'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-green-100 text-green-800 border border-green-200'
                      }`}
                    >
                      {role === 'officer' ? (
                        <ShieldCheck className="w-3 h-3 text-blue-700" />
                      ) : role === 'system' ? (
                        <Cpu className="w-3 h-3 text-slate-600" />
                      ) : role === 'admin' ? (
                        <ShieldAlert className="w-3 h-3 text-purple-700" />
                      ) : (
                        <User className="w-3 h-3 text-green-700" />
                      )}
                      <span>{role}</span>
                    </span>

                    <span className="text-[10px] text-slate-400">
                      {new Date(evt.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {evt.note || 'Status transitioned'}
                  </p>
                </div>
              );
            })
          ) : (
            <div className="text-xs text-slate-500 pl-4">
              <p className="font-bold text-slate-800">{t('issue.registered')}</p>
              <p className="text-[11px] text-slate-400">{new Date(issue.created_at).toLocaleString()}</p>
            </div>
          )}
        </div>
      </div>

      {/* Footer notice */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>Prototype with demo data</span> &bull; <span>Civic Issue Resolution Ledger</span>
      </footer>
    </div>
  );
}
