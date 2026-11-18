'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import {
  MapPin,
  Filter,
  Layers,
  ArrowRight,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  ChevronUp,
  ChevronDown
} from 'lucide-react';

const PublicIssueMap = dynamic(() => import('@/components/map/PublicIssueMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm animate-pulse">
      Loading interactive civic map...
    </div>
  ),
});

interface IssueItem {
  id: string;
  category: string;
  severity: string;
  description: string;
  address: string;
  status: string;
  score: number;
  priority_band: string;
  score_breakdown: any;
  reasons_text: string;
  lat: number;
  lng: number;
  photo_url?: string | null;
  ward_name: string;
  unique_reporters: number;
  created_at: string;
  is_demo?: boolean;
  reasoning_key?: any;
}

export default function MapPage() {
  const { t } = useTranslation();
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [bandFilter, setBandFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState<boolean>(false);

  const fetchIssues = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/issues?limit=500');
      const data = await res.json();
      if (data.issues) {
        setIssues(data.issues);
      }
    } catch (err) {
      console.error('Failed to load issues:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, []);

  const filteredIssues = issues.filter((iss) => {
    if (statusFilter !== 'all' && iss.status !== statusFilter) return false;
    if (bandFilter !== 'all' && iss.priority_band !== bandFilter) return false;
    if (categoryFilter !== 'all' && iss.category !== categoryFilter) return false;
    return true;
  });

  const selectedIssue = issues.find((i) => i.id === selectedId) || filteredIssues[0];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8 w-full flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-[#1E3A8A] mb-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>{t('map.title')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {t('nav.map')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('map.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchIssues}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('common.refresh')}</span>
          </button>
          <Link
            href="/report"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs active:scale-95"
          >
            <Plus className="w-4 h-4 text-[#F59E0B]" />
            <span>{t('nav.report')}</span>
          </Link>
        </div>
      </div>

      {/* Filter Toolbar (Status, Priority, Category) */}
      <div className="flex flex-col gap-3 p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">{t('map.filter_status')}:</span>
            {[
              { id: 'all', label: t('map.filter_all') },
              { id: 'reported', label: t('statuses.reported') },
              { id: 'in_progress', label: t('statuses.in_progress') },
              { id: 'resolved', label: t('statuses.resolved') },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${
                  statusFilter === s.id
                    ? 'bg-[#1E3A8A] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Priority Band Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">{t('map.filter_priority')}:</span>
            {[
              { id: 'all', label: t('map.all_priorities') },
              { id: 'High', label: `${t('bands.high')} (70+)` },
              { id: 'Medium', label: t('bands.medium') },
              { id: 'Low', label: t('bands.low') },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBandFilter(b.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${
                  bandFilter === b.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">{t('map.filter_category')}:</span>
          {[
            { id: 'all', label: t('map.all_categories') },
            { id: 'pothole', label: t('categories.pothole') },
            { id: 'garbage', label: t('categories.garbage') },
            { id: 'streetlight', label: t('categories.streetlight') },
            { id: 'water_leak', label: t('categories.water_leak') },
            { id: 'open_manhole', label: t('categories.open_manhole') },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`px-2 py-0.5 rounded-md text-xs font-medium transition-all ${
                categoryFilter === c.id
                  ? 'bg-blue-600 text-white font-bold'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content: Desktop Split View & Mobile Bottom Sheet */}
      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Map Column */}
        <div className="lg:col-span-7 h-[460px] sm:h-[580px] sticky top-20">
          <PublicIssueMap
            issues={filteredIssues}
            selectedId={selectedId}
            onSelectIssue={(id) => {
              setSelectedId(id);
              const el = document.getElementById(`issue-card-${id}`);
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
          />
        </div>

        {/* Desktop Issue Cards List Column */}
        <div className="hidden lg:flex lg:col-span-5 flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <span>{t('map.showing_count', { count: filteredIssues.length })}</span>
            <span>{t('map.sorted_by_score')}</span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400 text-sm bg-white rounded-xl border border-slate-200">
              Loading...
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">{t('map.no_issues')}</p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setBandFilter('all');
                  setCategoryFilter('all');
                }}
                className="mt-3 text-xs text-[#1E3A8A] font-bold underline"
              >
                {t('map.reset_filters')}
              </button>
            </div>
          ) : (
            filteredIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                isSelected={selectedId === issue.id}
                onSelect={() => setSelectedId(issue.id)}
              />
            ))
          )}
        </div>

        {/* Mobile Bottom Sheet (Draggable / Expandable overlay on mobile) */}
        <div
          className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white rounded-t-2xl shadow-2xl border-t border-slate-200 transition-all duration-300 flex flex-col ${
            mobileSheetExpanded ? 'h-[75vh]' : 'h-36'
          }`}
        >
          {/* Grab Handle Header */}
          <div
            onClick={() => setMobileSheetExpanded(!mobileSheetExpanded)}
            className="p-3 border-b border-slate-100 flex flex-col items-center justify-center cursor-pointer select-none bg-slate-50/80 rounded-t-2xl"
          >
            <div className="w-12 h-1.5 bg-slate-300 rounded-full mb-1.5" />
            <div className="w-full flex items-center justify-between px-3">
              <span className="text-xs font-bold text-slate-800">
                {mobileSheetExpanded ? t('map.issues_list') : t('map.swipe_up')} ({filteredIssues.length})
              </span>
              <div className="flex items-center gap-1 text-xs text-[#1E3A8A] font-bold">
                <span>{mobileSheetExpanded ? t('map.collapse') : t('map.expand')}</span>
                {mobileSheetExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </div>
            </div>
          </div>

          {/* Sheet Scroll Body */}
          <div className="p-3 overflow-y-auto flex-1 space-y-2.5">
            {filteredIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                isSelected={selectedId === issue.id}
                onSelect={() => {
                  setSelectedId(issue.id);
                  setMobileSheetExpanded(false);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function IssueCard({
  issue,
  isSelected,
  onSelect,
}: {
  issue: IssueItem;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const isHigh = issue.score >= 70;
  const isMed = issue.score >= 40 && issue.score < 70;

  return (
    <div
      id={`issue-card-${issue.id}`}
      onClick={onSelect}
      className={`card-nagrik p-4 bg-white transition-all cursor-pointer ${
        isSelected
          ? 'border-2 border-[#1E3A8A] shadow-md ring-2 ring-blue-100'
          : 'border border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex gap-3">
        {/* Photo thumbnail */}
        {issue.photo_url ? (
          <img
            src={issue.photo_url}
            alt={issue.category}
            className="w-18 h-18 sm:w-20 sm:h-20 rounded-lg object-cover shrink-0 border border-slate-200"
          />
        ) : (
          <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
            <MapPin className="w-6 h-6" />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E3A8A] truncate">
                {t(`categories.${issue.category}`) || issue.category.replace('_', ' ')}
              </span>
              {(issue.is_demo || (issue as any).reasoning_key?.is_demo || issue.description?.startsWith('[DEMO DATA]')) && (
                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                  Demo data
                </span>
              )}
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                isHigh
                  ? 'bg-red-100 text-red-800'
                  : isMed
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-green-100 text-green-800'
              }`}
            >
              Score: {issue.score} ({t(`bands.${issue.priority_band.toLowerCase()}`) || issue.priority_band})
            </span>
          </div>

          <h4 className="text-xs font-bold text-slate-900 mt-1 truncate">{issue.address}</h4>
          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{issue.reasons_text}</p>

          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[10px] text-slate-500">
            <span className="capitalize font-medium">{t('map.filter_status')}: {t(`statuses.${issue.status}`) || issue.status.replace('_', ' ')}</span>
            <Link
              href={`/issues/${issue.id}`}
              className="text-[#1E3A8A] font-bold hover:underline inline-flex items-center gap-0.5"
            >
              <span>{t('map.view_details')}</span>
              <ArrowRight className="w-3 h-3 text-[#F59E0B]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
