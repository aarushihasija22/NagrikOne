import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceSupabase();

    // 1. Mandatory Citizen Authentication Check
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }
    const token = authHeader.substring(7).trim();
    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !authData?.user) {
      return NextResponse.json(
        { error: 'Invalid or expired session' },
        { status: 401 }
      );
    }
    const userId = authData.user.id;

    // 2. Query user's own resolved issues and merged child issues concurrently
    const [ownRes, mergedRes] = await Promise.all([
      supabase
        .from('issues')
        .select('id')
        .eq('reporter_id', userId)
        .eq('status', 'resolved')
        .is('parent_issue_id', null),
      supabase
        .from('issues')
        .select('parent_issue_id')
        .eq('reporter_id', userId)
        .not('parent_issue_id', 'is', null),
    ]);

    const ownResolvedIds = (ownRes.data || []).map((i: any) => i.id);

    const mergedParentIds = Array.from(
      new Set(
        (mergedRes.data || [])
          .map((c: any) => c.parent_issue_id)
          .filter(Boolean)
      )
    );

    let parentResolvedIds: string[] = [];
    const missingParentIds = mergedParentIds.filter((pid) => !ownResolvedIds.includes(pid));
    if (missingParentIds.length > 0) {
      const { data: parentData } = await supabase
        .from('issues')
        .select('id')
        .in('id', missingParentIds)
        .eq('status', 'resolved');
      parentResolvedIds = (parentData || []).map((i: any) => i.id);
    }

    const allResolvedIds = [...ownResolvedIds, ...parentResolvedIds];

    if (allResolvedIds.length === 0) {
      return NextResponse.json({
        success: true,
        needs_my_confirmation: 0,
      });
    }

    // 3. Check which resolved issues already have confirmation from this user
    const { data: userConfirmations } = await supabase
      .from('confirmations')
      .select('issue_id')
      .in('issue_id', allResolvedIds)
      .eq('user_id', userId);

    const confirmedSet = new Set((userConfirmations || []).map((c: any) => c.issue_id));
    const needsMyConfirmationCount = allResolvedIds.filter((id) => !confirmedSet.has(id)).length;

    return NextResponse.json({
      success: true,
      needs_my_confirmation: needsMyConfirmationCount,
    });
  } catch (err: any) {
    console.error('Error in /api/my-issues/count:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to fetch confirmation count' },
      { status: 500 }
    );
  }
}
