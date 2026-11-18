import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    // 1. Admin Role Verification
    const authCheck = await verifyStaffAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    if (authCheck.profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: Only administrators can query the officer roster.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const filterDept = searchParams.get('department_id');
    const filterWard = searchParams.get('ward_id');

    const supabase = getServiceSupabase();

    // 2. Fetch all officers from profiles (strictly requires migration 006 department_id)
    const { data: officers, error: offErr } = await supabase
      .from('profiles')
      .select('id, name, email, phone, role, department_id, ward_id, departments(name), wards(name)')
      .eq('role', 'officer');

    if (offErr) {
      return NextResponse.json({ error: offErr.message }, { status: 500 });
    }

    // 3. Calculate open workload for each officer (issues assigned with status NOT IN ('resolved', 'closed'))
    const { data: activeAssignments } = await supabase
      .from('issues')
      .select('assigned_to')
      .not('status', 'in', '("resolved","closed")')
      .not('assigned_to', 'is', null);

    const workloadMap: Record<string, number> = {};
    for (const a of activeAssignments || []) {
      if (a.assigned_to) {
        workloadMap[a.assigned_to] = (workloadMap[a.assigned_to] || 0) + 1;
      }
    }

    const officerRoster = (officers || []).map((o: any) => ({
      id: o.id,
      name: o.name || o.email?.split('@')[0] || 'Field Officer',
      email: o.email,
      phone: o.phone,
      department_id: o.department_id,
      department_name: o.departments?.name || 'General Operations',
      ward_id: o.ward_id,
      ward_name: o.wards?.name || 'All Wards',
      open_workload: workloadMap[o.id] || 0,
    }));

    // Filter if requested
    let matchedOfficers = officerRoster;
    if (filterDept && filterDept !== 'all') {
      matchedOfficers = matchedOfficers.filter((o) => !o.department_id || o.department_id === filterDept);
    }
    if (filterWard && filterWard !== 'all') {
      matchedOfficers = matchedOfficers.filter((o) => !o.ward_id || o.ward_id === filterWard);
    }

    // Sort by open workload ascending
    matchedOfficers.sort((a, b) => a.open_workload - b.open_workload);

    return NextResponse.json({
      success: true,
      officers: matchedOfficers,
      allOfficers: officerRoster,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch officers' }, { status: 500 });
  }
}
