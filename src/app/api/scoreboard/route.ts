import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceSupabase();

    // 1. Fetch live wards, departments, issues, and leaderboard profiles concurrently
    const [wardsRes, deptsRes, issuesRes, profsRes] = await Promise.all([
      supabase
        .from('wards')
        .select('id, name, population_sim, reports_per_1000, old_infra, density_band')
        .order('name'),
      supabase
        .from('departments')
        .select('id, name, categories')
        .order('name'),
      supabase
        .from('issues')
        .select('id, category, ward_id, assigned_dept, status, score, reopen_count, created_at, resolved_at, sla_due_at, reporter_id'),
      supabase
        .from('profiles')
        .select('id, name, points, role, ward_id')
        .order('points', { ascending: false })
        .limit(10),
    ]);

    if (wardsRes.error) throw wardsRes.error;
    if (deptsRes.error) throw deptsRes.error;
    if (issuesRes.error) throw issuesRes.error;
    if (profsRes.error) throw profsRes.error;

    const wards = wardsRes.data;
    const departments = deptsRes.data;
    const allIssues = issuesRes.data;
    const profiles = profsRes.data;

    const issues = allIssues || [];
    const totalReported = issues.length;
    const resolvedIssues = issues.filter((i) => i.status === 'resolved');
    const totalResolved = resolvedIssues.length;

    // Calculate resolution times in hours
    const resolutionTimes: number[] = [];
    let withinSlaCount = 0;

    for (const r of resolvedIssues) {
      if (r.resolved_at && r.created_at) {
        const diffHours = Math.max(
          1,
          Math.round((new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60))
        );
        resolutionTimes.push(diffHours);
      }
      if (r.sla_due_at && r.resolved_at) {
        if (new Date(r.resolved_at) <= new Date(r.sla_due_at)) {
          withinSlaCount++;
        }
      }
    }

    const cityAvgResolutionHours =
      resolutionTimes.length > 0
        ? Math.round(resolutionTimes.reduce((a, b) => a + b, 0) / resolutionTimes.length)
        : 24;

    // Calculate city median resolution time
    let cityMedianResolutionHours = 24;
    if (resolutionTimes.length > 0) {
      const sorted = [...resolutionTimes].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      cityMedianResolutionHours =
        sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    }

    const cityReopenRate =
      totalResolved > 0
        ? Math.round(
            (resolvedIssues.filter((i) => (i.reopen_count || 0) > 0).length / totalResolved) * 1000
          ) / 10
        : 0;

    const citySlaCompliance =
      totalResolved > 0 ? Math.round((withinSlaCount / totalResolved) * 100) : 85;

    // 5. Compute Per-Ward Metrics (Live from Supabase)
    const wardMetrics = (wards || []).map((w) => {
      const wardIssues = issues.filter((i) => i.ward_id === w.id);
      const wardResolved = wardIssues.filter((i) => i.status === 'resolved');

      const wardTimes: number[] = [];
      for (const r of wardResolved) {
        if (r.resolved_at && r.created_at) {
          const hrs = Math.max(
            1,
            Math.round((new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60))
          );
          wardTimes.push(hrs);
        }
      }

      // If ward has no resolved issues yet, project based on backlog age
      let avgWardHours = 0;
      if (wardTimes.length > 0) {
        avgWardHours = Math.round(wardTimes.reduce((a, b) => a + b, 0) / wardTimes.length);
      } else if (wardIssues.length > 0) {
        const ages = wardIssues.map((i) =>
          Math.max(1, Math.round((Date.now() - new Date(i.created_at).getTime()) / (1000 * 60 * 60)))
        );
        avgWardHours = Math.round(ages.reduce((a, b) => a + b, 0) / ages.length);
      } else {
        avgWardHours = cityAvgResolutionHours;
      }

      const wardReopenedCount = wardResolved.filter((i) => (i.reopen_count || 0) > 0).length;
      const wardReopenRate =
        wardResolved.length > 0 ? Math.round((wardReopenedCount / wardResolved.length) * 1000) / 10 : 0;

      // Spec equity highlight: average resolution time per ward, highlighting wards waiting more than 3x city median
      const isWaiting3xMedian = avgWardHours >= 3 * cityMedianResolutionHours;

      // Equity boost active indicator per 002_scoring
      const equityBoostActive =
        (w.reports_per_1000 || 0) < 5 && (Boolean(w.old_infra) || w.density_band === 'high');

      return {
        id: w.id,
        name: w.name,
        population_sim: w.population_sim || 50000,
        population_sim_label: 'simulated',
        density: w.density_band || 'medium',
        reports_per_1000: w.reports_per_1000 || 0,
        reported: wardIssues.length,
        resolved: wardResolved.length,
        activeBacklog: wardIssues.length - wardResolved.length,
        avgResolutionHours: avgWardHours,
        reopenRate: wardReopenRate,
        isWaiting3xMedian,
        equityBoostActive,
        equityPoints: equityBoostActive ? 5 : 0,
      };
    });

    // 6. Compute Per-Department Metrics (Live from Supabase)
    const deptMetrics = (departments || []).map((d) => {
      const deptCats = Array.isArray(d.categories) ? d.categories : [];
      const deptIssues = issues.filter(
        (i) => i.assigned_dept === d.id || deptCats.includes(i.category)
      );
      const deptResolved = deptIssues.filter((i) => i.status === 'resolved');

      let deptWithinSla = 0;
      const deptTimes: number[] = [];
      for (const r of deptResolved) {
        if (r.resolved_at && r.created_at) {
          deptTimes.push(
            Math.max(1, Math.round((new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60)))
          );
        }
        if (r.sla_due_at && r.resolved_at && new Date(r.resolved_at) <= new Date(r.sla_due_at)) {
          deptWithinSla++;
        }
      }

      const avgHours =
        deptTimes.length > 0
          ? Math.round(deptTimes.reduce((a, b) => a + b, 0) / deptTimes.length)
          : 24;

      const slaRate =
        deptResolved.length > 0 ? Math.round((deptWithinSla / deptResolved.length) * 100) : 85;

      const grade: 'A' | 'B' | 'C' = slaRate >= 85 ? 'A' : slaRate >= 70 ? 'B' : 'C';

      return {
        id: d.id,
        name: d.name,
        categories: deptCats,
        assigned: deptIssues.length,
        resolved: deptResolved.length,
        activeBacklog: deptIssues.length - deptResolved.length,
        slaRate,
        avgHours,
        grade,
      };
    });

    // 7. Civic Leaderboard from Real Profiles table (points)
    const leaderboard = (profiles || []).map((p, idx) => {
      const userIssues = issues.filter((i) => i.reporter_id === p.id);
      const pts = p.points || 0;

      let badge = 'Civic Contributor';
      if (pts >= 100) badge = 'Civic Champion';
      else if (pts >= 50) badge = 'Eagle Eye';
      else if (pts >= 20) badge = 'Neighbourhood Watch';
      else if (pts >= 10) badge = 'First Report';

      const userWard = wards?.find((w) => w.id === p.ward_id)?.name || 'Gurugram';

      return {
        rank: idx + 1,
        id: p.id,
        name: p.name || 'Anonymous Citizen',
        role: p.role,
        ward: userWard,
        points: pts,
        reportsSubmitted: userIssues.length,
        badge,
      };
    });

    const metricsPayload = {
      totalReported,
      totalResolved,
      cityAvgResolutionHours,
      cityMedianResolutionHours,
      cityReopenRate,
      citySlaCompliance,
    };

    return NextResponse.json({
      success: true,
      summary: metricsPayload,
      metrics: metricsPayload,
      wards: wardMetrics,
      departments: deptMetrics,
      leaderboard,
    });
  } catch (err: any) {
    console.error('Error computing live scoreboard metrics:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
