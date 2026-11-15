'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { MapPin, Plus, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

export default function MyIssuesPage() {
  const { t } = useTranslation();
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/issues');
        const data = await res.json();
        if (data.issues) {
          setIssues(data.issues.slice(0, 10));
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 w-full flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('nav.my_issues')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">Track your civic reports and status updates</p>
        </div>
        <Link
          href="/report"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs"
        >
          <Plus className="w-4 h-4 text-[#F59E0B]" />
          <span>New Report</span>
        </Link>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200 text-sm">
          Loading issues...
        </div>
      ) : issues.length === 0 ? (
        <div className="card-nagrik p-8 bg-white text-center">
          <p className="text-slate-600">No issues reported yet. Click above to file your first report!</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {issues.map((issue) => (
            <div key={issue.id} className="card-nagrik p-4 bg-white border border-slate-200 flex gap-4 items-center">
              {issue.photo_url ? (
                <img src={issue.photo_url} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-200" />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-slate-100 shrink-0 flex items-center justify-center text-xs text-slate-400 font-bold">
                  Photo
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[#1E3A8A]">{issue.category.replace('_', ' ')}</span>
                  <span className="text-xs font-extrabold text-slate-800">Score {issue.score}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 truncate mt-0.5">{issue.address}</h4>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="capitalize">Status: <strong>{issue.status}</strong></span>
                  <Link href={`/issues/${issue.id}`} className="font-bold text-[#1E3A8A] hover:underline">
                    View Timeline &rarr;
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
