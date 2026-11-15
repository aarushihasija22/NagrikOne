'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import {
  Award,
  Trophy,
  ShieldCheck,
  TrendingUp,
  Clock,
  RotateCcw,
  Building2,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  BarChart3,
  Calendar,
  Layers,
  HeartHandshake,
  AlertOctagon,
  Scale
} from 'lucide-react';

interface WardMetric {
  id: string;
  name: string;
  population_sim: number;
  population_sim_label: string;
  density: string;
  reports_per_1000: number;
  reported: number;
  resolved: number;
  activeBacklog: number;
  avgResolutionHours: number;
  reopenRate: number;
  isWaiting3xMedian: boolean;
  equityBoostActive: boolean;
  equityPoints: number;
}

interface DeptMetric {
  id: string;
  name: string;
  assigned: number;
  resolved: number;
  activeBacklog: number;
  slaRate: number;
  avgHours: number;
  grade: 'A' | 'B' | 'C';
}

interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  role: string;
  ward: string;
  points: number;
  reportsSubmitted: number;
  badge: string;
}

interface ScoreboardData {
  summary: {
    totalReported: number;
    totalResolved: number;
    cityAvgResolutionHours: number;
    cityMedianResolutionHours: number;
    cityReopenRate: number;
    citySlaCompliance: number;
  };
  wards: WardMetric[];
  departments: DeptMetric[];
  leaderboard: LeaderboardEntry[];
}

export default function ScoreboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<ScoreboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<'all' | 'month' | 'week'>('month');

  useEffect(() => {
    async function fetchScoreboard() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/scoreboard');
        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        const json = await res.json();
        setData(json);
      } catch (err: any) {
        console.error('Failed to load live scoreboard:', err);
        setError(err.message || 'Failed to load scoreboard data');
      } finally {
        setLoading(false);
      }
    }
    fetchScoreboard();
  }, []);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-slate-500">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[#1E3A8A] rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-semibold">Calculating live civic scoreboard from Supabase...</p>
      </div>
    );
  }

  const summary = data?.summary || {
    totalReported: 0,
    totalResolved: 0,
    cityAvgResolutionHours: 24,
    cityMedianResolutionHours: 24,
    cityReopenRate: 0,
    citySlaCompliance: 85,
  };

  const wards = data?.wards || [];
  const departments = data?.departments || [];
  const leaderboard = data?.leaderboard || [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 w-full space-y-10">
      {/* 1. Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-bold uppercase tracking-wider">
            <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{t('scoreboard.title')}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Gurugram Municipal Scoreboard
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            {t('scoreboard.subtitle')}
          </p>
        </div>

        {/* Time Filter Pills */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
          {(['all', 'month', 'week'] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setTimeRange(range)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                timeRange === range
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {range === 'all' ? t('scoreboard.time_all') : range === 'month' ? t('scoreboard.time_month') : t('scoreboard.time_week')}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Top-Level Metric Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>{t('scoreboard.reported_stat')}</span>
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-3xl font-black text-slate-900">{summary.totalReported}</div>
          <p className="text-[11px] text-slate-400">{t('scoreboard.reported_stat_sub')}</p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>{t('scoreboard.resolved_stat')}</span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="text-3xl font-black text-[#16A34A]">{summary.totalResolved}</div>
          <p className="text-[11px] text-slate-400">
            {summary.totalReported > 0
              ? `${Math.round((summary.totalResolved / summary.totalReported) * 100)}% ${t('scoreboard.overall_completion')}`
              : 'Active resolution pipeline'}
          </p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>{t('scoreboard.speed_stat')}</span>
            <Clock className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <div className="text-3xl font-black text-slate-900">{summary.cityMedianResolutionHours}h</div>
          <p className="text-[11px] text-slate-400">{t('scoreboard.speed_stat_sub')}</p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>{t('scoreboard.reopen_stat')}</span>
            <RotateCcw className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-3xl font-black text-rose-600">{summary.cityReopenRate}%</div>
          <p className="text-[11px] text-slate-400">{t('scoreboard.reopen_stat_sub')}</p>
        </div>
      </div>

      {/* 3. Ward Equity View (Spec requirement: Average resolution time per ward, highlighting wards waiting >3x city median) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#1E3A8A]" />
              <span>{t('scoreboard.ward_equity_title')}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {t('scoreboard.equity_explanation', { median: summary.cityMedianResolutionHours })}
            </p>
          </div>
          <Link
            href="/how-scoring-works"
            className="text-xs font-bold text-[#1E3A8A] hover:underline flex items-center gap-1"
          >
            <span>{t('scoreboard.learn_equity_boost')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {wards.map((ward) => {
            const ratioToMedian =
              summary.cityMedianResolutionHours > 0
                ? Math.round((ward.avgResolutionHours / summary.cityMedianResolutionHours) * 10) / 10
                : 1;

            return (
              <div
                key={ward.id}
                className={`p-6 bg-white border rounded-2xl shadow-xs space-y-4 transition-all ${
                  ward.isWaiting3xMedian
                    ? 'border-red-400 ring-2 ring-red-100 bg-red-50/20'
                    : ward.equityBoostActive
                    ? 'border-emerald-300 ring-2 ring-emerald-50 bg-gradient-to-br from-white via-white to-emerald-50/30'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-slate-900 text-base">{ward.name}</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        Pop: {ward.population_sim.toLocaleString()} ({ward.population_sim_label})
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">•</span>
                      <span className="text-[11px] font-bold text-slate-500 capitalize">
                        Density: {ward.density}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-2xl font-black text-slate-900">{ward.avgResolutionHours}h</div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">{t('scoreboard.avg_wait')}</div>
                  </div>
                </div>

                {/* Equity Alert Banner if waiting > 3x median */}
                {ward.isWaiting3xMedian ? (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-bold text-red-800">
                    <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" />
                    <span>⚠️ Waiting {ratioToMedian}x City Median! Severe Municipal Lag Detected.</span>
                  </div>
                ) : ward.equityBoostActive ? (
                  <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <HeartHandshake className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>+{ward.equityPoints} Equity Boost Active (Under-reported deficit area)</span>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                    <span>Resolution velocity within normal city range ({ratioToMedian}x median)</span>
                  </div>
                )}

                {/* Ward Stats Grid */}
                <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{ward.reported}</div>
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">{t('scoreboard.total_issues')}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#16A34A]">{ward.resolved}</div>
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">{t('scoreboard.resolved_stat')}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-amber-700">{ward.activeBacklog}</div>
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">{t('scoreboard.backlog')}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-rose-600">{ward.reopenRate}%</div>
                    <div className="text-[10px] text-slate-400 font-semibold uppercase">{t('scoreboard.disputed')}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Municipal Department SLA Accountability */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
            <span>{t('scoreboard.dept_sla_title')}</span>
          </h2>
          <p className="text-xs text-slate-500">
            Live municipal department performance computed from assigned work orders and SLA deadlines.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-extrabold uppercase border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">{t('scoreboard.col_dept')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_assigned')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_resolved')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_backlog')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_sla')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_speed')}</th>
                  <th className="py-3.5 px-4 text-center">{t('scoreboard.col_grade')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {departments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-[#1E3A8A]" />
                      <span>{dept.name}</span>
                    </td>
                    <td className="py-3.5 px-4 text-center">{dept.assigned} issues</td>
                    <td className="py-3.5 px-4 text-center font-bold text-[#16A34A]">{dept.resolved} fixed</td>
                    <td className="py-3.5 px-4 text-center font-bold text-amber-700">{dept.activeBacklog}</td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="font-bold text-slate-900">{dept.slaRate}%</span>
                    </td>
                    <td className="py-3.5 px-4 text-center">{dept.avgHours} hrs</td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-xs font-black ${
                          dept.grade === 'A'
                            ? 'bg-green-100 text-green-800'
                            : dept.grade === 'B'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        Grade {dept.grade}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 5. Citizen Civic Leaderboard (From Real Profiles points table) */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-[#F59E0B]" />
            <span>{t('scoreboard.leaderboard_title')}</span>
          </h2>
          <p className="text-xs text-slate-500">
            Citizens ranked strictly by points stored in the real database (+10 per verified report, +5 per confirmed fix).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {leaderboard.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No citizen points recorded yet. Be the first to report or confirm a fix!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.map((leader) => (
                <div
                  key={leader.id}
                  className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                        leader.rank === 1
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : leader.rank === 2
                          ? 'bg-slate-200 text-slate-800'
                          : leader.rank === 3
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-50 text-slate-500'
                      }`}
                    >
                      #{leader.rank}
                    </div>

                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <span>{leader.name}</span>
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-blue-50 text-[#1E3A8A] rounded-full border border-blue-200">
                          {leader.badge}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {leader.ward} • {leader.reportsSubmitted} Reports Logged • Role: {leader.role}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-black text-[#1E3A8A]">{leader.points} pts</div>
                    <div className="text-[10px] text-slate-400 font-bold uppercase">{t('scoreboard.real_points')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6. Footer Call-to-Action */}
      <div className="p-8 bg-slate-900 text-white rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6 shadow-md">
        <div className="space-y-1 text-center sm:text-left">
          <h3 className="text-lg font-bold">{t('scoreboard.ward_cta_title')}</h3>
          <p className="text-xs text-slate-400">
            {t('scoreboard.ward_cta_sub')}
          </p>
        </div>
        <Link
          href="/report"
          className="px-5 py-2.5 bg-[#F59E0B] hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0"
        >
          Submit Verified Report
        </Link>
      </div>

      {/* 7. Footer */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>Prototype with demo data</span> &bull; <span>Live public transparency dashboard</span>
      </footer>
    </div>
  );
}
