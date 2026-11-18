import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { fixed, notes, photoUrl } = body;

    if (typeof fixed !== 'boolean') {
      return NextResponse.json(
        { error: 'Field "fixed" (boolean) is required' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 1. Mandatory Citizen Authentication Check
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json(
        { error: 'Authentication required: You must be logged in to confirm or dispute this issue.' },
        { status: 401 }
      );
    }
    const token = authHeader.substring(7).trim();
    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !authData?.user) {
      return NextResponse.json(
        { error: 'Invalid or expired session. Please log in again.' },
        { status: 401 }
      );
    }
    const userId = authData.user.id;

    // 2. Staff Guard: Officers/Staff cannot confirm or dispute on citizens' behalf
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (profile && ['officer', 'dept_head', 'admin'].includes(profile.role)) {
      return NextResponse.json(
        { error: 'Officers and staff members cannot confirm or dispute resolutions on citizens\' behalf.' },
        { status: 403 }
      );
    }

    // 3. Fetch current issue
    const { data: issue, error: fetchErr } = await supabase
      .from('issues')
      .select('id, status, score, reopen_count, reporter_id, device_hash')
      .eq('id', id)
      .single();

    if (fetchErr || !issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    // Must be in resolved or reopened status to confirm or dispute
    if (issue.status !== 'resolved' && issue.status !== 'reopened') {
      return NextResponse.json(
        { error: `Citizen confirmation is only available for resolved issues (Current status: "${issue.status}").` },
        { status: 400 }
      );
    }

    // 4. Strict Eligibility Check: ONLY original reporter and merged reporters
    const isOriginalReporter = (issue.reporter_id === userId);

    let isMergedReporter = false;
    if (!isOriginalReporter) {
      const { data: childIssues } = await supabase
        .from('issues')
        .select('id')
        .eq('parent_issue_id', id)
        .eq('reporter_id', userId);

      if (childIssues && childIssues.length > 0) {
        isMergedReporter = true;
      }
    }

    if (!isOriginalReporter && !isMergedReporter) {
      return NextResponse.json(
        { error: 'Forbidden: Only the original reporter and citizens whose reports were merged into this issue are eligible to confirm or dispute.' },
        { status: 403 }
      );
    }

    // 5. One confirmation/dispute per citizen per issue check
    const { data: existingConfirmations } = await supabase
      .from('confirmations')
      .select('id, fixed')
      .eq('issue_id', id)
      .eq('user_id', userId);

    if (existingConfirmations && existingConfirmations.length > 0) {
      return NextResponse.json(
        {
          error: 'You have already submitted verification feedback for this issue. Duplicate submissions are not permitted.',
          duplicate: true,
        },
        { status: 409 }
      );
    }

    // 6. Record new confirmation entry in confirmations table
    const { error: insertErr } = await supabase.from('confirmations').insert({
      issue_id: id,
      user_id: userId,
      device_hash: `user_${userId}`,
      fixed,
      photo_url: photoUrl || null,
    });

    if (insertErr) {
      console.error('Failed to insert confirmation:', insertErr);
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    if (fixed) {
      // CITIZEN CONFIRMS RESOLUTION ("Yes, it's fixed"):
      // Reporter Yes closes the issue immediately; +5 points awarded
      try {
        await supabase
          .from('issues')
          .update({ status: 'closed' })
          .eq('id', id);
      } catch {}

      await supabase.from('issue_events').insert({
        issue_id: id,
        actor_id: userId,
        role: 'citizen',
        type: 'closed',
        note: notes || 'Citizen confirmed satisfactory resolution. Issue officially closed.',
      });

      // Award +5 points for confirming a fix
      let pointsAwarded = 0;
      try {
        const { data: prof } = await supabase
          .from('profiles')
          .select('points')
          .eq('id', userId)
          .single();

        if (prof) {
          await supabase
            .from('profiles')
            .update({ points: (prof.points || 0) + 5 })
            .eq('id', userId);
          pointsAwarded = 5;
        }
      } catch {}

      // Dispatch Lifecycle Notification: confirmed / closed
      try {
        if (issue.reporter_id) {
          await sendNotification({
            userId: issue.reporter_id,
            issueId: id,
            event: 'confirmed',
            title: 'Resolution Confirmed & Closed',
            message: 'Original reporter verified the repair. Issue is officially closed! (+5 points awarded)',
          });
        }
      } catch (notifErr) {
        console.warn('Failed to dispatch confirm notification:', notifErr);
      }

      return NextResponse.json({
        success: true,
        confirmed: true,
        closed: true,
        pointsAwarded,
        message: 'Resolution verified! Issue officially closed.',
      });
    } else {
      // CITIZEN DISPUTES ("No, still broken"):
      // Reporter No reopens immediately; +5 per reopen (capped at +10 max boost)
      const curReopen = issue.reopen_count || 0;
      const newReopenCount = curReopen + 1;
      let boost = 0;
      if (curReopen < 2) {
        boost = 5;
      }
      const newScore = Math.min(100, (issue.score || 0) + boost);

      const { data: reopenedIssue, error: updateErr } = await supabase
        .from('issues')
        .update({
          status: 'reopened',
          score: newScore,
          reopen_count: newReopenCount,
        })
        .eq('id', id)
        .select()
        .single();

      if (updateErr) {
        console.error('Failed to reopen issue:', updateErr);
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      // Record audit event in issue_events
      await supabase.from('issue_events').insert({
        issue_id: id,
        actor_id: userId,
        role: 'citizen',
        type: 'reopened',
        note: notes
          ? `Citizen disputed resolution: "${notes}". Reopened with +${boost} priority score boost.`
          : `Citizen disputed resolution. Reopened with +${boost} priority score boost.`,
      });

      // Dispatch Lifecycle Notification: reopened
      try {
        if (issue.reporter_id) {
          await sendNotification({
            userId: issue.reporter_id,
            issueId: id,
            event: 'reopened',
            title: 'Issue Disputed & Reopened (+5 Boost)',
            message: `Citizen reported the issue remains unresolved. Priority boosted by +${boost} to ${newScore}/100 and marked reopened.`,
          });
        }
      } catch (notifErr) {
        console.warn('Failed to dispatch reopen notification:', notifErr);
      }

      return NextResponse.json({
        success: true,
        confirmed: false,
        reopened: true,
        newScore,
        reopenCount: newReopenCount,
        scoreBoost: boost,
        issue: reopenedIssue,
        message: `Issue reopened with +${boost} priority boost. Municipal officers notified.`,
      });
    }
  } catch (err: any) {
    console.error('Confirmation API error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to process confirmation' },
      { status: 500 }
    );
  }
}
