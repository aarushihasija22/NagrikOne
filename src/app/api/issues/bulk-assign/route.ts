import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';

export async function POST(req: NextRequest) {
  try {
    // 1. Role Verification: Strictly ADMIN ONLY
    const authCheck = await verifyStaffAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    if (authCheck.profile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: Only administrators can assign issues.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { issue_ids, assigned_to, assigned_dept } = body;

    if (!Array.isArray(issue_ids) || issue_ids.length === 0) {
      return NextResponse.json(
        { error: 'A list of issue_ids is required for bulk assignment.' },
        { status: 400 }
      );
    }

    if (!assigned_to) {
      return NextResponse.json(
        { error: 'An officer assignee (assigned_to) is required.' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 2. Validate that the assignee exists and has 'officer' role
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
        { error: 'Assignee not found in staff directory.' },
        { status: 400 }
      );
    }

    if (assigneeProfile.role !== 'officer') {
      return NextResponse.json(
        { error: `Cannot assign issues: Target user has role '${assigneeProfile.role}'. Issues can only be assigned to officers.` },
        { status: 400 }
      );
    }

    const adminName = authCheck.profile?.name || 'Administrator';
    const officerName = assigneeProfile.name || 'Field Officer';
    const updatedCount = issue_ids.length;

    // Update each issue, add timeline event, and notify
    for (const issueId of issue_ids) {
      const updatePayload: Record<string, any> = {
        status: 'assigned',
        assigned_to: assigned_to,
      };
      if (assigned_dept || assigneeProfile.department_id) {
        updatePayload.assigned_dept = assigned_dept || assigneeProfile.department_id;
      }

      const { data: updatedIssue } = await supabase
        .from('issues')
        .update(updatePayload)
        .eq('id', issueId)
        .select('id, category, reporter_id')
        .single();

      if (updatedIssue) {
        // Add timeline event with actor role admin (generic or genuine admin text, no hardcoded names)
        await supabase.from('issue_events').insert({
          issue_id: issueId,
          actor_id: authCheck.user?.id || null,
          role: 'admin',
          type: 'assigned',
          note: 'Issue assigned to field officer via bulk assignment.',
        });

        // Notification to Officer
        await supabase.from('notifications').insert({
          user_id: assigned_to,
          title: 'Issue Assigned',
          message: `Issue #${issueId.slice(0, 8)} (${updatedIssue.category}) has been assigned to you.`,
          issue_id: issueId,
        });

        // Notification to Reporter
        if (updatedIssue.reporter_id) {
          await supabase.from('notifications').insert({
            user_id: updatedIssue.reporter_id,
            title: 'Issue Assigned',
            message: `Your reported civic issue (${updatedIssue.category}) has been assigned to an officer.`,
            issue_id: issueId,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      count: updatedCount,
      assignedTo: assigned_to,
      assigneeName: officerName,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Bulk assignment failed' }, { status: 500 });
  }
}
