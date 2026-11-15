import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 1. Independent Staff Role Verification
    const authCheck = await verifyStaffAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const body = await req.json();
    const { assigned_dept, assigned_to, note } = body;

    if (!assigned_dept && !assigned_to) {
      return NextResponse.json(
        { error: 'At least one of assigned_dept or assigned_to is required' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    const updatePayload: Record<string, any> = {
      status: 'assigned',
    };
    if (assigned_dept) updatePayload.assigned_dept = assigned_dept;
    if (assigned_to) updatePayload.assigned_to = assigned_to;

    const { data: updatedIssue, error: updateErr } = await supabase
      .from('issues')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // Determine department or worker name
    let targetName = 'department';
    if (assigned_dept) {
      const { data: dept } = await supabase
        .from('departments')
        .select('name')
        .eq('id', assigned_dept)
        .single();
      if (dept) targetName = dept.name;
    }
    if (assigned_to) {
      const { data: worker } = await supabase
        .from('profiles')
        .select('name')
        .eq('id', assigned_to)
        .single();
      if (worker) targetName += ` (Field Worker: ${worker.name})`;
    }

    const officerName = authCheck.profile?.name || 'Municipal Officer';
    await supabase.from('issue_events').insert({
      issue_id: id,
      actor_id: authCheck.user?.id || null,
      role: 'officer',
      type: 'assigned',
      note: note || `${officerName} assigned issue to ${targetName}.`,
    });

    return NextResponse.json({
      success: true,
      issue: updatedIssue,
      assignedDept: assigned_dept,
      assignedTo: assigned_to,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Assignment failed' }, { status: 500 });
  }
}
