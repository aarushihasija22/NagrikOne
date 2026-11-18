'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  Building,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Filter,
  CheckSquare,
  Square,
  LogOut,
  ArrowRight,
  Flame,
  Sparkles,
  Info,
  Layers,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface ScoreBreakdown {
  severity: number;
  location: number;
  frequency: number;
  age: number;
  equity: number;
  reopen?: number;
  total: number;
  band: string;
}

interface IssueItem {
  id: string;
  category: string;
  severity: string;
  description: string;
  address: string;
  status: string;
  score: number;
  priority_band: string;
  score_breakdown?: ScoreBreakdown;
  reasons_text?: string;
  lat: number;
  lng: number;
  photo_url?: string | null;
  ward_name: string;
  ward_id?: string;
  department_name?: string;
  assigned_dept?: string;
  assigned_to?: string | null;
  assigned_officer_name?: string;
  unique_reporters?: number;
  created_at: string;
  is_demo?: boolean;
}

interface OfficerOption {
  id: string;
  name: string;
  email: string;
  phone?: string;
  department_id?: string;
  department_name?: string;
  ward_id?: string;
  ward_name?: string;
  open_workload: number;
}

export default function AdminPage() {
  const { t } = useTranslation();
  const router = useRouter();

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<{ id: string; name: string; role: string; email: string } | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeTab, setActiveTab] = useState<'unassigned' | 'assigned'>('unassigned');
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [officers, setOfficers] = useState<OfficerOption[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [filterWard, setFilterWard] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterBand, setFilterBand] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  // Assignments & UI state
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [bulkOfficerId, setBulkOfficerId] = useState<string>('');
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [selectedOfficersPerIssue, setSelectedOfficersPerIssue] = useState<Record<string, string>>({});
  const [expandedBreakdownId, setExpandedBreakdownId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 1. Authenticate Admin Session
  useEffect(() => {
    async function checkAdminAuth() {
      setAuthChecking(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setSessionToken(null);
          setAdminProfile(null);
          return;
        }

        setSessionToken(session.access_token);
        const { data: prof } = await supabase
          .from('profiles')
          .select('id, name, role, email')
          .eq('id', session.user.id)
          .single();

        if (prof) {
          setAdminProfile(prof);
        }
      } catch (err) {
        console.error('Admin Auth Check Error:', err);
      } finally {
        setAuthChecking(false);
      }
    }
    checkAdminAuth();
  }, []);

  const isAdmin = adminProfile?.role === 'admin';

  // 2. Fetch Officers and Issues
  const loadData = async () => {
    if (!sessionToken || !isAdmin) return;
    setLoading(true);
    try {
      // Fetch Officers
      const offRes = await fetch('/api/admin/officers', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const offData = await offRes.json();
      if (offData.officers) {
        setOfficers(offData.officers);
      }

      // Fetch Issues
      const issRes = await fetch('/api/issues?limit=150', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const issData = await issRes.json();
      if (issData.issues) {
        setIssues(issData.issues);
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && sessionToken) {
      loadData();
    }
  }, [isAdmin, sessionToken]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/officer');
  };

  // Helper to find the suggested officer for an issue (matching ward/department, lowest workload)
  const getSuggestedOfficer = (issue: IssueItem): OfficerOption | undefined => {
    if (officers.length === 0) return undefined;

    // 1. Try matching department and ward
    const matchBoth = officers.filter(
      (o) => (o.ward_id === issue.ward_id || o.ward_name === issue.ward_name) &&
             (!o.department_id || o.department_id === issue.assigned_dept)
    );
    if (matchBoth.length > 0) {
      return matchBoth.sort((a, b) => a.open_workload - b.open_workload)[0];
    }

    // 2. Match department
    const matchDept = officers.filter(
      (o) => !o.department_id || o.department_id === issue.assigned_dept
    );
    if (matchDept.length > 0) {
      return matchDept.sort((a, b) => a.open_workload - b.open_workload)[0];
    }

    // 3. Overall lowest workload
    return [...officers].sort((a, b) => a.open_workload - b.open_workload)[0];
  };

  // Pre-select suggested officer when issues or officers load
  useEffect(() => {
    if (issues.length > 0 && officers.length > 0) {
      const initialMap: Record<string, string> = {};
      for (const iss of issues) {
        if (iss.assigned_to) {
          initialMap[iss.id] = iss.assigned_to;
        } else {
          const suggested = getSuggestedOfficer(iss);
          if (suggested) {
            initialMap[iss.id] = suggested.id;
          }
        }
      }
      setSelectedOfficersPerIssue(initialMap);
      if (officers[0]) {
        setBulkOfficerId(officers[0].id);
      }
    }
  }, [issues, officers]);

  // Single Issue Assignment
  const handleAssignSingle = async (issueId: string) => {
    const targetOfficerId = selectedOfficersPerIssue[issueId];
    if (!targetOfficerId) {
      alert('Please select an officer first.');
      return;
    }

    setAssigningId(issueId);
    try {
      const res = await fetch(`/api/issues/${issueId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ assigned_to: targetOfficerId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assignment failed');

      const assignedOfficer = officers.find((o) => o.id === targetOfficerId);
      setToastMessage(`${t('admin.assignedSuccess')} ${assignedOfficer?.name || 'Officer'}`);
      setTimeout(() => setToastMessage(null), 4000);

      // Refresh list
      await loadData();
      setSelectedIssueIds((prev) => prev.filter((id) => id !== issueId));
    } catch (err: any) {
      alert(err.message || 'Error assigning issue');
    } finally {
      setAssigningId(null);
    }
  };

  // Bulk Assignment
  const handleBulkAssign = async () => {
    if (selectedIssueIds.length === 0 || !bulkOfficerId) return;

    setAssigningId('bulk');
    try {
      const res = await fetch('/api/issues/bulk-assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          issue_ids: selectedIssueIds,
          assigned_to: bulkOfficerId,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk assignment failed');

      const officer = officers.find((o) => o.id === bulkOfficerId);
      setToastMessage(`${selectedIssueIds.length} ${t('admin.bulkAssignedSuccess')} ${officer?.name || 'Officer'}`);
      setTimeout(() => setToastMessage(null), 4000);

      setSelectedIssueIds([]);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error executing bulk assignment');
    } finally {
      setAssigningId(null);
    }
  };

  // Filter Issues
  const filteredIssues = issues.filter((iss) => {
    const isAssigned = !!iss.assigned_to;
    if (activeTab === 'unassigned' && isAssigned) return false;
    if (activeTab === 'assigned' && !isAssigned) return false;

    if (filterWard !== 'all' && iss.ward_name !== filterWard && iss.ward_id !== filterWard) {
      return false;
    }
    if (filterCategory !== 'all' && iss.category !== filterCategory) {
      return false;
    }
    if (filterBand !== 'all' && iss.priority_band?.toLowerCase() !== filterBand.toLowerCase()) {
      return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / PAGE_SIZE));
  const paginatedIssues = filteredIssues.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Ward and Category unique options for filter dropdowns
  const availableWards = Array.from(new Set(issues.map((i) => i.ward_name).filter(Boolean)));
  const availableCategories = Array.from(new Set(issues.map((i) => i.category).filter(Boolean)));

  // Calculate age string
  const formatAge = (createdAt: string) => {
    const diffHours = Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60));
    if (diffHours < 24) return `${diffHours}h ago`;
    const days = Math.floor(diffHours / 24);
    return `${days}d ago`;
  };

  // Loading state
  if (authChecking) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center text-slate-500">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[#1E3A8A] rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-semibold">Verifying administrator credentials...</p>
      </div>
    );
  }

  // Blocked / Access Denied for Logged-Out or Non-Admin Users
  if (!adminProfile || !isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 w-full animate-in fade-in duration-300">
        <div className="p-6 sm:p-8 bg-white border border-red-200 rounded-2xl shadow-lg text-center">
          <div className="w-12 h-12 rounded-xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-3">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">{t('admin.accessDeniedTitle')}</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-2">
            {t('admin.accessDeniedDesc')}
          </p>
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col gap-2">
            <Link
              href="/officer"
              className="w-full py-2.5 px-4 bg-[#1E3A8A] text-white rounded-xl text-xs font-bold hover:bg-blue-900 transition-colors"
            >
              Staff Portal Login
            </Link>
            <Link
              href="/"
              className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 text-xs font-semibold"
            >
              Return to Citizen Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-[calc(100vh-140px)] bg-slate-50/50 py-6 px-3 sm:px-6 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 p-4 bg-emerald-900 text-white rounded-xl shadow-xl flex items-center gap-3 animate-in slide-in-from-top duration-300 text-xs sm:text-sm font-semibold">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 mb-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-black tracking-wider uppercase bg-[#1E3A8A] text-white">
              Admin
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">{t('admin.title')}</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{t('admin.subtitle')}</p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="text-left sm:text-right">
            <div className="text-xs font-bold text-slate-800">{adminProfile.name || adminProfile.email}</div>
            <div className="text-[10px] text-slate-400 font-mono">Role: {adminProfile.role}</div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-6 gap-2 sm:gap-6 overflow-x-auto">
        <button
          onClick={() => {
            setActiveTab('unassigned');
            setCurrentPage(1);
            setSelectedIssueIds([]);
          }}
          className={`pb-3 text-xs sm:text-sm font-extrabold transition-all border-b-2 flex items-center gap-2 shrink-0 ${
            activeTab === 'unassigned'
              ? 'border-[#1E3A8A] text-[#1E3A8A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>{t('admin.tabUnassigned')}</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-900 font-black">
            {issues.filter((i) => !i.assigned_to).length}
          </span>
        </button>

        <button
          onClick={() => {
            setActiveTab('assigned');
            setCurrentPage(1);
            setSelectedIssueIds([]);
          }}
          className={`pb-3 text-xs sm:text-sm font-extrabold transition-all border-b-2 flex items-center gap-2 shrink-0 ${
            activeTab === 'assigned'
              ? 'border-[#1E3A8A] text-[#1E3A8A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t('admin.tabAssigned')}</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-black">
            {issues.filter((i) => !!i.assigned_to).length}
          </span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 mb-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          {/* Ward Filter */}
          <select
            value={filterWard}
            onChange={(e) => {
              setFilterWard(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
          >
            <option value="all">{t('admin.allWards')}</option>
            {availableWards.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>

          {/* Category Filter */}
          <select
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
          >
            <option value="all">{t('admin.allCategories')}</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>{c.replace('_', ' ').toUpperCase()}</option>
            ))}
          </select>

          {/* Band Filter */}
          <select
            value={filterBand}
            onChange={(e) => {
              setFilterBand(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
          >
            <option value="all">{t('admin.allBands')}</option>
            <option value="high">High (70-100)</option>
            <option value="medium">Medium (40-69)</option>
            <option value="low">Low (1-39)</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 font-semibold w-full sm:w-auto text-right">
          Showing {filteredIssues.length} issues
        </div>
      </div>

      {/* Bulk Action Bar (when issues selected) */}
      {selectedIssueIds.length > 0 && (
        <div className="bg-[#1E3A8A] text-white rounded-xl p-3 sm:p-4 mb-6 shadow-md flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#F59E0B] text-slate-900 font-black text-xs flex items-center justify-center">
              {selectedIssueIds.length}
            </span>
            <span className="text-xs sm:text-sm font-bold">{t('admin.selectedCount')}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={bulkOfficerId}
              onChange={(e) => setBulkOfficerId(e.target.value)}
              className="text-xs bg-white text-slate-800 rounded-lg px-3 py-2 font-semibold flex-1 sm:flex-initial"
            >
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.open_workload} {t('admin.openIssues')})
                </option>
              ))}
            </select>

            <button
              onClick={handleBulkAssign}
              disabled={assigningId === 'bulk'}
              className="px-4 py-2 bg-[#F59E0B] hover:bg-amber-500 text-slate-900 rounded-lg text-xs font-black transition-colors shrink-0"
            >
              {assigningId === 'bulk' ? 'Assigning...' : t('admin.bulkAssign')}
            </button>

            <button
              onClick={() => setSelectedIssueIds([])}
              className="px-2 py-2 text-white/80 hover:text-white text-xs font-medium"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Empty State or Ranked Queue */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200 text-sm">
          Loading issues and officer workloads...
        </div>
      ) : filteredIssues.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800">
            {activeTab === 'unassigned' ? t('admin.emptyUnassigned') : t('admin.emptyAssigned')}
          </p>
        </div>
      ) : (
        <div>
          {/* ========================================================================= */}
          {/* 1. DESKTOP VIEWPORT (1440px): Full Table Layout */}
          {/* ========================================================================= */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4 w-10">
                    <button
                      onClick={() => {
                        if (selectedIssueIds.length === paginatedIssues.length) {
                          setSelectedIssueIds([]);
                        } else {
                          setSelectedIssueIds(paginatedIssues.map((i) => i.id));
                        }
                      }}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      {selectedIssueIds.length > 0 && selectedIssueIds.length === paginatedIssues.length ? (
                        <CheckSquare className="w-4 h-4 text-[#1E3A8A]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3 w-16">{t('admin.rank')}</th>
                  <th className="py-3 px-3">{t('admin.issue')}</th>
                  <th className="py-3 px-3">{t('admin.ward')}</th>
                  <th className="py-3 px-3">{t('admin.score')}</th>
                  <th className="py-3 px-3">{t('admin.reporters')}</th>
                  <th className="py-3 px-3">{t('admin.age')}</th>
                  <th className="py-3 px-3">{t('admin.assignedOfficer')}</th>
                  <th className="py-3 px-4 text-right">{t('admin.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedIssues.map((issue, idx) => {
                  const rankNum = (currentPage - 1) * PAGE_SIZE + idx + 1;
                  const isSelected = selectedIssueIds.includes(issue.id);
                  const isHigh = issue.score >= 70;
                  const isMed = issue.score >= 40 && issue.score < 70;
                  const suggested = getSuggestedOfficer(issue);
                  const selectedOffId = selectedOfficersPerIssue[issue.id] || suggested?.id || '';
                  const isExpanded = expandedBreakdownId === issue.id;

                  return (
                    <React.Fragment key={issue.id}>
                      <tr className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50/40' : ''}`}>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => {
                              setSelectedIssueIds((prev) =>
                                prev.includes(issue.id)
                                  ? prev.filter((id) => id !== issue.id)
                                  : [...prev, issue.id]
                              );
                            }}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-[#1E3A8A]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-3 px-3 font-mono font-black text-slate-700">
                          #{rankNum}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3">
                            {issue.photo_url ? (
                              <img
                                src={issue.photo_url}
                                alt={issue.category}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-[10px] text-slate-400 font-bold border border-slate-200 shrink-0">
                                No Photo
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold text-slate-900 uppercase">
                                  {issue.category.replace('_', ' ')}
                                </span>
                                {issue.is_demo && (
                                  <span className="px-1 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    {t('admin.demoBadge')}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-500 text-[11px] truncate max-w-xs">
                                {issue.description}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-medium text-slate-700">
                          {issue.ward_name}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-slate-900 text-sm">
                              {issue.score}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                isHigh
                                  ? 'bg-red-100 text-red-800 border border-red-200'
                                  : isMed
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-green-100 text-green-800 border border-green-200'
                              }`}
                            >
                              {issue.priority_band}
                            </span>
                            <button
                              onClick={() => setExpandedBreakdownId(isExpanded ? null : issue.id)}
                              className="text-slate-400 hover:text-[#1E3A8A]"
                              title="Why this rank?"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-mono font-bold text-slate-600">
                          {issue.unique_reporters || 1}
                        </td>

                        <td className="py-3 px-3 text-slate-500 font-medium">
                          {formatAge(issue.created_at)}
                        </td>

                        <td className="py-3 px-3 min-w-[220px]">
                          <select
                            value={selectedOffId}
                            onChange={(e) => {
                              setSelectedOfficersPerIssue((prev) => ({
                                ...prev,
                                [issue.id]: e.target.value,
                              }));
                            }}
                            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                          >
                            {officers.map((o) => {
                              const isSugg = suggested?.id === o.id;
                              return (
                                <option key={o.id} value={o.id}>
                                  {o.name} ({o.open_workload} {t('admin.openIssues')}) {isSugg ? `[${t('admin.suggested')}]` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleAssignSingle(issue.id)}
                            disabled={assigningId === issue.id}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              activeTab === 'unassigned'
                                ? 'bg-[#1E3A8A] hover:bg-blue-900 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                            }`}
                          >
                            {assigningId === issue.id
                              ? 'Saving...'
                              : activeTab === 'unassigned'
                              ? t('admin.assign')
                              : t('admin.reassign')}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Breakdown Row */}
                      {isExpanded && issue.score_breakdown && (
                        <tr className="bg-blue-50/30">
                          <td colSpan={9} className="p-4 border-t border-slate-100">
                            <div className="bg-white p-4 rounded-xl border border-blue-200 text-xs shadow-xs">
                              <div className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                                <Info className="w-4 h-4 text-[#1E3A8A]" />
                                <span>{t('admin.whyRank')} ({issue.score_breakdown.band} - Score: {issue.score}/100)</span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                                <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                                  <div className="text-[10px] text-slate-500 font-bold">Severity (max 30)</div>
                                  <div className="text-base font-black text-slate-900">{issue.score_breakdown.severity}</div>
                                </div>
                                <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                                  <div className="text-[10px] text-slate-500 font-bold">Location & Density (max 25)</div>
                                  <div className="text-base font-black text-slate-900">{issue.score_breakdown.location}</div>
                                </div>
                                <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                                  <div className="text-[10px] text-slate-500 font-bold">Frequency (max 20)</div>
                                  <div className="text-base font-black text-slate-900">{issue.score_breakdown.frequency}</div>
                                </div>
                                <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                                  <div className="text-[10px] text-slate-500 font-bold">Age Factor (max 15)</div>
                                  <div className="text-base font-black text-slate-900">{issue.score_breakdown.age}</div>
                                </div>
                                <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                                  <div className="text-[10px] text-slate-500 font-bold">Equity Multiplier (max 10)</div>
                                  <div className="text-base font-black text-slate-900">{issue.score_breakdown.equity}</div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ========================================================================= */}
          {/* 2. MOBILE VIEWPORT (375px): Responsive Card Layout */}
          {/* ========================================================================= */}
          <div className="lg:hidden grid grid-cols-1 gap-4">
            {paginatedIssues.map((issue, idx) => {
              const rankNum = (currentPage - 1) * PAGE_SIZE + idx + 1;
              const isSelected = selectedIssueIds.includes(issue.id);
              const isHigh = issue.score >= 70;
              const isMed = issue.score >= 40 && issue.score < 70;
              const suggested = getSuggestedOfficer(issue);
              const selectedOffId = selectedOfficersPerIssue[issue.id] || suggested?.id || '';
              const isExpanded = expandedBreakdownId === issue.id;

              return (
                <div
                  key={issue.id}
                  className={`bg-white border rounded-2xl p-4 shadow-xs transition-all ${
                    isSelected ? 'border-[#1E3A8A] bg-blue-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setSelectedIssueIds((prev) =>
                            prev.includes(issue.id)
                              ? prev.filter((id) => id !== issue.id)
                              : [...prev, issue.id]
                          );
                        }}
                        className="text-slate-400 hover:text-slate-700 mt-0.5"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#1E3A8A]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                      <span className="font-mono font-black text-xs text-slate-500">#{rankNum}</span>
                      <span className="font-black text-xs uppercase text-[#1E3A8A]">
                        {issue.category.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-black text-xs text-slate-900">{issue.score}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                          isHigh
                            ? 'bg-red-100 text-red-800'
                            : isMed
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {issue.priority_band}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 mb-3">
                    {issue.photo_url ? (
                      <img
                        src={issue.photo_url}
                        alt={issue.category}
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-[10px] text-slate-400 font-bold border border-slate-200 shrink-0">
                        No Photo
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate">{issue.ward_name}</div>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{issue.description}</p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1 font-mono">
                        <span>{formatAge(issue.created_at)}</span>
                        <span>•</span>
                        <span>{issue.unique_reporters || 1} report(s)</span>
                        {issue.is_demo && (
                          <>
                            <span>•</span>
                            <span className="text-amber-700 font-bold">Demo data</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expandable Why This Rank */}
                  <div className="mb-3">
                    <button
                      onClick={() => setExpandedBreakdownId(isExpanded ? null : issue.id)}
                      className="text-[11px] font-bold text-[#1E3A8A] flex items-center gap-1"
                    >
                      <span>{t('admin.whyRank')}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {isExpanded && issue.score_breakdown && (
                      <div className="mt-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-[10px] grid grid-cols-2 gap-2">
                        <div>Severity: <b className="font-mono">{issue.score_breakdown.severity}/30</b></div>
                        <div>Location: <b className="font-mono">{issue.score_breakdown.location}/25</b></div>
                        <div>Frequency: <b className="font-mono">{issue.score_breakdown.frequency}/20</b></div>
                        <div>Age: <b className="font-mono">{issue.score_breakdown.age}/15</b></div>
                        <div className="col-span-2">Equity Multiplier: <b className="font-mono">{issue.score_breakdown.equity}/10</b></div>
                      </div>
                    )}
                  </div>

                  {/* Officer Dropdown & Action Button */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      {t('admin.selectOfficer')}
                    </label>
                    <select
                      value={selectedOffId}
                      onChange={(e) => {
                        setSelectedOfficersPerIssue((prev) => ({
                          ...prev,
                          [issue.id]: e.target.value,
                        }));
                      }}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 font-semibold text-slate-800"
                    >
                      {officers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.open_workload} {t('admin.openIssues')}) {suggested?.id === o.id ? `[${t('admin.suggested')}]` : ''}
                        </option>
                      ))}
                    </select>

                    <button
                      onClick={() => handleAssignSingle(issue.id)}
                      disabled={assigningId === issue.id}
                      className="w-full py-2 bg-[#1E3A8A] text-white rounded-lg text-xs font-black shadow-xs hover:bg-blue-900 transition-colors"
                    >
                      {assigningId === issue.id
                        ? 'Saving...'
                        : activeTab === 'unassigned'
                        ? t('admin.assign')
                        : t('admin.reassign')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs font-semibold text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
