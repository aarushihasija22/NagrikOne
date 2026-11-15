'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  TrendingUp,
  Clock,
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Truck,
  Layers,
  PieChart as PieIcon,
  Calendar,
  Lock,
  ShieldX
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { supabase } from '@/lib/supabase';

const PIE_COLORS = ['#1E3A8A', '#F59E0B', '#16A34A', '#DC2626', '#8B5CF6', '#EC4899', '#06B6D4'];

export default function OfficerAnalyticsPage() {
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [officerProfile, setOfficerProfile] = useState<any>(null);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Session check
  useEffect(() => {
    async function loadAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setSessionToken(session.access_token);
          const { data: prof } = await supabase
            .from('profiles')
            .select('id, name, role, email')
            .eq('id', session.user.id)
            .single();
          if (prof) setOfficerProfile(prof);
        }
      } catch (e) {
        console.warn('Auth check error:', e);
      }
    }
    loadAuth();
  }, []);

  const isStaff = officerProfile && ['officer', 'dept_head', 'admin'].includes(officerProfile.role);

  // 2. Fetch live analytics
  useEffect(() => {
    async function fetchAnalytics() {
      if (!sessionToken && !isStaff) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const headers: Record<string, string> = {};
        if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;

        const res = await fetch('/api/officer/analytics', { headers });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to fetch analytics');
        setAnalyticsData(data);
      } catch (err: any) {
        setErrorMsg(err.message || 'Analytics fetch error');
      } finally {
        setLoading(false);
      }
    }

    if (isStaff) {
      fetchAnalytics();
    }
  }, [isStaff, sessionToken]);

  // Logged-out state
  if (!sessionToken && !officerProfile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center mx-auto shadow-sm">
          <Lock className="w-6 h-6 text-amber-400" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Officer Analytics Intelligence</h1>
        <p className="text-xs text-slate-600">
          Executive analytics and SLA tracking are restricted to authorized municipal officers.
        </p>
        <Link
          href="/officer"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] text-white text-xs font-bold rounded-lg shadow-sm"
        >
          <span>Go to Staff Login</span>
        </Link>
      </div>
    );
  }

  // Citizen logged-in state (blocked)
  if (officerProfile && !isStaff) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-red-100 text-red-700 flex items-center justify-center mx-auto shadow-sm">
          <ShieldX className="w-6 h-6 text-red-600" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Access Restricted</h1>
        <p className="text-xs text-slate-600">
          Citizen accounts do not have access to internal municipal operational analytics.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
        >
          Return to Citizen Portal
        </Link>
      </div>
    );
  }

  const kpis = analyticsData?.kpis || {
    totalReported: 0,
    totalResolved: 0,
    activeBacklog: 0,
    breachedCount: 0,
    reopenRate: 0,
  };

  const backlogByWard = analyticsData?.backlogByWard || [];
  const resolutionByDept = analyticsData?.resolutionByDept || [];
  const categoryMix = analyticsData?.categoryMix || [];
  const reopenTrend = analyticsData?.reopenTrend || [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 w-full space-y-8">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/officer"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Ranked Queue</span>
          </Link>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Municipal Operations Analytics</h1>
            <p className="text-xs text-slate-500">
              Live Recharts data tracking ward backlogs, department SLA velocity, and category distribution.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/officer/work-orders"
            className="px-3.5 py-1.5 bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-xs"
          >
            <Truck className="w-3.5 h-3.5 text-amber-400" />
            <span>Work Orders</span>
          </Link>
        </div>
      </div>

      {/* 2. KPI Cards Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Active Backlog</div>
          <div className="text-3xl font-black text-slate-900">{kpis.activeBacklog}</div>
          <p className="text-[10px] text-slate-400">Unresolved complaints</p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Resolved</div>
          <div className="text-3xl font-black text-[#16A34A]">{kpis.totalResolved}</div>
          <p className="text-[10px] text-slate-400">Verified site closures</p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase">SLA Breaches</div>
          <div className="text-3xl font-black text-red-600">{kpis.breachedCount}</div>
          <p className="text-[10px] text-slate-400">Escalated to Dept Head / Comm</p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Dispute Reopen Rate</div>
          <div className="text-3xl font-black text-rose-600">{kpis.reopenRate}%</div>
          <p className="text-[10px] text-slate-400">Citizen verified audit</p>
        </div>
      </div>

      {/* 3. Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Backlog by Ward */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Backlog by Ward</h2>
              <p className="text-xs text-slate-500">Reported vs remaining backlog per ward</p>
            </div>
            <BarChart3 className="w-5 h-5 text-[#1E3A8A]" />
          </div>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={backlogByWard} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="ward" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="reported" fill="#1E3A8A" name="Total Reported" radius={[4, 4, 0, 0]} />
                <Bar dataKey="backlog" fill="#F59E0B" name="Active Backlog" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Average Turnaround Time by Department */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Turnaround Velocity by Department</h2>
              <p className="text-xs text-slate-500">Average resolution duration in hours</p>
            </div>
            <Clock className="w-5 h-5 text-emerald-600" />
          </div>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resolutionByDept} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="department" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="avgHours" fill="#16A34A" name="Avg Hours to Fix" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: SLA Compliance Rate by Department */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">SLA Compliance Rate (%)</h2>
              <p className="text-xs text-slate-500">% of resolutions completed before deadline</p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-blue-600" />
          </div>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resolutionByDept} layout="vertical" margin={{ top: 10, right: 20, left: 30, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <YAxis type="category" dataKey="department" tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="slaRate" fill="#3B82F6" name="SLA Compliance %" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Category Mix Distribution */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Civic Category Mix</h2>
              <p className="text-xs text-slate-500">Distribution across city infrastructure</p>
            </div>
            <PieIcon className="w-5 h-5 text-purple-600" />
          </div>

          <div className="w-full h-64 flex items-center justify-center">
            {categoryMix.length === 0 ? (
              <div className="text-xs text-slate-400">No issues recorded yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryMix}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {categoryMix.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Chart 5: Reopen Rate Trend */}
      <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Public Reopen Rate Trend</h2>
            <p className="text-xs text-slate-500">Weekly citizen dispute rate audit (% reopened)</p>
          </div>
          <TrendingUp className="w-5 h-5 text-rose-600" />
        </div>

        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={reopenTrend} margin={{ top: 10, right: 20, left: -10, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="%" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="rate" stroke="#DC2626" strokeWidth={3} name="Reopen Rate %" dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
