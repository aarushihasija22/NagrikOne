'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Calculator,
  Sliders,
  ShieldAlert,
  MapPin,
  Users,
  Clock,
  HeartHandshake,
  RotateCcw,
  Sparkles,
  Info,
  CheckCircle2,
  ArrowRight,
  Flame,
  Award,
  HelpCircle,
  Activity,
  Zap,
  BookOpen
} from 'lucide-react';
import {
  computePriorityScore,
  CivicCategory,
  SeverityLevel,
  LocationFactors,
  CATEGORY_WEIGHTS,
  SEVERITY_MULTIPLIERS,
} from '@/lib/scoring';

export default function HowScoringWorksPage() {
  // Interactive Calculator State
  const [category, setCategory] = useState<CivicCategory>('pothole');
  const [severityUser, setSeverityUser] = useState<SeverityLevel>('dangerous');
  const [enableAiSeverity, setEnableAiSeverity] = useState<boolean>(false);
  const [severityAi, setSeverityAi] = useState<SeverityLevel>('moderate');

  // Location Factors
  const [nearSchoolOrHospital, setNearSchoolOrHospital] = useState<boolean>(true);
  const [onArterialRoad, setOnArterialRoad] = useState<boolean>(true);
  const [nearBusStop, setNearBusStop] = useState<boolean>(false);
  const [nearMarket, setNearMarket] = useState<boolean>(false);
  const [wardDensityBand, setWardDensityBand] = useState<'low' | 'medium' | 'high'>('high');

  // Additional Factors
  const [uniqueReporters, setUniqueReporters] = useState<number>(6);
  const [daysOpen, setDaysOpen] = useState<number>(7);
  const [equityAdjustment, setEquityAdjustment] = useState<number>(5);
  const [reopenCount, setReopenCount] = useState<number>(0);

  // Compute live breakdown using mirror function
  const breakdown = useMemo(() => {
    return computePriorityScore({
      category,
      severityUser,
      severityAi: enableAiSeverity ? severityAi : null,
      location: {
        nearSchoolOrHospital,
        onArterialRoad,
        nearBusStop,
        nearMarket,
        wardDensityBand,
        schoolDistanceMeters: nearSchoolOrHospital ? 120 : undefined,
      },
      uniqueReporters,
      daysOpen,
      equityAdjustment,
      reopenCount,
    });
  }, [
    category,
    severityUser,
    enableAiSeverity,
    severityAi,
    nearSchoolOrHospital,
    onArterialRoad,
    nearBusStop,
    nearMarket,
    wardDensityBand,
    uniqueReporters,
    daysOpen,
    equityAdjustment,
    reopenCount,
  ]);

  // Load canonical worked example (Total = 73 High)
  const handleLoadWorkedExample = () => {
    setCategory('pothole');
    setSeverityUser('dangerous');
    setEnableAiSeverity(false);
    setNearSchoolOrHospital(true);
    setOnArterialRoad(true);
    setNearBusStop(false);
    setNearMarket(false);
    setWardDensityBand('high');
    setUniqueReporters(6);
    setDaysOpen(7);
    setEquityAdjustment(5);
    setReopenCount(0);
  };

  const isWorkedExample =
    category === 'pothole' &&
    severityUser === 'dangerous' &&
    !enableAiSeverity &&
    nearSchoolOrHospital &&
    onArterialRoad &&
    !nearBusStop &&
    !nearMarket &&
    wardDensityBand === 'high' &&
    uniqueReporters === 6 &&
    daysOpen === 7 &&
    equityAdjustment === 5 &&
    reopenCount === 0 &&
    breakdown.total === 73;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 w-full space-y-12">
      {/* 1. Header & Pitch */}
      <div className="text-center space-y-4 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-bold uppercase tracking-wider">
          <Calculator className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span>Zero Black Boxes • Open Mathematical Ranking</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          How NagrikOne Priority Scoring Works
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          Traditional civic apps prioritize issues in arrival order or through unexplainable internal tags. NagrikOne calculates an open, auditable <strong className="text-slate-900 font-bold">0–100 Priority Score</strong> combining physical hazard, location sensitivity, citizen duplicate signals, aging, and historical equity.
        </p>
      </div>

      {/* 2. Interactive Live Calculator */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="bg-slate-900 text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Sliders className="w-4 h-4" />
              <span>Interactive Simulator</span>
            </div>
            <h2 className="text-2xl font-black">Civic Priority Calculator</h2>
            <p className="text-xs text-slate-300">
              Adjust parameters below to see how each factor changes the score and SLA resolution priority in real time.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLoadWorkedExample}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
                isWorkedExample
                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300'
                  : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
              }`}
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{isWorkedExample ? 'Canonical Example (73 pts)' : 'Load 73-pt Worked Example'}</span>
            </button>
          </div>
        </div>

        {/* Scoreboard Result Banner */}
        <div className="p-6 sm:p-8 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 flex items-center gap-5">
            <div
              className={`w-24 h-24 rounded-2xl flex flex-col items-center justify-center font-black shrink-0 shadow-inner ${
                breakdown.band === 'High'
                  ? 'bg-red-500 text-white shadow-red-700/30'
                  : breakdown.band === 'Medium'
                  ? 'bg-amber-500 text-white shadow-amber-700/30'
                  : 'bg-slate-600 text-white shadow-slate-800/30'
              }`}
            >
              <span className="text-4xl leading-none">{breakdown.total}</span>
              <span className="text-[10px] uppercase font-bold tracking-widest mt-1 opacity-90">/ 100</span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                    breakdown.band === 'High'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : breakdown.band === 'Medium'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {breakdown.band} Priority
                </span>
                <span className="text-xs font-bold text-slate-500">
                  SLA: {breakdown.band === 'High' ? '24 Hours' : breakdown.band === 'Medium' ? '72 Hours' : '7 Days'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1.5 font-medium">
                {breakdown.band === 'High'
                  ? 'Immediate dispatch required. Field officers alert triggered.'
                  : breakdown.band === 'Medium'
                  ? 'Active work order queue. Escalates if approaching 72h SLA.'
                  : 'Routine maintenance queue. Monitored for duplicate surge.'}
              </p>
            </div>
          </div>

          <div className="md:col-span-8 p-4 bg-white border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Plain-Language Audit Reasoning (Generated On-the-Fly):</span>
            </div>
            <p className="text-sm font-semibold text-slate-800 italic leading-relaxed">
              &ldquo;{breakdown.reasoningSentence}&rdquo;
            </p>
          </div>
        </div>

        {/* 5-Factor Point Contribution Cards */}
        <div className="p-6 sm:p-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 border-b border-slate-200 bg-white">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Severity</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.severity}</div>
            <div className="text-[10px] text-slate-400 font-semibold">Max 30 pts</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-red-500 h-full rounded-full" style={{ width: `${(breakdown.severity / 30) * 100}%` }} />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Location</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.location}</div>
            <div className="text-[10px] text-slate-400 font-semibold">Max 25 pts</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-blue-600 h-full rounded-full" style={{ width: `${(breakdown.location / 25) * 100}%` }} />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Frequency</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.frequency}</div>
            <div className="text-[10px] text-slate-400 font-semibold">Max 25 pts</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-amber-500 h-full rounded-full" style={{ width: `${(breakdown.frequency / 25) * 100}%` }} />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Age (Days)</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.age}</div>
            <div className="text-[10px] text-slate-400 font-semibold">Max 20 pts</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-purple-600 h-full rounded-full" style={{ width: `${(breakdown.age / 20) * 100}%` }} />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Equity</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.equity}</div>
            <div className="text-[10px] text-slate-400 font-semibold">Max 10 pts</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${(breakdown.equity / 10) * 100}%` }} />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Reopen Boost</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">+{breakdown.reopen}</div>
            <div className="text-[10px] text-slate-400 font-semibold">+5/reopen (max 10)</div>
            <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-rose-600 h-full rounded-full" style={{ width: `${(breakdown.reopen / 10) * 100}%` }} />
            </div>
          </div>
        </div>

        {/* Interactive Controls Form */}
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Column 1: Category & Severity */}
          <div className="space-y-6">
            <div className="space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                1. Civic Category (Hazard Base Weight)
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CivicCategory)}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-[#1E3A8A]"
              >
                <option value="open_manhole">Open / Broken Manhole (Weight: 1.0)</option>
                <option value="pothole">Pothole / Road Crater (Weight: 0.8)</option>
                <option value="water_leak">Water Leak / Burst Pipe (Weight: 0.7)</option>
                <option value="waterlogging">Waterlogging / Flooded Road (Weight: 0.7)</option>
                <option value="fallen_tree">Fallen Tree / Blocked Way (Weight: 0.7)</option>
                <option value="streetlight">Broken Streetlight (Weight: 0.6)</option>
                <option value="garbage">Garbage Dump / Overflow (Weight: 0.6)</option>
                <option value="drain_blockage">Drain Blockage (Weight: 0.6)</option>
                <option value="footpath">Broken Footpath (Weight: 0.5)</option>
                <option value="road_marking">Faded Road Marking (Weight: 0.4)</option>
                <option value="other">Other Civic Defect (Weight: 0.4)</option>
              </select>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                2. Citizen Reported Severity
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['minor', 'moderate', 'dangerous'] as SeverityLevel[]).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityUser(sev)}
                    className={`py-2 px-3 rounded-lg text-xs font-bold capitalize transition-all border ${
                      severityUser === sev
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {sev} ({SEVERITY_MULTIPLIERS[sev]}x)
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">AI Vision Severity Blend (50/50)</span>
                <input
                  type="checkbox"
                  checked={enableAiSeverity}
                  onChange={(e) => setEnableAiSeverity(e.target.checked)}
                  className="rounded text-[#1E3A8A] focus:ring-[#1E3A8A] w-4 h-4 cursor-pointer"
                />
              </div>
              {enableAiSeverity && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                  {(['minor', 'moderate', 'dangerous'] as SeverityLevel[]).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityAi(sev)}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold capitalize border ${
                        severityAi === sev
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      AI: {sev}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  3. Duplicate Signal (Unique Citizens within 50m)
                </label>
                <span className="text-xs font-black text-[#1E3A8A] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {uniqueReporters} {uniqueReporters === 1 ? 'Report' : 'Merged Reports / Upvotes'}
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="12"
                value={uniqueReporters}
                onChange={(e) => setUniqueReporters(parseInt(e.target.value, 10))}
                className="w-full accent-[#1E3A8A] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-bold">
                <span>1 (0 pts)</span>
                <span>2–3 (10 pts)</span>
                <span>4–6 (18 pts)</span>
                <span>7+ (25 pts)</span>
              </div>
            </div>
          </div>

          {/* Column 2: Location Criticality, Age, Equity, Reopen */}
          <div className="space-y-6">
            <div className="space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                4. Location Criticality Factors (Capped at 25 pts)
              </label>
              <div className="space-y-2">
                <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer text-xs font-semibold text-slate-800">
                  <span>School or Hospital within 200m (+10 pts)</span>
                  <input
                    type="checkbox"
                    checked={nearSchoolOrHospital}
                    onChange={(e) => setNearSchoolOrHospital(e.target.checked)}
                    className="rounded text-[#1E3A8A] focus:ring-[#1E3A8A] w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer text-xs font-semibold text-slate-800">
                  <span>On Arterial or Primary Transit Road (+7 pts)</span>
                  <input
                    type="checkbox"
                    checked={onArterialRoad}
                    onChange={(e) => setOnArterialRoad(e.target.checked)}
                    className="rounded text-[#1E3A8A] focus:ring-[#1E3A8A] w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer text-xs font-semibold text-slate-800">
                  <span>Bus Stop or Metro Gate within 100m (+3 pts)</span>
                  <input
                    type="checkbox"
                    checked={nearBusStop}
                    onChange={(e) => setNearBusStop(e.target.checked)}
                    className="rounded text-[#1E3A8A] focus:ring-[#1E3A8A] w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer text-xs font-semibold text-slate-800">
                  <span>Commercial Market or High-Footfall Hub (+3 pts)</span>
                  <input
                    type="checkbox"
                    checked={nearMarket}
                    onChange={(e) => setNearMarket(e.target.checked)}
                    className="rounded text-[#1E3A8A] focus:ring-[#1E3A8A] w-4 h-4"
                  />
                </label>
              </div>

              <div className="pt-2">
                <div className="text-[11px] font-bold text-slate-600 mb-1.5">Ward Population Density Band:</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as const).map((density) => (
                    <button
                      key={density}
                      type="button"
                      onClick={() => setWardDensityBand(density)}
                      className={`py-1.5 px-2 rounded-md text-xs font-bold capitalize border ${
                        wardDensityBand === density
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {density} ({density === 'high' ? '+2' : density === 'medium' ? '+1' : '0'} pts)
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase text-slate-700">Days Open</label>
                  <span className="text-xs font-bold text-slate-700">{daysOpen}d</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={daysOpen}
                  onChange={(e) => setDaysOpen(parseInt(e.target.value, 10))}
                  className="w-full accent-purple-600 cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 font-semibold">+1 pt/day (max 20)</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase text-slate-700">Equity Boost</label>
                  <span className="text-xs font-bold text-emerald-700">+{equityAdjustment}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={equityAdjustment}
                  onChange={(e) => setEquityAdjustment(parseInt(e.target.value, 10))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 font-semibold">Under-served wards (0–10)</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase text-slate-700">Reopen Count</label>
                  <span className="text-xs font-bold text-rose-700">+{reopenCount * 5}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[0, 1, 2].map((rc) => (
                    <button
                      key={rc}
                      type="button"
                      onClick={() => setReopenCount(rc)}
                      className={`py-1 rounded text-xs font-bold border ${
                        reopenCount === rc
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {rc} ({rc * 5}p)
                    </button>
                  ))}
                </div>
                <div className="text-[10px] text-slate-400 font-semibold">+5/reopen (max 10)</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Mathematical Formula Breakdown */}
      <div className="space-y-6">
        <div className="text-center space-y-1">
          <h2 className="text-2xl font-bold text-slate-900">The 5 Core Dimensions Explained</h2>
          <p className="text-xs text-slate-500">Every single point is grounded in physical civic vulnerability, zero subjective bias.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">1. Physical Severity (0–30 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Calculated as <code className="text-xs bg-slate-100 px-1 py-0.5 rounded font-mono font-bold">Category_Weight × Severity_Multiplier × 30</code>. Open manholes (1.0) and deep craters (0.8) receive higher base weights than faded road markings (0.4). When AI vision analyzes photo evidence, user and AI severity are blended 50/50.
            </p>
          </div>

          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">2. Location Criticality (0–25 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Spatial vulnerability based on proximity: School/Hospital within 200m (+10), Arterial roads (+7), Bus stops (+3), Commercial markets (+3), plus population density band (+0 to +2 pts). High pedestrian and student traffic accelerates priority automatically.
            </p>
          </div>

          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">3. Citizen Frequency (0–25 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Instead of discarding duplicate complaints, NagrikOne clusters reports within a 50m radius and treats &quot;I&apos;m affected too&quot; upvotes as community signal boosts. 1 report gives 0 pts, 2–3 reports give 10 pts, 4–6 reports give 18 pts, and 7+ reports give the maximum 25 pts.
            </p>
          </div>

          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">4. Aging Acceleration (0–20 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Adds +1 pt per day open, capped at 20 points. Unresolved issues naturally climb the officer resolution queue so neglected minor issues eventually trigger mandatory review and dispatch.
            </p>
          </div>

          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">5. Ward Equity Adjustment (0–10 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Prevents vocal, affluent neighborhoods with high smartphone penetration from capturing all municipal resources. Historically underserved or low-reporting wards receive up to +10 equity points based on infrastructure deficit.
            </p>
          </div>

          <div className="card-nagrik p-6 bg-white border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">6. Dispute & Reopen Penalty (0–10 pts)</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              If an officer marks an issue resolved but the original citizen or 2 independent residents dispute the repair, the issue reopens instantly with a <strong className="text-slate-900">+5 priority boost</strong> (capped at +10). Fake fixes are pushed straight to the top of the queue.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Priority Bands & SLAs */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-slate-900">Official Municipal SLA Tiers</h2>
          <p className="text-xs text-slate-500">How priority score maps directly to legally mandated municipal turnaround times.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 bg-white border-2 border-red-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-red-600 bg-red-50 px-2 py-0.5 rounded">High Band</span>
              <span className="text-xs font-extrabold text-slate-900">Score 70 – 100</span>
            </div>
            <div className="text-2xl font-black text-slate-900">24 Hours</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Severe life safety risk, arterial disruption, or multiple duplicate disputes. Automatic escalation to Executive Engineer if approaching deadline.
            </p>
          </div>

          <div className="p-5 bg-white border-2 border-amber-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-amber-600 bg-amber-50 px-2 py-0.5 rounded">Medium Band</span>
              <span className="text-xs font-extrabold text-slate-900">Score 40 – 69</span>
            </div>
            <div className="text-2xl font-black text-slate-900">72 Hours</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Active civic disruption in residential corridors or moderate leaks. Bundled into route-optimized work orders for field crews.
            </p>
          </div>

          <div className="p-5 bg-white border-2 border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-slate-600 bg-slate-100 px-2 py-0.5 rounded">Low Band</span>
              <span className="text-xs font-extrabold text-slate-900">Score 0 – 39</span>
            </div>
            <div className="text-2xl font-black text-slate-900">7 Days</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Cosmetic or minor defects on local streets with single report. Gains aging points each day to guarantee eventual municipal attention.
            </p>
          </div>
        </div>
      </div>

      {/* 5. Return to Map CTA */}
      <div className="p-8 bg-[#1E3A8A] text-white rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6 shadow-md">
        <div className="space-y-1 text-center sm:text-left">
          <h3 className="text-xl font-bold">See Real Gurugram Issues Ranked Live</h3>
          <p className="text-xs text-blue-100">
            Explore active civic issues across DLF Phase 4, Sushant Lok, and Old Gurugram on the interactive map.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/map"
            className="px-5 py-2.5 bg-[#F59E0B] hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <span>Explore City Map</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/scoreboard"
            className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl border border-white/20 transition-colors"
          >
            <span>View Ward Scoreboard</span>
          </Link>
        </div>
      </div>

      {/* Footer notice */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>Prototype with demo data</span> &bull; <span>Open Scoring Transparency</span>
      </footer>
    </div>
  );
}
