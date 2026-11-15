import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  try {
    // 1. Enforce CRON_SECRET authorization
    const authHeader = req.headers.get('authorization');
    const cronSecretHeader = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET || 'nagrikone_cron_secret_secure_key';

    const isAuthorized =
      (authHeader && (authHeader === `Bearer ${expectedSecret}` || authHeader === expectedSecret)) ||
      (cronSecretHeader && cronSecretHeader === expectedSecret);

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid CRON_SECRET authorization required to invoke auto-close routine.' },
        { status: 401 }
      );
    }

    const supabase = getServiceSupabase();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    // Query issues in resolved status older than 7 days
    const { data: candidates, error: fetchErr } = await supabase
      .from('issues')
      .select('id, resolved_at, score, reporter_id')
      .eq('status', 'resolved')
      .lte('resolved_at', sevenDaysAgo);

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    const closedIds: string[] = [];

    for (const issue of candidates || []) {
      // Check if any dispute exists in confirmations after resolved_at
      const { data: disputes } = await supabase
        .from('confirmations')
        .select('id')
        .eq('issue_id', issue.id)
        .eq('fixed', false)
        .gte('created_at', issue.resolved_at);

      if (!disputes || disputes.length === 0) {
        // Record audit event for official auto-closure
        await supabase.from('issue_events').insert({
          issue_id: issue.id,
          role: 'system',
          type: 'closed',
          note: 'Issue officially auto-closed: 7 days elapsed in resolved status with zero citizen disputes.',
        });

        closedIds.push(issue.id);

        // Dispatch Lifecycle Notification: auto-closed
        try {
          await sendNotification({
            userId: issue.reporter_id,
            issueId: issue.id,
            event: 'confirmed',
            title: 'Issue Auto-Closed (7-Day Period)',
            message: 'Your reported issue has been officially closed following 7 days without citizen dispute.',
          });
        } catch {}
      }
    }

    return NextResponse.json({
      success: true,
      scannedCount: candidates?.length || 0,
      autoClosedCount: closedIds.length,
      closedIssueIds: closedIds,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
