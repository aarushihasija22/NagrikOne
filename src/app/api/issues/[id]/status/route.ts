import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';
import { sendNotification } from '@/lib/notifications';

export async function PATCH(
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
    const { status, note, assigned_dept, assigned_to, escalation_level } = body;

    const validStatuses = [
      'reported',
      'verified',
      'assigned',
      'in_progress',
      'resolved',
      'reopened',
      'closed',
    ];

    if (status && !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();
    const callerRole = authCheck.profile?.role;

    // Field Officer Security Enforcements:
    if (callerRole === 'officer') {
      // 1. Officers cannot change assignment fields
      if (assigned_to !== undefined || assigned_dept !== undefined) {
        return NextResponse.json(
          { error: 'Forbidden: Field officers cannot change assignment fields.' },
          { status: 403 }
        );
      }

      // 2. Officers can only update issues assigned to them, OR verify an unassigned reported issue during triage
      const { data: targetIssue, error: issueFetchErr } = await supabase
        .from('issues')
        .select('id, status, assigned_to')
        .eq('id', id)
        .maybeSingle();

      if (issueFetchErr || !targetIssue) {
        return NextResponse.json({ error: 'Issue not found.' }, { status: 404 });
      }

      const isVerifyingUnassigned = (status === 'verified' && !targetIssue.assigned_to && targetIssue.status === 'reported');
      if (!isVerifyingUnassigned && (!targetIssue.assigned_to || targetIssue.assigned_to !== authCheck.user?.id)) {
        return NextResponse.json(
          { error: 'Forbidden: Officers can only update issues that are assigned to them.' },
          { status: 403 }
        );
      }
    }

    const updatePayload: Record<string, any> = {};
    if (status) updatePayload.status = status;
    if (assigned_dept) updatePayload.assigned_dept = assigned_dept;
    if (assigned_to !== undefined) updatePayload.assigned_to = assigned_to;
    if (escalation_level !== undefined) {
      if (escalation_level < 1 || escalation_level > 3) {
        return NextResponse.json(
          { error: 'Escalation level must be between 1 and 3' },
          { status: 400 }
        );
      }

      const callerRole = authCheck.profile?.role;

      // Field officers cannot escalate to L2 (Department Head) or L3 (Commissioner)
      if (escalation_level >= 2 && callerRole === 'officer') {
        return NextResponse.json(
          {
            error: `Forbidden: Field officers cannot escalate issues to Level ${escalation_level}. Moving an issue to Level 2 (Department Head) or Level 3 (Commissioner) requires department head or admin authorization.`,
          },
          { status: 403 }
        );
      }

      // Moving to L3 requires dept_head or admin
      if (escalation_level === 3 && callerRole !== 'admin' && callerRole !== 'dept_head') {
        return NextResponse.json(
          {
            error: `Forbidden: Moving an issue to Level 3 (Commissioner) requires department head or admin authorization.`,
          },
          { status: 403 }
        );
      }

      updatePayload.escalation_level = escalation_level;
    }

    if (status === 'resolved') {
      updatePayload.resolved_at = new Date().toISOString();
    }

    // If reopening, increment reopen_count with capped boost
    if (status === 'reopened') {
      const { data: currentIssue } = await supabase
        .from('issues')
        .select('reopen_count, score')
        .eq('id', id)
        .single();

      if (currentIssue) {
        const curReopen = currentIssue.reopen_count || 0;
        updatePayload.reopen_count = curReopen + 1;
        // Award +5 per reopen, capped at +10 total reopen boost (reopen_count <= 2)
        if (curReopen < 2) {
          updatePayload.score = Math.min(100, (currentIssue.score || 0) + 5);
        }
      }
    }

    const { data: updatedIssue, error: updateErr } = await supabase
      .from('issues')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      console.error('Failed to update issue status:', updateErr);
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // Determine event note and type
    const officerName = authCheck.profile?.name || 'Municipal Officer';
    let eventType = status || 'updated';
    let defaultNote = `${officerName} updated issue details`;

    if (status) {
      defaultNote = `${officerName} transitioned status to "${status.replace('_', ' ')}"`;
    }
    if (escalation_level) {
      eventType = 'escalated';
      const levelNames: Record<number, string> = {
        1: 'Ward Officer / Field Inspector',
        2: 'Department Head (Executive Engineer)',
        3: 'Municipal Commissioner',
      };
      defaultNote = `Issue escalated to Level ${escalation_level} (${levelNames[escalation_level] || 'Higher Authority'})`;
    }

    // Log to issue_events (real schema)
    try {
      await supabase.from('issue_events').insert({
        issue_id: id,
        actor_id: authCheck.user?.id || null,
        role: authCheck.profile?.role === 'admin' ? 'admin' : 'officer',
        type: eventType,
        note: note || defaultNote,
      });
    } catch (evtErr) {
      console.warn('Failed to insert issue_event:', evtErr);
    }

    // Trigger mock webhook
    try {
      const webhookPayload = {
        event: escalation_level ? 'issue.escalated' : 'issue.status_changed',
        issue_id: id,
        status: status || updatedIssue.status,
        escalation_level: escalation_level || updatedIssue.escalation_level,
        actor: { id: authCheck.user?.id, name: officerName, role: authCheck.profile?.role },
        timestamp: new Date().toISOString(),
      };
      const host = req.headers.get('host') || 'localhost:3000';
      const proto = host.includes('localhost') ? 'http' : 'https';
      const webhookSecret = process.env.WEBHOOK_SECRET || 'nagrikone_webhook_mock_secret';
      fetch(`${proto}://${host}/api/webhooks/mock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret,
        },
        body: JSON.stringify(webhookPayload),
      }).catch(() => {});
    } catch {}

    // Dispatch Lifecycle Notifications (assigned, in_progress, escalated)
    try {
      if (escalation_level) {
        await sendNotification({
          userId: updatedIssue.reporter_id,
          issueId: id,
          event: 'escalated',
          title: `Issue Escalated (Level ${escalation_level})`,
          message: note || `Issue priority has been escalated to Level ${escalation_level} for senior review.`,
        });
      } else if (status === 'assigned') {
        await sendNotification({
          userId: updatedIssue.reporter_id,
          issueId: id,
          event: 'assigned',
          title: 'Issue Assigned to Department',
          message: note || `Your report has been assigned to the municipal department for resolution.`,
        });
      } else if (status === 'in_progress') {
        await sendNotification({
          userId: updatedIssue.reporter_id,
          issueId: id,
          event: 'in_progress',
          title: 'Work In Progress',
          message: note || `Field crew has been dispatched and repairs are underway.`,
        });
      }
    } catch (notifErr) {
      console.warn('Failed to dispatch status notification:', notifErr);
    }

    return NextResponse.json({ success: true, issue: updatedIssue });
  } catch (err: any) {
    console.error('Status update error:', err);
    return NextResponse.json({ error: err.message || 'Status update failed' }, { status: 500 });
  }
}
