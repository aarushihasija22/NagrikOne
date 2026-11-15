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

    // 2. Fallback query
    let { data: issue, error: issueErr } = await supabase
      .from('issues')
      .select('*, issue_media(id, url, kind, created_at), wards(name), departments:assigned_dept(name)')
      .eq('id', id)
      .single();

    if (issueErr || !issue) {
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

    // Fetch timeline events from issue_events (001_schema) or status_history
    let { data: history } = await supabase
      .from('issue_events')
      .select('*')
      .eq('issue_id', id)
      .order('created_at', { ascending: true });

    if (!history || history.length === 0) {
      const legacyHistory = await supabase
        .from('status_history')
        .select('*')
        .eq('issue_id', id)
        .order('created_at', { ascending: true });
      history = legacyHistory.data || [];
    }

    // Fetch confirmations for verified resolved status check
    const { data: confs } = await supabase
      .from('confirmations')
      .select('fixed')
      .eq('issue_id', id)
      .eq('fixed', true);

    const isVerifiedResolved =
      issue.status === 'resolved' &&
      ((confs && confs.length > 0) ||
        (history || []).some((h: any) => h.type === 'closed'));

    const coords = parsePostGISPoint(issue.geog || issue.location) || { lat: 28.4722, lng: 77.0871 };
    const beforePhoto = issue.issue_media?.find((m: any) => m.kind === 'before')?.url || issue.issue_media?.[0]?.url;
    const afterPhoto = issue.issue_media?.find((m: any) => m.kind === 'after')?.url;
    const photoUrl = issue.photo_url || beforePhoto || null;
    const scoreVal = issue.score ?? issue.priority_score ?? 0;

    const formattedIssue = {
      id: issue.id,
      category: issue.category,
      severity_level: issue.severity_user || issue.severity_level || 'moderate',
      status: issue.status,
      verified_resolved: isVerifiedResolved,
      display_status: isVerifiedResolved
        ? 'Verified Resolved'
        : issue.status === 'resolved'
        ? 'Resolved (Pending Citizen Verification)'
        : issue.status,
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
        note: h.note,
        created_at: h.created_at,
      })),
    };

    return NextResponse.json({ success: true, issue: formattedIssue });
  } catch (err: any) {
    console.error('Error fetching issue detail:', err);
    return NextResponse.json({ error: err.message || 'Failed to fetch issue' }, { status: 500 });
  }
}
