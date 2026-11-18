'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import {
  ShieldAlert,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Filter,
  Check,
  Camera,
  Upload,
  Building,
  UserCheck,
  ChevronRight,
  ChevronDown,
  X,
  MapPin,
  Download,
  Flame,
  ArrowUpRight,
  Users,
  Lock,
  LogOut,
  Info,
  ShieldX
} from 'lucide-react';
import { extractExifGps } from '@/lib/geotag';
import { supabase } from '@/lib/supabase';

interface ScoreBreakdown {
  severity: number;
  location: number;
  frequency: number;
  age: number;
  equity: number;
  reopen: number;
  total: number;
  band: string;
}

interface OfficerIssue {
  id: string;
  category: string;
  severity: string;
  description: string;
  address: string;
  status: string;
  score: number;
  priority_band: string;
  reasons_text: string;
  score_breakdown?: ScoreBreakdown;
  lat: number;
  lng: number;
  photo_url?: string | null;
  ward_name: string;
  department_name?: string;
  assigned_dept?: string;
  assigned_to?: string | null;
  assigned_worker_name?: string;
  escalation_level?: number;
  created_at: string;
  sla_hours?: number;
  is_demo?: boolean;
  reasoning_key?: any;
}

const DEPARTMENTS = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Roads & Infrastructure' },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Sanitation & Drainage' },
  { id: '33333333-3333-3333-3333-333333333333', name: 'Public Utilities' },
];

const SUGGESTED_WORKERS: Record<string, { id: string; name: string; title: string }[]> = {
  '11111111-1111-1111-1111-111111111111': [
    { id: 'w1', name: 'Rajesh Kumar', title: 'Pothole Patching Crew #1 Lead' },
    { id: 'w2', name: 'Manoj Singh', title: 'Road Maintenance Supervisor' },
  ],
  '22222222-2222-2222-2222-222222222222': [
    { id: 'w3', name: 'Suresh Yadav', title: 'Drainage & Waste Clearing Lead' },
    { id: 'w4', name: 'Amit Lal', title: 'Sanitation Field Unit' },
  ],
  '33333333-3333-3333-3333-333333333333': [
    { id: 'w5', name: 'Deepak Verma', title: 'Streetlight & Electrical Lead' },
    { id: 'w6', name: 'Sunita Devi', title: 'Water Leak Response Engineer' },
  ],
};

const ESCALATION_LABELS: Record<number, { title: string; next: string; color: string }> = {
  1: { title: 'L1: Field Officer / Ward Inspector', next: 'Escalate to Dept Head', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  2: { title: 'L2: Department Head (Exec Engineer)', next: 'Escalate to Commissioner', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  3: { title: 'L3: Municipal Commissioner', next: 'Highest Level Reached', color: 'bg-red-50 text-red-800 border-red-200' },
};

export default function OfficerPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [issues, setIssues] = useState<OfficerIssue[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterDept, setFilterDept] = useState<string>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedRankId, setExpandedRankId] = useState<string | null>(null);

  // Authentication State
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [officerProfile, setOfficerProfile] = useState<{ id: string; name: string; role: string; email: string } | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  // Quick Demo Login: Strictly gated behind environment variable, disabled in production
  const enableDemoLogin = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === 'true';

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 6;

  // Resolution Modal State
  const [resolvingIssue, setResolvingIssue] = useState<OfficerIssue | null>(null);
  const [afterPhotoPreview, setAfterPhotoPreview] = useState<string | null>(null);
  const [photoLocation, setPhotoLocation] = useState<{ lat: number; lng: number; source: 'exif' | 'device' } | null>(null);
  const [photoDistance, setPhotoDistance] = useState<number | null>(null);
  const [distanceError, setDistanceError] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<string>('Repairs completed and site verified.');
  const [submittingResolution, setSubmittingResolution] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Check current Supabase Auth Session
  useEffect(() => {
    async function loadAuth() {
      setAuthChecking(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setSessionToken(session.access_token);
          const { data: prof } = await supabase
            .from('profiles')
            .select('id, name, role, email')
            .eq('id', session.user.id)
            .single();
          if (prof) {
            if (prof.role === 'admin') {
              router.push('/admin');
              return;
            }
            setOfficerProfile(prof);
          }
        } else {
          setSessionToken(null);
          setOfficerProfile(null);
        }
      } catch (err) {
        console.warn('Auth check error:', err);
      } finally {
        setAuthChecking(false);
      }
    }
    loadAuth();
  }, []);

  const isStaff = officerProfile && ['officer', 'dept_head', 'admin'].includes(officerProfile.role);

  // 2. Fetch issues only when authenticated as staff
  const fetchIssues = async () => {
    if (!sessionToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/issues?limit=200', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = await res.json();
      if (data.issues) {
        setIssues(data.issues);
      }
    } catch (err) {
      console.error('Failed to load officer queue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isStaff) {
      fetchIssues();
    } else {
      setIssues([]);
    }
  }, [isStaff, sessionToken]);

  const handleLogin = async (e?: React.FormEvent, customEmail?: string, customPass?: string) => {
    if (e) e.preventDefault();
    const emailToUse = customEmail || loginEmail;
    const passToUse = customPass || loginPassword;

    if (!emailToUse || !passToUse) {
      setAuthError('Please enter both email and password.');
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password: passToUse,
      });
      if (error) throw error;
      if (data.session) {
        setSessionToken(data.session.access_token);
        const { data: prof } = await supabase
          .from('profiles')
          .select('id, name, role, email')
          .eq('id', data.session.user.id)
          .single();
        if (prof) {
          if (prof.role === 'admin') {
            router.push('/admin');
            return;
          }
          setOfficerProfile(prof);
        }
        setLoginPassword('');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSessionToken(null);
    setOfficerProfile(null);
    setIssues([]);
  };

  const getAuthHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionToken) {
      headers['Authorization'] = `Bearer ${sessionToken}`;
    }
    return headers;
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/issues/${id}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          status: newStatus,
          note: `Officer transitioned status to ${newStatus}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');

      setIssues((prev) =>
        prev.map((iss) => (iss.id === id ? { ...iss, status: newStatus } : iss))
      );

      setSuccessMsg(`Issue #${id.slice(0, 8)} transitioned to "${newStatus.replace('_', ' ')}"`);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      alert('Error updating issue status: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleEscalate = async (id: string, currentLevel: number = 1) => {
    if (currentLevel >= 3) return;
    const nextLevel = currentLevel + 1;
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/issues/${id}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          escalation_level: nextLevel,
          note: `Issue escalated to Level ${nextLevel} due to review or SLA protocol`,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to escalate issue');

      setIssues((prev) =>
        prev.map((iss) => (iss.id === id ? { ...iss, escalation_level: nextLevel } : iss))
      );

      setSuccessMsg(`Issue #${id.slice(0, 8)} escalated to Level ${nextLevel} (${ESCALATION_LABELS[nextLevel].title})`);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      alert('Escalation error: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDepartmentAssign = async (id: string, deptId: string, workerId?: string) => {
    setUpdatingId(id);
    try {
      const deptName = DEPARTMENTS.find((d) => d.id === deptId)?.name || 'Assigned Department';
      const res = await fetch(`/api/issues/${id}/assign`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          assigned_dept: deptId,
          assigned_to: workerId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to assign department');

      setIssues((prev) =>
        prev.map((iss) =>
          iss.id === id
            ? { ...iss, status: 'assigned', department_name: deptName, assigned_dept: deptId, assigned_to: workerId }
            : iss
        )
      );

      setSuccessMsg(`Issue #${id.slice(0, 8)} assigned to ${deptName}`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !resolvingIssue) return;

    setDistanceError(null);
    setPhotoLocation(null);
    setPhotoDistance(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      setAfterPhotoPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    let detectedLat: number | null = null;
    let detectedLng: number | null = null;
    let detectedSource: 'exif' | 'device' | null = null;

    try {
      const exif = await extractExifGps(file);
      if (exif && typeof exif.lat === 'number' && typeof exif.lng === 'number') {
        detectedLat = exif.lat;
        detectedLng = exif.lng;
        detectedSource = 'exif';
      } else if (navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 });
        });
        detectedLat = pos.coords.latitude;
        detectedLng = pos.coords.longitude;
        detectedSource = 'device';
      }
    } catch {}

    if (!detectedLat || !detectedLng || !detectedSource) {
      setDistanceError(
        'REJECTED: Photo lacks verified on-site coordinates. Neither EXIF GPS nor live device GPS could be determined. Manual locations are rejected for officer resolution proof.'
      );
      setPhotoLocation(null);
      return;
    }

    setPhotoLocation({ lat: detectedLat, lng: detectedLng, source: detectedSource });

    const dist = calculateHaversine(resolvingIssue.lat, resolvingIssue.lng, detectedLat, detectedLng);
    setPhotoDistance(dist);

    if (dist > 100) {
      setDistanceError(`REJECTED: Photo was taken ${dist} m away from issue location (Maximum allowable distance: 100 m).`);
    } else {
      setDistanceError(null);
    }
  };

  const submitResolution = async () => {
    if (!resolvingIssue || !afterPhotoPreview) return;
    if (!photoLocation) {
      alert('Cannot resolve: Resolution photo requires verified on-site EXIF or live device GPS coordinates.');
      return;
    }
    if (photoDistance !== null && photoDistance > 100) {
      alert('Cannot resolve: After-photo was taken >100m away from the issue site.');
      return;
    }

    setSubmittingResolution(true);
    try {
      const res = await fetch(`/api/issues/${resolvingIssue.id}/resolve`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          photoUrl: afterPhotoPreview,
          photoLocation,
          resolutionNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resolution failed');

      setIssues((prev) =>
        prev.map((iss) => (iss.id === resolvingIssue.id ? { ...iss, status: 'resolved' } : iss))
      );

      setSuccessMsg(
        `Issue #${resolvingIssue.id.slice(0, 8)} successfully resolved with verified after-photo (${photoDistance}m proximity, ${photoLocation.source.toUpperCase()} GPS)!`
      );
      setTimeout(() => setSuccessMsg(null), 6000);

      setResolvingIssue(null);
      setAfterPhotoPreview(null);
      setPhotoLocation(null);
      setPhotoDistance(null);
    } catch (err: any) {
      alert('Error submitting resolution: ' + err.message);
    } finally {
      setSubmittingResolution(false);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      alert('No issues to export');
      return;
    }

    const headers = [
      'Issue ID',
      'Category',
      'Severity',
      'Score',
      'Priority Band',
      'Status',
      'Escalation Level',
      'Ward',
      'Department',
      'Address',
      'Created At',
      'Latitude',
      'Longitude',
    ];

    const rows = filtered.map((iss) => [
      iss.id,
      iss.category,
      iss.severity,
      iss.score,
      iss.priority_band,
      iss.status,
      iss.escalation_level || 1,
      `"${(iss.ward_name || '').replace(/"/g, '""')}"`,
      `"${(iss.department_name || '').replace(/"/g, '""')}"`,
      `"${(iss.address || '').replace(/"/g, '""')}"`,
      iss.created_at,
      iss.lat,
      iss.lng,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nagrikone-officer-queue-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  function calculateHaversine(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  }

  const isSelectedIssueBorder = (status: string) => {
    switch (status) {
      case 'in_progress':
        return 'border-blue-400 bg-blue-50/20';
      case 'assigned':
        return 'border-purple-200';
      case 'resolved':
        return 'border-green-200 bg-green-50/10';
      default:
        return 'border-slate-200';
    }
  };

  const filtered = issues.filter((iss) => {
    // Field officers see ONLY issues assigned to them
    if (officerProfile?.role === 'officer' && (!iss.assigned_to || iss.assigned_to !== officerProfile.id)) {
      return false;
    }
    if (filterStatus !== 'all' && iss.status !== filterStatus) return false;
    if (filterDept !== 'all' && iss.department_name !== filterDept) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedIssues = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Loading Screen while verifying session
  if (authChecking) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center text-slate-500">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[#1E3A8A] rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-semibold">Verifying municipal staff credentials...</p>
      </div>
    );
  }

  // 1. LOGGED OUT STATE: Block access to queue and show staff login form
  if (!officerProfile) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 w-full animate-in fade-in duration-300">
        <div className="p-6 sm:p-8 bg-white border border-slate-200 rounded-2xl shadow-lg">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
              <Lock className="w-6 h-6 text-[#F59E0B]" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">Municipal Officer Portal</h1>
            <p className="text-xs text-slate-500 mt-1">
              Restricted workspace for authorized municipal engineers and inspectors. Please authenticate to view the ranked resolution queue.
            </p>
          </div>

          {authError && (
            <div className="p-3 mb-4 bg-red-50 border border-red-200 text-red-900 rounded-xl text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Official Staff Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="officer@municipality.gov.in"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 px-4 bg-[#1E3A8A] hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-sm rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4 text-amber-400" />
              <span>{authLoading ? 'Verifying...' : 'Sign In to Officer Queue'}</span>
            </button>
          </form>

          {/* Quick Demo Login only rendered when explicitly enabled in local testing */}
          {enableDemoLogin && (
            <div className="mt-6 pt-5 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider text-center">
                Development Test Triggers (Demo Env Only)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail(process.env.NEXT_PUBLIC_DEMO_OFFICER_EMAIL || '');
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-md text-left"
                >
                  Fill Officer Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail(process.env.NEXT_PUBLIC_DEMO_DEPT_HEAD_EMAIL || '');
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-md text-left"
                >
                  Fill Dept Head Email
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              &larr; Return to Citizen Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. NORMAL CITIZEN AUTHENTICATED STATE: Block access to queue and show access denied
  if (!isStaff) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 w-full animate-in fade-in duration-300">
        <div className="p-6 sm:p-8 bg-white border border-red-200 rounded-2xl shadow-lg text-center">
          <div className="w-12 h-12 rounded-xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-3 shadow-sm">
            <ShieldX className="w-6 h-6 text-red-600" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Access Restricted</h1>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            You are currently signed in as a citizen (<span className="font-semibold text-slate-800">{officerProfile.email}</span>). The Officer Workspace is restricted to municipal officers, department heads, and system administrators.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4 text-amber-400" />
              <span>Sign Out & Switch to Staff Account</span>
            </button>

            <Link
              href="/"
              className="w-full py-2 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-lg text-center"
            >
              Return to Citizen Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 3. AUTHORIZED STAFF STATE: Render full municipal workspace
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8 w-full flex flex-col gap-6 animate-in fade-in duration-300">
      {/* Officer Auth Bar */}
      <div className="p-3.5 bg-slate-900 text-white rounded-2xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold flex items-center gap-2">
              <span>Security Status:</span>
              <span className="text-emerald-400 font-mono uppercase bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                {officerProfile.role} Session Active ({officerProfile.name})
              </span>
            </div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              Service role keys protected server-side • Officer actions independently verified
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold border border-slate-700 self-start md:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log Out</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 mb-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
            <span>Municipal Officer Workspace</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {t('officer.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Ranked resolution queue ordered by mathematical priority score (0-100)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={fetchIssues}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      {/* Success Banner */}
      {successMsg && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-900 rounded-xl text-xs font-bold flex items-center gap-2 animate-fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Queue Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Status:</span>
            {[
              { id: 'all', label: 'All Issues' },
              { id: 'reported', label: 'Reported' },
              { id: 'assigned', label: 'Assigned' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'resolved', label: 'Resolved' },
              { id: 'reopened', label: 'Disputed / Reopened' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setFilterStatus(st.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  filterStatus === st.id
                    ? 'bg-[#1E3A8A] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs font-medium text-slate-400">
          Showing {filtered.length} issues in queue
        </span>
      </div>

      {/* Queue Cards */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200 text-sm">
          Loading ranked officer queue from Supabase...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
          <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800">
            {officerProfile?.role === 'officer'
              ? 'Nothing is assigned yet. Your assigned issues will appear here once assigned by an administrator.'
              : 'No issues pending in this filter category'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {paginatedIssues.map((issue, idx) => {
            const isHigh = issue.score >= 70;
            const isMed = issue.score >= 40 && issue.score < 70;
            const isUpdating = updatingId === issue.id;
            const rankNumber = (currentPage - 1) * PAGE_SIZE + idx + 1;
            const escLevel = issue.escalation_level || 1;
            const escMeta = ESCALATION_LABELS[escLevel] || ESCALATION_LABELS[1];

            const slaTotalHours = isHigh ? 48 : isMed ? 168 : 720;
            const elapsedHours = Math.max(
              0,
              Math.floor((Date.now() - new Date(issue.created_at).getTime()) / (1000 * 60 * 60))
            );
            const remainingHours = slaTotalHours - elapsedHours;
            const isOverdue = remainingHours <= 0;

            const isExpanded = expandedRankId === issue.id;

            return (
              <div
                key={issue.id}
                className={`card-nagrik p-5 bg-white border shadow-xs transition-all flex flex-col gap-4 ${
                  issue.status === 'reopened'
                    ? 'border-red-300 ring-2 ring-red-50'
                    : isSelectedIssueBorder(issue.status)
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Rank, Thumbnail & Details */}
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-black text-slate-600 shrink-0">
                      #{rankNumber}
                    </div>

                    {issue.photo_url ? (
                      <img
                        src={issue.photo_url}
                        alt={issue.category}
                        className="w-20 h-20 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-lg bg-slate-100 shrink-0 flex items-center justify-center text-slate-400 text-xs font-bold border border-slate-200">
                        No Photo
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E3A8A]">
                          {issue.category.replace('_', ' ')}
                        </span>
                        {(issue.is_demo || (issue as any).reasoning_key?.is_demo || issue.description?.startsWith('[DEMO DATA]')) && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            Demo data
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            isHigh
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : isMed
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-green-100 text-green-800 border border-green-200'
                          }`}
                        >
                          Score {issue.score} ({issue.priority_band})
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 capitalize px-2 py-0.5 rounded bg-slate-100">
                          {issue.status.replace('_', ' ')}
                        </span>

                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${escMeta.color}`}>
                          {escMeta.title.split(':')[0]}
                        </span>

                        {issue.status !== 'resolved' && issue.status !== 'closed' && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isOverdue
                                ? 'bg-red-600 text-white animate-pulse'
                                : remainingHours < 24
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-green-50 text-green-700 border border-green-200'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{isOverdue ? 'SLA Breached' : `SLA: ${remainingHours}h remaining`}</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">
                        {issue.address}
                      </h3>

                      <p className="text-xs text-slate-600 mt-1 leading-relaxed line-clamp-2">
                        {issue.reasons_text || issue.description || 'Verified citizen report in Gurugram'}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-2 font-mono">
                        <span>ID: #{issue.id.slice(0, 8)}</span>
                        <span>&bull;</span>
                        <span>{new Date(issue.created_at).toLocaleDateString()}</span>
                        <span>&bull;</span>
                        <button
                          type="button"
                          onClick={() => setExpandedRankId(isExpanded ? null : issue.id)}
                          className="font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Why this rank?</span>
                          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        </button>
                        <span>&bull;</span>
                        <Link
                          href={`/issues/${issue.id}`}
                          className="font-bold text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          Public Page &rarr;
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Right: Department Assignment & Action Flow */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5 w-full sm:w-auto">
                      <div className="flex items-center gap-1">
                        <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          value={issue.assigned_dept || ''}
                          onChange={(e) => {
                            if (e.target.value) handleDepartmentAssign(issue.id, e.target.value);
                          }}
                          className="text-xs border border-slate-200 rounded-md py-1 px-2 bg-slate-50 text-slate-700 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="">Assign Dept...</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {issue.assigned_dept && SUGGESTED_WORKERS[issue.assigned_dept] && (
                        <div className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <select
                            value={issue.assigned_to || ''}
                            onChange={(e) => {
                              if (e.target.value && issue.assigned_dept) {
                                handleDepartmentAssign(issue.id, issue.assigned_dept, e.target.value);
                              }
                            }}
                            className="text-xs border border-slate-200 rounded-md py-1 px-2 bg-slate-50 text-slate-700 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="">Field Worker...</option>
                            {SUGGESTED_WORKERS[issue.assigned_dept].map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.title.split(' ')[0]})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {escLevel < 3 && issue.status !== 'resolved' && issue.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleEscalate(issue.id, escLevel)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold shadow-2xs"
                          title={escMeta.next}
                        >
                          <Flame className="w-3 h-3 text-amber-700" />
                          <span>{escMeta.next}</span>
                        </button>
                      )}

                      {(issue.status === 'reported' || issue.status === 'assigned') && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleStatusChange(issue.id, 'verified')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[#1E3A8A] hover:bg-blue-100 text-xs font-bold"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Verify</span>
                        </button>
                      )}

                      {(issue.status === 'reported' || issue.status === 'verified' || issue.status === 'assigned') && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleStatusChange(issue.id, 'in_progress')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-bold shadow-xs active:scale-95"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Start Work</span>
                        </button>
                      )}

                      {(issue.status === 'in_progress' || issue.status === 'reopened') && (
                        <button
                          type="button"
                          onClick={() => {
                            setResolvingIssue(issue);
                            setAfterPhotoPreview(null);
                            setPhotoLocation(null);
                            setPhotoDistance(null);
                            setDistanceError(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-green-700 text-white text-xs font-bold shadow-xs active:scale-95"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Resolve with Photo Proof</span>
                        </button>
                      )}

                      {issue.status === 'resolved' && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-1 rounded border border-green-200 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Repaired</span>
                          </span>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleStatusChange(issue.id, 'reopened')}
                            className="px-2.5 py-1 rounded text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200"
                          >
                            Reopen
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl mt-2 space-y-3 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#1E3A8A]" />
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Mathematical Priority Score Breakdown (Spec Factors)
                        </h4>
                      </div>
                      <span className="text-xs font-black text-slate-900">
                        Total: {issue.score}/100 ({issue.priority_band} Priority)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center text-xs">
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Severity</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.severity ?? Math.round(issue.score * 0.35)}
                        </div>
                        <div className="text-[9px] text-slate-400">Max 30 pts</div>
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Location</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.location ?? 19}
                        </div>
                        <div className="text-[9px] text-slate-400">Road/POI + Density (Max 25)</div>
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Frequency</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.frequency ?? 18}
                        </div>
                        <div className="text-[9px] text-slate-400">Reports/Upvotes (Max 25)</div>
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Age</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.age ?? 7}
                        </div>
                        <div className="text-[9px] text-slate-400">Days Open (Max 20)</div>
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Equity</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.equity ?? 5}
                        </div>
                        <div className="text-[9px] text-slate-400">Under-reported (Max 10)</div>
                      </div>

                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Reopen</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          +{issue.score_breakdown?.reopen ?? 0}
                        </div>
                        <div className="text-[9px] text-slate-400">+5/reopen (Max 10)</div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200 flex items-start gap-2">
                      <Info className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-900">Reasoning key: </span>
                        <span>{issue.reasons_text || 'Priority computed using multi-criteria weighted scoring.'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-xs text-xs font-semibold">
          <span className="text-slate-500">
            Page {currentPage} of {totalPages} ({filtered.length} total issues)
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700"
            >
              &larr; Previous
            </button>

            {Array.from({ length: totalPages }).map((_, i) => (
              <button
                key={i + 1}
                type="button"
                onClick={() => setCurrentPage(i + 1)}
                className={`w-7 h-7 rounded-md text-xs font-bold flex items-center justify-center ${
                  currentPage === i + 1
                    ? 'bg-[#1E3A8A] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {i + 1}
              </button>
            ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700"
            >
              Next &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Officer Resolution Modal with 100m Distance Proof */}
      {resolvingIssue && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Resolution Verification Proof
                </h3>
                <p className="text-xs text-slate-500">
                  Issue #{resolvingIssue.id.slice(0, 8)} • {resolvingIssue.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolvingIssue(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">On-Site Geofence Verification:</span>
                  <p className="mt-0.5">
                    Municipal guidelines require officer after-photos to be taken within <strong>100m</strong> of the reported civic defect. Coords must come from EXIF GPS or live device GPS.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Upload Repair After-Photo (Camera / Gallery)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 transition-colors"
                >
                  <Camera className="w-4 h-4 text-[#1E3A8A]" />
                  <span>{afterPhotoPreview ? 'Change After-Photo' : 'Select or Capture After-Photo'}</span>
                </button>
              </div>

              {afterPhotoPreview && (
                <div className="space-y-2">
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 max-h-48 bg-slate-100 flex items-center justify-center">
                    <img
                      src={afterPhotoPreview}
                      alt="Resolution preview"
                      className="object-cover max-h-48 w-full"
                    />
                    {photoDistance !== null && (
                      <div
                        className={`absolute bottom-2 left-2 px-2.5 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 shadow-md ${
                          photoDistance <= 100
                            ? 'bg-green-600 text-white'
                            : 'bg-red-600 text-white animate-pulse'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>
                          {photoDistance <= 100
                            ? `On-Site Verified (${photoDistance} m away)`
                            : `Too Far (${photoDistance} m away - Max 100m)`}
                        </span>
                      </div>
                    )}
                  </div>

                  {distanceError && (
                    <div className="p-2.5 bg-red-50 border border-red-200 text-red-900 rounded-lg text-xs font-bold flex items-start gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{distanceError}</span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Officer Repair Notes
                </label>
                <textarea
                  rows={2}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Describe repair work executed (e.g. cold-mix asphalt patch applied, compacted, cleared for traffic)..."
                  className="w-full text-xs p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setResolvingIssue(null)}
                className="px-4 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  submittingResolution ||
                  !afterPhotoPreview ||
                  !photoLocation ||
                  (photoDistance !== null && photoDistance > 100)
                }
                onClick={submitResolution}
                className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-green-700 disabled:opacity-40 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{submittingResolution ? 'Verifying & Saving...' : 'Confirm Resolution'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer notice */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>Prototype with demo data</span> &bull; <span>Municipal Officer Operations Console</span>
      </footer>
    </div>
  );
}
