'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import BeforeAfterSlider from '@/components/ui/BeforeAfterSlider';
import {
  Check,
  RotateCcw,
  Maximize2,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Camera,
  ShieldCheck,
  Building2,
  Calendar,
  Layers,
  Columns,
  AlertCircle
} from 'lucide-react';

export interface ProofOfResolutionProps {
  issueId: string;
  status: string;
  beforePhotoUrl?: string | null;
  afterPhotoUrl?: string | null;
  reportDate?: string | null;
  resolvedDate?: string | null;
  departmentName?: string | null;
  officerName?: string | null;
  confirmationStatus?: 'awaiting_confirmation' | 'confirmed_fixed' | 'reopened_by_citizen' | null;
  userConfirmed?: boolean;
  userConfirmationFixed?: boolean | null;
  sessionToken?: string | null;
  onConfirmationUpdate?: (action: 'fixed' | 'disputed', newScore?: number) => void;
  isCompact?: boolean;
}

export default function ProofOfResolution({
  issueId,
  status,
  beforePhotoUrl,
  afterPhotoUrl,
  reportDate,
  resolvedDate,
  departmentName,
  officerName,
  confirmationStatus,
  userConfirmed = false,
  userConfirmationFixed = null,
  sessionToken = null,
  onConfirmationUpdate,
  isCompact = false,
}: ProofOfResolutionProps) {
  const [viewMode, setViewMode] = useState<'side_by_side' | 'slider'>('side_by_side');
  const [modalPhoto, setModalPhoto] = useState<'before' | 'after' | null>(null);
  const [beforeImgError, setBeforeImgError] = useState(false);
  const [afterImgError, setAfterImgError] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeNotes, setDisputeNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const hasBothPhotos = Boolean(beforePhotoUrl && afterPhotoUrl && !beforeImgError && !afterImgError);
  const hasAfterPhoto = Boolean(afterPhotoUrl && !afterImgError);

  // Close modal on Escape key press
  useEffect(() => {
    if (!modalPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalPhoto(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalPhoto]);

  // Status mapping
  const isConfirmedFixed =
    confirmationStatus === 'confirmed_fixed' ||
    userConfirmationFixed === true ||
    status === 'closed';

  const isDisputed =
    confirmationStatus === 'reopened_by_citizen' ||
    userConfirmationFixed === false ||
    status === 'reopened';

  const isAwaitingConfirmation =
    status === 'resolved' && !isConfirmedFixed && !isDisputed && !userConfirmed;

  // Format dates helper
  const formatDate = (isoStr?: string | null) => {
    if (!isoStr) return null;
    try {
      return new Date(isoStr).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return null;
    }
  };

  const formattedReportDate = formatDate(reportDate);
  const formattedResolvedDate = formatDate(resolvedDate);

  // Handle citizen confirmation
  const handleConfirm = async (fixed: boolean, notes?: string) => {
    if (isSubmitting || !issueId) return;

    if (!sessionToken) {
      window.location.href = `/login?redirect=/issues/${issueId}`;
      return;
    }

    setIsSubmitting(true);
    setFeedbackError(null);
    setFeedbackMessage(null);

    try {
      const res = await fetch(`/api/issues/${issueId}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          fixed,
          notes: notes ? notes.trim() : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(
            data.error ||
              'Only the original reporter and citizens whose reports were merged into this issue are eligible to confirm or dispute.'
          );
        }
        if (res.status === 409) {
          throw new Error('You have already submitted verification feedback for this issue.');
        }
        throw new Error(data.error || 'Confirmation request failed');
      }

      if (fixed) {
        setFeedbackMessage('Resolution confirmed fixed! Thank you for verifying on-site (+5 points awarded).');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nagrikone:confirmation_updated'));
        }
        if (onConfirmationUpdate) onConfirmationUpdate('fixed');
      } else {
        setFeedbackMessage(
          `Issue disputed and reopened with a +${data.scoreBoost || 5} priority boost. Municipal department notified.`
        );
        setDisputeOpen(false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nagrikone:confirmation_updated'));
        }
        if (onConfirmationUpdate) onConfirmationUpdate('disputed', data.newScore);
      }
    } catch (err: any) {
      setFeedbackError(err.message || 'Error processing confirmation');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="proof-of-resolution-container"
      className="card-nagrik p-4 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-5"
    >
      {/* 1. Header with View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-[#1E3A8A]" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              Proof of Resolution
            </h3>
            <p className="text-[11px] text-slate-500">
              Visual comparison of original issue photograph against field repair evidence.
            </p>
          </div>
        </div>

        {/* View Switcher (Only if both photos exist) */}
        {hasBothPhotos && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-bold text-slate-600">
            <button
              type="button"
              onClick={() => setViewMode('side_by_side')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-all touch-target min-h-[36px] ${
                viewMode === 'side_by_side'
                  ? 'bg-white text-[#1E3A8A] shadow-2xs font-extrabold'
                  : 'hover:text-slate-900'
              }`}
              aria-label="View side by side comparison"
            >
              <Columns className="w-3.5 h-3.5" />
              <span>Side by Side</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('slider')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-all touch-target min-h-[36px] ${
                viewMode === 'slider'
                  ? 'bg-white text-[#1E3A8A] shadow-2xs font-extrabold'
                  : 'hover:text-slate-900'
              }`}
              aria-label="View interactive split slider"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Split Slider</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Before and After Photo Comparison */}
      {viewMode === 'slider' && hasBothPhotos ? (
        <div className="space-y-2">
          <BeforeAfterSlider
            beforeUrl={beforePhotoUrl!}
            afterUrl={afterPhotoUrl!}
            className="w-full h-64 sm:h-80 rounded-xl"
          />
          <p className="text-center text-xs text-slate-500 font-medium">
            &larr; Drag slider left or right to compare Before and After repair states &rarr;
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* BEFORE CARD */}
          <div
            data-testid="before-photo-card"
            className="flex flex-col rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
          >
            <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-md bg-[#1E3A8A] text-white text-[11px] font-black tracking-wider uppercase">
                Before
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {formattedReportDate ? `Reported: ${formattedReportDate}` : 'Citizen Report Photo'}
              </span>
            </div>

            <div className="relative h-60 sm:h-64 w-full bg-slate-200 overflow-hidden group">
              {beforePhotoUrl && !beforeImgError ? (
                <>
                  <img
                    src={beforePhotoUrl}
                    alt="Original citizen reported issue photograph (Before)"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    onError={() => setBeforeImgError(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setModalPhoto('before')}
                    className="absolute bottom-2.5 right-2.5 min-h-[44px] min-w-[44px] px-3 py-2 rounded-lg bg-black/75 hover:bg-black/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-xs transition-all shadow-md touch-target"
                    aria-label="Enlarge Before photograph"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Enlarge</span>
                  </button>
                </>
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                  <Camera className="w-8 h-8 mb-1.5 text-slate-300" />
                  <span className="text-xs font-semibold">
                    {beforeImgError ? 'Photograph could not be loaded' : 'No report photograph available'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* AFTER CARD */}
          <div
            data-testid="after-photo-card"
            className="flex flex-col rounded-xl border border-emerald-200 overflow-hidden bg-emerald-50/20"
          >
            <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-black tracking-wider uppercase">
                After
              </span>
              <span className="text-[11px] font-semibold text-emerald-800">
                {formattedResolvedDate ? `Resolved: ${formattedResolvedDate}` : 'Resolution Evidence'}
              </span>
            </div>

            <div className="relative h-60 sm:h-64 w-full bg-slate-100 overflow-hidden group">
              {hasAfterPhoto ? (
                <>
                  <img
                    src={afterPhotoUrl!}
                    alt="Officer repair resolution evidence photograph (After)"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    onError={() => setAfterImgError(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setModalPhoto('after')}
                    className="absolute bottom-2.5 right-2.5 min-h-[44px] min-w-[44px] px-3 py-2 rounded-lg bg-black/75 hover:bg-black/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 backdrop-blur-xs transition-all shadow-md touch-target"
                    aria-label="Enlarge After photograph"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Enlarge</span>
                  </button>
                </>
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-slate-500 p-6 text-center space-y-2 border-2 border-dashed border-amber-300 rounded-xl m-2 bg-amber-50/50">
                  <Clock className="w-8 h-8 text-amber-600" />
                  <span className="text-xs font-bold text-slate-800">
                    Resolution Evidence Pending
                  </span>
                  <p className="text-[11px] text-slate-600 max-w-xs leading-relaxed">
                    Resolution evidence has not yet been uploaded by the municipal department. The assigned officer must submit an on-site verified photograph upon repair.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Resolution Evidence Details Meta Strip */}
      <div
        data-testid="resolution-evidence-details"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
      >
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Department</span>
            <span className="font-bold text-slate-800 truncate block">
              {departmentName || 'Municipal Corporation'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Field Officer</span>
            <span className="font-bold text-slate-800 truncate block">
              {officerName || 'Assigned Officer (On-Site Verified)'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Resolution Date</span>
            <span className="font-bold text-slate-800 truncate block">
              {formattedResolvedDate || 'Pending Completion'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Citizen Status</span>
            {isConfirmedFixed ? (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                <span>Confirmed fixed</span>
              </span>
            ) : isDisputed ? (
              <span className="inline-flex items-center gap-1 font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded border border-rose-300">
                <RotateCcw className="w-3 h-3 text-rose-700" />
                <span>Reopened by citizen</span>
              </span>
            ) : status === 'resolved' ? (
              <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                <Clock className="w-3 h-3 text-amber-700" />
                <span>Awaiting citizen confirmation</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                {status.replace('_', ' ')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {feedbackMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {feedbackError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{feedbackError}</span>
        </div>
      )}

      {/* 4. Citizen Confirmation Section (Below Photo Comparison) */}
      <div
        data-testid="citizen-confirmation-section"
        className={`p-4 sm:p-5 rounded-xl border-2 transition-all space-y-3 ${
          isConfirmedFixed
            ? 'bg-emerald-50/70 border-emerald-300'
            : isDisputed
            ? 'bg-rose-50/70 border-rose-300'
            : 'bg-amber-50/90 border-amber-300'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {isConfirmedFixed ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            ) : isDisputed ? (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Has this problem actually been fixed?
              </h4>
              <p className="text-xs text-slate-600">
                {isConfirmedFixed
                  ? 'Citizens verified this repair on-site. The issue is officially closed.'
                  : isDisputed
                  ? 'This repair was disputed by the citizen. Issue has been reopened for municipal rework.'
                  : 'Visually compare the Before and After photographs and confirm whether repairs are satisfactory.'}
              </p>
            </div>
          </div>
        </div>

        {/* Confirmation Decision State */}
        {isConfirmedFixed ? (
          <div className="p-3 bg-white/90 rounded-lg text-xs font-bold text-emerald-900 border border-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Confirmed fixed: Resolution verified by citizen. The issue is officially closed.</span>
          </div>
        ) : isDisputed ? (
          <div className="p-3 bg-white/90 rounded-lg text-xs font-bold text-rose-900 border border-rose-200 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <span>Reopened by citizen: Work disputed with priority score boost. Municipal follow-up scheduled.</span>
          </div>
        ) : isAwaitingConfirmation ? (
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row gap-2.5">
              {/* YES Action */}
              <button
                type="button"
                data-testid="confirm-yes-btn"
                disabled={isSubmitting}
                onClick={() => handleConfirm(true)}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors touch-target"
              >
                <Check className="w-4 h-4" />
                <span>YES — The problem is fixed (+5 points)</span>
              </button>

              {/* NO Action */}
              <button
                type="button"
                data-testid="confirm-no-btn"
                disabled={isSubmitting}
                onClick={() => setDisputeOpen((prev) => !prev)}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors touch-target"
              >
                <RotateCcw className="w-4 h-4" />
                <span>NO — The problem is not fixed</span>
              </button>
            </div>

            {/* Optional Dispute Form */}
            {disputeOpen && (
              <div
                data-testid="dispute-form"
                className="p-3.5 bg-white rounded-xl border border-rose-300 space-y-2.5 animate-in fade-in"
              >
                <label className="block text-xs font-bold text-slate-800">
                  Describe what is still broken (optional):
                </label>
                <textarea
                  rows={2}
                  value={disputeNotes}
                  onChange={(e) => setDisputeNotes(e.target.value)}
                  placeholder="e.g. Patch is already cracking or gravel remains loose on the road..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="submit-dispute-btn"
                  disabled={isSubmitting}
                  onClick={() => handleConfirm(false, disputeNotes)}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shadow-xs touch-target flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isSubmitting ? 'Submitting dispute...' : 'Confirm Reopen (+5 Priority Boost)'}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 bg-white/70 rounded-lg text-xs font-medium text-slate-600 border border-slate-200">
            Citizen verification will be requested once the assigned municipal team marks repairs complete on-site.
          </div>
        )}
      </div>

      {/* 5. Lightbox Modal for Full-Screen Inspection */}
      {modalPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setModalPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="w-full flex items-center justify-between py-2 px-1 text-white text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded text-xs font-extrabold uppercase ${
                    modalPhoto === 'before' ? 'bg-[#1E3A8A]' : 'bg-emerald-700'
                  }`}
                >
                  {modalPhoto === 'before' ? 'Before (Reported)' : 'After (Resolution Evidence)'}
                </span>
                <span className="text-slate-300">
                  {modalPhoto === 'before' ? formattedReportDate : formattedResolvedDate}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalPhoto(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors touch-target"
                aria-label="Close photo preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Image */}
            <div className="w-full max-h-[82vh] overflow-hidden rounded-xl border border-white/20 flex items-center justify-center bg-black">
              <img
                src={modalPhoto === 'before' ? beforePhotoUrl! : afterPhotoUrl!}
                alt={modalPhoto === 'before' ? 'Before repair issue' : 'After repair resolution evidence'}
                className="max-h-[82vh] max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
