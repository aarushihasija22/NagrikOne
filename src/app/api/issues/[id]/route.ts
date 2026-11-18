import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = getServiceSupabase();

    // 1. Try get_public_issue RPC first
    const { data: rpcData, error: rpcErr } = await supabase.rpc('get_public_issue', {
      p_issue_id: id,
    });

    if (!rpcErr && rpcData) {
      return NextResponse.json({ success: true, issue: rpcData });
    }

    // 2. Query issue details, timeline events, and confirmations concurrently
    const [issueRes, eventsRes, confsRes] = await Promise.all([
      supabase
        .from('issues')
        .select('*, issue_media(id, url, kind, created_at), wards(name), departments:assigned_dept(name), profiles:reporter_id(name)')
        .eq('id', id)
        .single(),
      supabase
        .from('issue_events')
        .select('*')
        .eq('issue_id', id)
        .order('created_at', { ascending: true }),
      supabase
        .from('confirmations')
        .select('fixed, created_at, user_id')
        .eq('issue_id', id),
    ]);

    let issue = issueRes.data;
    if (issueRes.error || !issue) {
      const basicFetch = await supabase
        .from('issues')
        .select('*')
        .eq('id', id)
        .single();
      issue = basicFetch.data;
    }

    if (!issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    // Timeline events fallback if issue_events is empty
    let history = eventsRes.data || [];
    if (history.length === 0) {
      const legacyHistory = await supabase
        .from('status_history')
        .select('*')
        .eq('issue_id', id)
        .order('created_at', { ascending: true });
      history = legacyHistory.data || [];
    }

    const confs = confsRes.data || [];

    const isCitizenConfirmed = (confs || []).some((c: any) => c.fixed === true);
    const isCitizenDisputed = (confs || []).some((c: any) => c.fixed === false);

    const isVerifiedResolved =
      issue.status === 'closed' ||
      (issue.status === 'resolved' &&
        (isCitizenConfirmed || (history || []).some((h: any) => h.type === 'closed')));

    const resolvedEvent = (history || []).find((h: any) => h.type === 'resolved');
    const officerName =
      (issue.assigned_officer as any)?.name ||
      resolvedEvent?.note?.match(/^([^.]+?) verified repairs/)?.[1] ||
      (resolvedEvent ? 'Field Officer (GPS Verified)' : null);

    const confirmationStatus = isVerifiedResolved || isCitizenConfirmed
      ? 'confirmed_fixed'
      : issue.status === 'reopened' || isCitizenDisputed
      ? 'reopened_by_citizen'
      : issue.status === 'resolved'
      ? 'awaiting_confirmation'
      : null;

    const displayStatus = isVerifiedResolved || isCitizenConfirmed
      ? 'Confirmed fixed'
      : issue.status === 'reopened' || isCitizenDisputed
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

    // Check if requester has submitted confirmation
    let userConfirmed = false;
    let userConfirmationFixed: boolean | null = null;
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      try {
        const token = authHeader.substring(7).trim();
        const { data: uData } = await supabase.auth.getUser(token);
        if (uData?.user?.id) {
          const userConf = (confs || []).find((c: any) => c.user_id === uData.user.id);
          if (userConf) {
            userConfirmed = true;
            userConfirmationFixed = userConf.fixed;
          }
        }
      } catch {}
    }

    const coords = parsePostGISPoint(issue.geog || issue.location) || { lat: 28.4722, lng: 77.0871 };
    const beforePhoto = issue.issue_media?.find((m: any) => m.kind === 'before')?.url || issue.issue_media?.[0]?.url;
    const afterPhoto = issue.issue_media?.find((m: any) => m.kind === 'after')?.url;
    const photoUrl = issue.photo_url || beforePhoto || null;
    const scoreVal = issue.score ?? issue.priority_score ?? 0;

    const formattedIssue = {
      id: issue.id,
      category: issue.category,
      severity_level: issue.severity_user || issue.severity_level || 'moderate',
      is_demo: Boolean(issue.is_demo || issue.reasoning_key?.is_demo || issue.description?.startsWith('[DEMO DATA]')),
      status: issue.status,
      verified_resolved: isVerifiedResolved,
      display_status: displayStatus,
      confirmation_status: confirmationStatus,
      resolving_officer_name: officerName,
      user_confirmed: userConfirmed,
      user_confirmation_fixed: userConfirmationFixed,
      description: issue.description,
      address: issue.address || 'Gurugram, Haryana',
      ward_id: issue.ward_id,
      ward_name: issue.wards?.name || 'Ward 12 - DLF Phase 4',
      department_name: issue.departments?.name || 'Roads & Infrastructure',
      priority_score: scoreVal,
      score: scoreVal,
      priority_band: issue.score_breakdown?.band || issue.priority_band || (scoreVal >= 70 ? 'High' : scoreVal >= 40 ? 'Medium' : 'Low'),
      score_breakdown: issue.score_breakdown,
      reasons_text: issue.reasoning_key?.reasoningSentence || issue.reasons_text || 'Calculated priority score based on location and severity.',
      unique_reporters: issue.unique_reporters || 1,
      reopen_count: issue.reopen_count || 0,
      reporter_id: issue.reporter_id || null,
      is_anonymous: Boolean(issue.is_anonymous),
      reporter_name: issue.is_anonymous ? 'Citizen' : (issue.profiles?.name || 'Citizen'),
      created_at: issue.created_at,
      resolved_at: issue.resolved_at,
      lat: coords.lat,
      lng: coords.lng,
      photo_url: photoUrl,
      after_photo_url: afterPhoto || null,
      status_history: (history || []).map((h: any) => ({
        id: h.id,
        issue_id: h.issue_id,
        status: h.type || h.status || 'reported',
        role: h.role || 'system',
        note: h.note,
        created_at: h.created_at,
      })),
    };

    return NextResponse.json(
      { success: true, issue: formattedIssue },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0, must-revalidate',
          'Pragma': 'no-cache',
        },
      }
    );
  } catch (err: any) {
    console.error('Error fetching issue detail:', err);
    return NextResponse.json({ error: err.message || 'Failed to fetch issue' }, { status: 500 });
  }
}
