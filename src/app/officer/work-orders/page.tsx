'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Truck,
  Calendar,
  User,
  MapPin,
  CheckCircle2,
  Printer,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  ArrowLeft,
  Clock,
  Layers,
  Send,
  Lock,
  ShieldX,
  RotateCcw
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

// Dynamically import Leaflet Map to avoid SSR issues
const WorkOrderMap = dynamic(() => import('@/components/map/WorkOrderMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-80 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs font-semibold">
      Loading interactive route map...
    </div>
  ),
});

const DEFAULT_WORKERS = [
  { id: 'w1', name: 'Rajesh Kumar', title: 'Pothole Patching Crew #1 Lead (Roads)' },
  { id: 'w2', name: 'Manoj Singh', title: 'Road Maintenance Supervisor' },
  { id: 'w3', name: 'Suresh Yadav', title: 'Drainage & Waste Clearing Lead (Sanitation)' },
  { id: 'w4', name: 'Deepak Verma', title: 'Streetlight & Electrical Lead (Utilities)' },
];

export default function WorkOrdersPage() {
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [officerProfile, setOfficerProfile] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(false);

  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(DEFAULT_WORKERS[0].id);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [routeData, setRouteData] = useState<any>(null);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Session Auth Check
  useEffect(() => {
    async function checkAuth() {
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
    checkAuth();
  }, []);

  const isStaff = officerProfile && ['officer', 'dept_head', 'admin'].includes(officerProfile.role);

  // Generate nearest-neighbor route
  const handleGenerateRoute = async () => {
    setIsGenerating(true);
    setErrorMsg(null);
    setDispatchSuccess(null);

    try {
      const headers: Record<string, string> = {};
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;

      const res = await fetch(
        `/api/officer/work-orders?action=suggest&worker_id=${selectedWorkerId}&date=${selectedDate}&max_stops=7`,
        { headers }
      );
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to generate route');
      setRouteData(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Route generation error');
    } finally {
      setIsGenerating(false);
    }
  };

  // Dispatch work order
  const handleDispatchOrder = async () => {
    if (!routeData || !routeData.stops || routeData.stops.length === 0) return;
    setIsDispatching(true);
    setErrorMsg(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;

      const res = await fetch('/api/officer/work-orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          worker_id: selectedWorkerId,
          date: selectedDate,
          stops: routeData.stops,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch work order');

      setDispatchSuccess(data.message || 'Work order successfully dispatched and logged in timeline!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Dispatch error');
    } finally {
      setIsDispatching(false);
    }
  };

  // Logged-out state
  if (!sessionToken && !officerProfile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center mx-auto shadow-sm">
          <Lock className="w-6 h-6 text-amber-400" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Municipal Work Orders Portal</h1>
        <p className="text-xs text-slate-600">
          Work order dispatch and route optimization are restricted to authorized municipal engineers and inspectors. Please sign in via the Officer Portal.
        </p>
        <Link
          href="/officer"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-bold rounded-lg shadow-sm"
        >
          <span>Go to Staff Login</span>
          <ArrowRight className="w-4 h-4" />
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
          You are signed in as a citizen. Work order routing is reserved for municipal staff.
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

  const selectedWorkerName =
    DEFAULT_WORKERS.find((w) => w.id === selectedWorkerId)?.name || 'Field Crew';

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 w-full space-y-8">
      {/* 1. Top Navigation Bar */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/officer"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Ranked Queue</span>
          </Link>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Route-Optimized Work Orders</h1>
            <p className="text-xs text-slate-500">
              Greedy nearest-neighbor clustering (~1.5 km) grouping open issues for field crews.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/officer/analytics"
            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            Analytics
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!routeData?.stops?.length}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Sheet</span>
          </button>
        </div>
      </div>

      {/* 2. Control Form: Worker & Date Picker */}
      <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5 space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">Assign Field Worker / Crew Lead</label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <select
              value={selectedWorkerId}
              onChange={(e) => setSelectedWorkerId(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#1E3A8A]"
            >
              {DEFAULT_WORKERS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} — {w.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="md:col-span-4 space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">Scheduled Date</label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#1E3A8A]"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <button
            type="button"
            onClick={handleGenerateRoute}
            disabled={isGenerating}
            className="w-full py-2.5 px-4 bg-[#1E3A8A] hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{isGenerating ? 'Optimizing Route...' : 'Generate Route (~1.5 km)'}</span>
          </button>
        </div>
      </div>

      {/* Notifications / Feedback */}
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-bold rounded-xl flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {dispatchSuccess && (
        <div className="p-4 bg-green-50 border border-green-300 text-green-900 text-xs font-bold rounded-xl flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0" />
            <span>{dispatchSuccess}</span>
          </div>
          <Link
            href="/officer"
            className="px-3 py-1 bg-green-700 hover:bg-green-800 text-white text-xs font-bold rounded-lg shrink-0"
          >
            View in Queue
          </Link>
        </div>
      )}

      {/* 3. Generated Route Presentation */}
      {routeData && (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-white border border-slate-200 rounded-xl text-center space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Route Stops</div>
              <div className="text-2xl font-black text-slate-900">{routeData.totalStops}</div>
              <div className="text-[10px] text-slate-500">Ordered sequence</div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl text-center space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Estimated Distance</div>
              <div className="text-2xl font-black text-[#1E3A8A]">{routeData.totalDistanceKm} km</div>
              <div className="text-[10px] text-slate-500">Nearest-neighbor chain</div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl text-center space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Est. Completion</div>
              <div className="text-2xl font-black text-amber-700">~{Math.round(routeData.totalStops * 45)} mins</div>
              <div className="text-[10px] text-slate-500">45m per stop average</div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl text-center space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Field Worker</div>
              <div className="text-sm font-black text-slate-900 truncate px-2">{selectedWorkerName}</div>
              <div className="text-[10px] text-emerald-700 font-bold">Scheduled {selectedDate}</div>
            </div>
          </div>

          {/* Interactive Route Map */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <MapPin className="w-4 h-4 text-[#1E3A8A]" />
                <span>Geographic Route Sequencing Map</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Numbered markers indicate visit order
              </span>
            </div>
            <div className="p-2">
              <WorkOrderMap stops={routeData.stops} />
            </div>
          </div>

          {/* Printable Stops List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Truck className="w-4 h-4 text-[#1E3A8A]" />
                <span>Work Order Manifest & Manifest Sheet</span>
              </div>
              <button
                type="button"
                onClick={handleDispatchOrder}
                disabled={isDispatching}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isDispatching ? 'Dispatching...' : 'Dispatch Work Order'}</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {routeData.stops.map((stop: any) => (
                <div
                  key={stop.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                      #{stop.seq}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold uppercase text-[#1E3A8A] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {stop.category?.replace('_', ' ')}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 capitalize px-1.5 py-0.5 bg-slate-100 rounded">
                          {stop.severity}
                        </span>
                        <span className="text-xs font-black text-slate-700">
                          Score: {stop.score}/100
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900">{stop.address}</div>
                      <p className="text-xs text-slate-500">{stop.description}</p>
                    </div>
                  </div>

                  <div className="text-right sm:shrink-0 flex sm:flex-col items-center sm:items-end justify-between">
                    <div className="text-xs font-bold text-slate-700">
                      {stop.distanceFromPrevMeters === 0 ? (
                        <span className="text-emerald-700 font-bold">Origin Stop</span>
                      ) : (
                        <span>+{stop.distanceFromPrevMeters} m from stop #{stop.seq - 1}</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-medium">#{stop.id.slice(0, 8)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
