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
    const { fixed, notes, photoUrl, deviceHash } = body;

    if (typeof fixed !== 'boolean') {
      return NextResponse.json(
        { error: 'Field "fixed" (boolean) is required' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 1. Identify Citizen (via auth token, body userId, or device hash)
    let userId: string | null = body.userId || null;
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.substring(7).trim();
      const { data: authData } = await supabase.auth.getUser(token);
      if (authData?.user) {
        userId = authData.user.id;
      }
    }

    const citizenDeviceHash = deviceHash || req.headers.get('x-device-hash') || null;

    if (!userId && !citizenDeviceHash) {
      return NextResponse.json(
        { error: 'Citizen identification required: Please provide an authenticated session or device hash.' },
        { status: 400 }
      );
    }

    // 2. Fetch current issue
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

    // 3. One confirmation/dispute per citizen per issue check
    let duplicateQuery = supabase
      .from('confirmations')
      .select('id, fixed')
      .eq('issue_id', id);

    if (userId && citizenDeviceHash) {
      duplicateQuery = duplicateQuery.or(`user_id.eq.${userId},device_hash.eq.${citizenDeviceHash}`);
    } else if (userId) {
      duplicateQuery = duplicateQuery.eq('user_id', userId);
    } else {
      duplicateQuery = duplicateQuery.eq('device_hash', citizenDeviceHash);
    }

    const { data: existingConfirmations } = await duplicateQuery;
    if (existingConfirmations && existingConfirmations.length > 0) {
      return NextResponse.json(
        {
          error: 'You have already submitted verification feedback for this issue. Duplicate submissions are not permitted.',
          duplicate: true,
        },
        { status: 409 }
      );
    }

    // 4. Record new confirmation entry in confirmations table
    const { error: insertErr } = await supabase.from('confirmations').insert({
      issue_id: id,
      user_id: userId,
      device_hash: citizenDeviceHash,
      fixed,
      photo_url: photoUrl || null,
    });

    if (insertErr) {
      console.error('Failed to insert confirmation:', insertErr);
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    const isReporter =
      (userId && issue.reporter_id === userId) ||
      (citizenDeviceHash && issue.device_hash === citizenDeviceHash);

    if (fixed) {
      // CITIZEN CONFIRMS RESOLUTION ("Yes, it's fixed"):
      // "A 'Yes' confirmation closes the issue only if from the original reporter, or after 7 days without dispute."
      let closed = false;
      if (isReporter) {
        closed = true;
        await supabase
          .from('issues')
          .update({
            status: 'closed',
          })
          .eq('id', id);

        await supabase.from('issue_events').insert({
          issue_id: id,
          actor_id: userId,
          role: 'citizen',
          type: 'closed',
          note: 'Original reporter confirmed satisfactory resolution. Issue officially closed.',
        });
      } else {
        await supabase.from('issue_events').insert({
          issue_id: id,
          actor_id: userId,
          role: 'citizen',
          type: 'confirmed',
          note: notes || 'Citizen confirmed that repairs were completed satisfactorily.',
        });
      }

      // "Award +5 points for confirming a fix (not +10)."
      let pointsAwarded = 0;
      if (userId) {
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
      }

      // Dispatch Lifecycle Notification: confirmed / closed
      try {
        await sendNotification({
          userId: issue.reporter_id,
          issueId: id,
          event: 'confirmed',
          title: closed ? 'Resolution Confirmed & Closed' : 'Citizen Verification Recorded',
          message: closed
            ? 'Original reporter verified the repair. Issue is officially closed!'
            : 'Citizen verified the repair. Thank you for your feedback!',
        });
      } catch (notifErr) {
        console.warn('Failed to dispatch confirm notification:', notifErr);
      }

      return NextResponse.json({
        success: true,
        confirmed: true,
        closed,
        pointsAwarded,
        message: closed
          ? 'Resolution verified by original reporter! Issue officially closed.'
          : 'Thank you for verifying! Resolution confirmed.',
      });
    } else {
      // CITIZEN DISPUTES ("No, still broken"):
      // "Reopen triggers on the original reporter's 'No', OR when at least 2 distinct citizens report 'No'"
      let shouldReopen = false;

      if (isReporter) {
        shouldReopen = true;
      } else {
        // Query distinct citizens who disputed
        const { data: allDisputes } = await supabase
          .from('confirmations')
          .select('user_id, device_hash')
          .eq('issue_id', id)
          .eq('fixed', false);

        const distinctCitizenKeys = new Set(
          (allDisputes || []).map((d) => d.user_id || d.device_hash)
        );

        if (distinctCitizenKeys.size >= 2) {
          shouldReopen = true;
        }
      }

      if (!shouldReopen) {
        // Dispute recorded, but threshold not yet met for non-reporter
        await supabase.from('issue_events').insert({
          issue_id: id,
          actor_id: userId,
          role: 'citizen',
          type: 'dispute_recorded',
          note: notes
            ? `Citizen logged dispute: "${notes}". (1 of 2 required non-reporter disputes before automatic reopening).`
            : 'Citizen logged dispute (1 of 2 required non-reporter disputes before automatic reopening).',
        });

        return NextResponse.json({
          success: true,
          confirmed: false,
          reopened: false,
          message:
            'Dispute recorded. Issue requires either the original reporter or at least 2 distinct citizen disputes to reopen.',
        });
      }

      // REOPEN TRIGGERED:
      // "Award +5 per valid reopen, capped at +10 total reopen boost."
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
        await sendNotification({
          userId: issue.reporter_id,
          issueId: id,
          event: 'reopened',
          title: 'Issue Disputed & Reopened (+5 Boost)',
          message: `Citizen reported the issue remains unresolved. Priority boosted by +${boost} to ${newScore}/100 and marked reopened.`,
        });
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
