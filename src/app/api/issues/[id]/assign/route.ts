import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 1. Independent Role Verification: Strictly ADMIN ONLY
    const authCheck = await verifyStaffAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    if (authCheck.profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: Only administrators can assign issues to officers.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { assigned_dept, assigned_to, note } = body;

    if (!assigned_to) {
      return NextResponse.json(
        { error: 'An officer assignee (assigned_to) is required.' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 2. Validate that the assignee exists and has the 'officer' role
    const { data: assigneeProfile, error: assigneeErr } = await supabase
      .from('profiles')
      .select('id, name, role, department_id, ward_id')
      .eq('id', assigned_to)
      .maybeSingle();

    if (assigneeErr) {
      return NextResponse.json({ error: assigneeErr.message }, { status: 500 });
    }

    if (!assigneeProfile) {
      return NextResponse.json(
        { error: 'Assignee not found in municipal staff directory.' },
        { status: 400 }
      );
    }

    if (assigneeProfile.role !== 'officer') {
      return NextResponse.json(
        { error: `Cannot assign issue: Target user has role '${assigneeProfile.role}'. Issues can only be assigned to officers.` },
        { status: 400 }
      );
    }

    // 3. Fetch target issue to determine department and reporter
    const { data: currentIssue, error: fetchErr } = await supabase
      .from('issues')
      .select('id, category, ward_id, assigned_dept, reporter_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !currentIssue) {
      return NextResponse.json({ error: 'Issue not found.' }, { status: 404 });
    }

    // Determine target department: explicit assigned_dept > officer department > department matching category
    let targetDeptId = assigned_dept || assigneeProfile.department_id || currentIssue.assigned_dept;
    if (!targetDeptId) {
      const { data: deptMatch } = await supabase
        .from('departments')
        .select('id')
        .contains('categories', [currentIssue.category])
        .maybeSingle();
      if (deptMatch) targetDeptId = deptMatch.id;
    }

    // 4. Update issue: set assigned_to, assigned_dept, and status = 'assigned'
    const updatePayload: Record<string, any> = {
      status: 'assigned',
      assigned_to: assigned_to,
    };
    if (targetDeptId) {
      updatePayload.assigned_dept = targetDeptId;
    }

    const { data: updatedIssue, error: updateErr } = await supabase
      .from('issues')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // 5. Add timeline event with actor role admin (generic or genuine admin text, no hardcoded names)
    const noteText = (typeof note === 'string' && note.trim().length > 0)
      ? note.trim()
      : 'Issue assigned to field officer for inspection and resolution.';

    await supabase.from('issue_events').insert({
      issue_id: id,
      actor_id: authCheck.user?.id || null,
      role: 'admin', // DB check constraint: admin
      type: 'assigned',
      note: noteText,
    });

    // 6. Send "Assigned" notifications
    // 6a. Notification to assigned Officer
    await supabase.from('notifications').insert({
      user_id: assigned_to,
      title: 'Issue Assigned',
      message: `Issue #${id.slice(0, 8)} (${currentIssue.category}) has been assigned to you for inspection and resolution.`,
      issue_id: id,
    });

    // 6b. Notification to Citizen Reporter (if non-anonymous)
    if (currentIssue.reporter_id) {
      await supabase.from('notifications').insert({
        user_id: currentIssue.reporter_id,
        title: 'Issue Assigned',
        message: `Your reported civic issue (${currentIssue.category}) has been assigned to an officer.`,
        issue_id: id,
      });
    }

    return NextResponse.json({
      success: true,
      issue: updatedIssue,
      assignedDept: targetDeptId,
      assignedTo: assigned_to,
      assigneeName: assigneeProfile.name || 'Field Officer',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Assignment failed' }, { status: 500 });
  }
}
