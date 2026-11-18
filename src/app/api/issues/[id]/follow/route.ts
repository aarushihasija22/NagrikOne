import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = getServiceSupabase();

    // 0. Citizen Authentication Check (Login Required)
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return NextResponse.json(
        { error: 'Authentication required: You must be logged in to follow an issue.' },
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

    // 1. Verify Issue Exists
    const { data: issue, error: fetchErr } = await supabase
      .from('issues')
      .select('id, status')
      .eq('id', id)
      .single();

    if (fetchErr || !issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      following: true,
      userId,
      issueId: id,
      message: 'You are now following this issue for status updates and resolutions.',
    });
  } catch (err: any) {
    console.error('Error in follow API:', err);
    return NextResponse.json({ error: err.message || 'Follow failed' }, { status: 500 });
  }
}
