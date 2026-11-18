import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceSupabase();

    // 1. Mandatory Citizen Authentication Check
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json(
        { error: 'Authentication required: You must be logged in to view your tracked issues.' },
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

    // 2. Fetch User's Own Issues and Merged Child Issues in Parallel
    const [ownRes, mergedRes] = await Promise.all([
      supabase
        .from('issues')
        .select('*, issue_media(id, url, kind, created_at), wards(name), departments:assigned_dept(name)')
        .eq('reporter_id', userId)
        .is('parent_issue_id', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('issues')
        .select('parent_issue_id')
        .eq('reporter_id', userId)
        .not('parent_issue_id', 'is', null),
    ]);

    if (ownRes.error) {
      console.error('Error fetching user own issues:', ownRes.error);
      return NextResponse.json({ error: ownRes.error.message }, { status: 500 });
    }

    const ownIssues = ownRes.data;
    const mergedChildren = mergedRes.data;

    const mergedParentIds = Array.from(
      new Set(
        (mergedChildren || [])
          .map((c: any) => c.parent_issue_id)
          .filter(Boolean)
      )
    );

    let mergedParentIssues: any[] = [];
    const ownIssueIds = new Set((ownIssues || []).map((i: any) => i.id));
    const missingParentIds = mergedParentIds.filter((pid: string) => !ownIssueIds.has(pid));

    if (missingParentIds.length > 0) {
      const { data: parentData } = await supabase
        .from('issues')
        .select('*, issue_media(id, url, kind, created_at), wards(name), departments:assigned_dept(name)')
        .in('id', missingParentIds);
      mergedParentIssues = parentData || [];
    }

    const allIssues = [...(ownIssues || []), ...mergedParentIssues];

    if (allIssues.length === 0) {
      return NextResponse.json({
        success: true,
        issues: [],
        needs_my_confirmation: 0,
        total: 0,
      });
    }

    const issueIds = allIssues.map((i: any) => i.id);

    // 4. Batch Fetch Timeline Events (issue_events) & Confirmations in Parallel
    const [eventsRes, confsRes] = await Promise.all([
      supabase
        .from('issue_events')
        .select('*')
        .in('issue_id', issueIds)
        .order('created_at', { ascending: true }),
      supabase
        .from('confirmations')
        .select('issue_id, fixed, created_at')
        .in('issue_id', issueIds)
        .eq('user_id', userId),
    ]);

    const allEvents = eventsRes.data;
    const userConfirmations = confsRes.data;

    const eventsByIssue: Record<string, any[]> = {};
    for (const ev of allEvents || []) {
      if (!eventsByIssue[ev.issue_id]) eventsByIssue[ev.issue_id] = [];
      eventsByIssue[ev.issue_id].push({
        id: ev.id,
        role: ev.role || 'system',
        type: ev.type || 'status_update',
        note: ev.note || '',
        created_at: ev.created_at,
      });
    }

    const confirmationByIssue: Record<string, any> = {};
    for (const conf of userConfirmations || []) {
      confirmationByIssue[conf.issue_id] = conf;
    }

    // 6. Format Issue Cards
    let needsMyConfirmationCount = 0;
    const now = Date.now();

    const formattedIssues = allIssues.map((issue: any) => {
      const coords = parsePostGISPoint(issue.geog || issue.location) || { lat: 28.4722, lng: 77.0871 };
      const beforePhoto =
        issue.issue_media?.find((m: any) => m.kind === 'before')?.url ||
        issue.issue_media?.[0]?.url ||
        issue.photo_url ||
        null;
      const afterPhoto =
        issue.issue_media?.find((m: any) => m.kind === 'after')?.url || null;

      const scoreVal = issue.score ?? issue.priority_score ?? 0;
      const userConf = confirmationByIssue[issue.id];
      const hasUserConfirmed = Boolean(userConf);
      const isConfirmedClosed = hasUserConfirmed && userConf.fixed === true;
      const isDisputed = hasUserConfirmed && userConf.fixed === false;
      const isClosed = issue.status === 'closed' || isConfirmedClosed;

      const confirmationStatus = isClosed || isConfirmedClosed
        ? 'confirmed_fixed'
        : issue.status === 'reopened' || isDisputed
        ? 'reopened_by_citizen'
        : issue.status === 'resolved'
        ? 'awaiting_confirmation'
        : null;

      const displayStatus = isClosed || isConfirmedClosed
        ? 'Confirmed fixed'
        : issue.status === 'reopened' || isDisputed
        ? 'Reopened by citizen'
        : issue.status === 'resolved'
        ? 'Awaiting citizen confirmation'
        : issue.status === 'in_progress'
        ? 'In Progress'
        : issue.status === 'assigned'
        ? 'Assigned'
        : issue.status === 'verified'
        ? 'Verified'
        : 'Reported';

      // Auto-verify countdown (7-day rule)
      const resolvedAtMs = issue.resolved_at
        ? new Date(issue.resolved_at).getTime()
        : new Date(issue.updated_at || issue.created_at).getTime();
      const autoVerifyDateMs = resolvedAtMs + 7 * 24 * 60 * 60 * 1000;
      const daysLeftToVerify = Math.max(0, Math.ceil((autoVerifyDateMs - now) / (24 * 60 * 60 * 1000)));

      const needsConfirmation = (issue.status === 'resolved' && !hasUserConfirmed);
      if (needsConfirmation) {
        needsMyConfirmationCount++;
      }

      const timeline = eventsByIssue[issue.id] || [];
      if (timeline.length === 0) {
        timeline.push({
          id: `init_${issue.id}`,
          role: 'citizen',
          type: 'reported',
          note: 'Issue reported and registered on the civic ledger.',
          created_at: issue.created_at,
        });
      }

      const resolvedEvent = (timeline || []).find((h: any) => h.type === 'resolved');
      const officerName =
        (issue.assigned_officer as any)?.name ||
        resolvedEvent?.note?.match(/^([^.]+?) verified repairs/)?.[1] ||
        (resolvedEvent ? 'Field Officer (GPS Verified)' : null);

      return {
        id: issue.id,
        category: issue.category,
        severity_level: issue.severity_user || issue.severity_level || 'moderate',
        description: issue.description,
        address: issue.address || 'Gurugram, Haryana',
        ward_id: issue.ward_id,
        ward_name: issue.wards?.name || 'Ward 12',
        department_name: issue.departments?.name || 'Roads & Infrastructure',
        status: isClosed ? 'closed' : issue.status,
        score: scoreVal,
        priority_band: issue.score_breakdown?.band || (scoreVal >= 70 ? 'High' : scoreVal >= 40 ? 'Medium' : 'Low'),
        score_breakdown: issue.score_breakdown,
        reasons_text: issue.reasoning_key?.reasoningSentence || issue.reasons_text,
        reopen_count: issue.reopen_count || 0,
        is_anonymous: Boolean(issue.is_anonymous),
        is_merged_report: mergedParentIds.includes(issue.id) && issue.reporter_id !== userId,
        photo_url: beforePhoto,
        after_photo_url: afterPhoto,
        lat: coords.lat,
        lng: coords.lng,
        created_at: issue.created_at,
        updated_at: issue.updated_at || issue.created_at,
        resolved_at: issue.resolved_at,
        needs_confirmation: needsConfirmation,
        user_confirmed: hasUserConfirmed,
        user_confirmation_fixed: userConf ? userConf.fixed : null,
        days_left_to_verify: daysLeftToVerify,
        display_status: displayStatus,
        confirmation_status: confirmationStatus,
        resolving_officer_name: officerName,
        timeline,
      };
    });

    return NextResponse.json(
      {
        success: true,
        issues: formattedIssues,
        needs_my_confirmation: needsMyConfirmationCount,
        total: formattedIssues.length,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0, must-revalidate',
          'Pragma': 'no-cache',
        },
      }
    );
  } catch (err: any) {
    console.error('Error in /api/my-issues:', err);
    return NextResponse.json({ error: err.message || 'Failed to fetch user issues' }, { status: 500 });
  }
}
