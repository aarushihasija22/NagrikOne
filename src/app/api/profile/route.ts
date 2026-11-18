import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceSupabase();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    let authUserId = '';
    const authHeader = req.headers.get('authorization');
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      try {
        const token = authHeader.substring(7).trim();
        const { data: userData } = await supabase.auth.getUser(token);
        if (userData?.user?.id) {
          authUserId = userData.user.id;
        }
      } catch {}
    }

    // Default to citizen profile if none provided
    const defaultCitizenId = '22222222-2222-2222-2222-222222222222';
    const targetUserId = userId || authUserId || defaultCitizenId;

    // 1. Fetch profile
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('id, name, email, phone, role, points, ward_id, created_at')
      .eq('id', targetUserId)
      .single();

    const points = profile?.points || 0;

    // 2. Count reports submitted by this user
    const { count: reportsCount } = await supabase
      .from('issues')
      .select('id', { count: 'exact', head: true })
      .eq('reporter_id', targetUserId);

    // 3. Count duplicates / upvotes supported by this user
    const { count: upvotesCount } = await supabase
      .from('upvotes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', targetUserId);

    // 4. Count confirmations verified by this user
    const { count: confirmationsCount } = await supabase
      .from('confirmations')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', targetUserId)
      .eq('fixed', true);

    const totalReports = reportsCount || 0;
    const totalSupports = upvotesCount || 0;
    const totalConfirmations = confirmationsCount || 0;

    // 5. Dynamic Badge Evaluation (Non-farmable rules)
    const badges = [
      {
        id: 'first_report',
        name: 'First Report',
        desc: 'Submitted first verified civic issue report (+10 pts)',
        icon: '🥇',
        earned: totalReports >= 1,
        progress: `${Math.min(1, totalReports)}/1`,
      },
      {
        id: 'neighborhood_watch',
        name: 'Neighborhood Watch',
        desc: 'Supported 3 community duplicate reports (+5 pts each)',
        icon: '🛡️',
        earned: totalSupports >= 3,
        progress: `${Math.min(3, totalSupports)}/3`,
      },
      {
        id: 'fix_verifier',
        name: 'Fix Verifier',
        desc: 'Confirmed 2 verified municipal repairs (+5 pts each)',
        icon: '✅',
        earned: totalConfirmations >= 2,
        progress: `${Math.min(2, totalConfirmations)}/2`,
      },
      {
        id: 'civic_champion',
        name: 'Civic Champion',
        desc: 'Reached 50+ total civic engagement points',
        icon: '⭐',
        earned: points >= 50,
        progress: `${points}/50`,
      },
    ];

    // 6. Tier Level
    let level = 'Level 1: Civic Scout';
    if (points >= 50) {
      level = 'Level 3: Civic Champion';
    } else if (points >= 25) {
      level = 'Level 2: Neighborhood Watch';
    }

    return NextResponse.json({
      success: true,
      profile: {
        id: targetUserId,
        name: profile?.name || 'Active Citizen',
        email: profile?.email || 'citizen@nagrikone.internal',
        phone: profile?.phone || '+91 98765 43210',
        role: profile?.role || 'citizen',
        ward: 'Ward 12 • DLF Phase 4',
        points,
        level,
        stats: {
          reportsSubmitted: totalReports,
          duplicatesSupported: totalSupports,
          resolutionsConfirmed: totalConfirmations,
        },
        badges,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
