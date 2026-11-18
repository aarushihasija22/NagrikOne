import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceSupabase();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const category = searchParams.get('category');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = Math.min(1000, parseInt(searchParams.get('limit') || '100', 10));
    const offset = Math.max(0, (page - 1) * limit);

    let query = supabase
      .from('issues')
      .select('*, issue_media(url, kind), wards(name)', { count: 'exact' })
      .is('parent_issue_id', null)
      .order('score', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }
    if (category && category !== 'all') {
      query = query.eq('category', category);
    }

    const { data: rawIssues, error, count: totalCount } = await query;

    if (error) {
      console.error('Database query error in /api/issues:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const issues = (rawIssues || []).map((issue: any) => {
      const coords = parsePostGISPoint(issue.geog || issue.location) || { lat: 28.4722, lng: 77.0871 };
      const beforePhoto = issue.issue_media?.find((m: any) => m.kind === 'before')?.url || issue.issue_media?.[0]?.url;
      const photoUrl = issue.photo_url || beforePhoto || null;
      const scoreVal = issue.score ?? issue.priority_score ?? 0;

      return {
        id: issue.id,
        category: issue.category,
        severity: issue.severity_user || issue.severity_level || 'moderate',
        description: issue.description,
        address: issue.address || 'Gurugram, Haryana',
        status: issue.status,
        score: scoreVal,
        priority_band: issue.score_breakdown?.band || issue.priority_band || (scoreVal >= 70 ? 'High' : scoreVal >= 40 ? 'Medium' : 'Low'),
        score_breakdown: issue.score_breakdown,
        reasons_text: issue.reasoning_key?.reasoningSentence || issue.reasons_text,
        lat: coords.lat,
        lng: coords.lng,
        photo_url: photoUrl,
        ward_id: issue.ward_id,
        ward_name: issue.wards?.name || `Ward ${issue.ward_id || 12}`,
        assigned_to: issue.assigned_to || null,
        assigned_dept: issue.assigned_dept || null,
        reopen_count: issue.reopen_count || 0,
        unique_reporters: issue.score_breakdown?.frequency ? Math.max(1, Math.round(issue.score_breakdown.frequency / 3)) : 1,
        is_demo: Boolean(issue.is_demo || issue.reasoning_key?.is_demo || issue.description?.startsWith('[DEMO DATA]')),
        created_at: issue.created_at,
        updated_at: issue.updated_at,
        resolved_at: issue.resolved_at,
      };
    });

    return NextResponse.json({
      success: true,
      count: issues.length,
      total: totalCount ?? issues.length,
      page,
      limit,
      issues,
    });
  } catch (err: any) {
    console.error('Issues API handler error:', err);
    return NextResponse.json({ error: err.message || 'Failed to fetch issues' }, { status: 500 });
  }
}
