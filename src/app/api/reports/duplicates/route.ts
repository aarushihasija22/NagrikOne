import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // metres
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const lat = parseFloat(searchParams.get('lat') || '');
    const lng = parseFloat(searchParams.get('lng') || '');
    const category = searchParams.get('category');

    if (isNaN(lat) || isNaN(lng) || !category) {
      return NextResponse.json(
        { error: 'Valid lat, lng, and category are required' },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 1. Try built-in PostGIS check_duplicates RPC
    const { data: rpcData, error: rpcErr } = await supabase.rpc('check_duplicates', {
      p_lat: lat,
      p_lng: lng,
      p_category: category,
    });

    if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
      const formatted = rpcData.map((d: any) => ({
        issue_id: d.id,
        category: d.category,
        status: d.status,
        priority_score: d.score,
        address: d.address,
        distance_m: Math.round(d.distance_m || d.distance_meters || 0),
        is_firm: (d.distance_m || d.distance_meters || 0) <= 50,
        prompt_type: (d.distance_m || d.distance_meters || 0) <= 50 ? 'firm' : 'soft',
        photo_url: d.photo_url || null,
      }));
      return NextResponse.json({ success: true, duplicates: formatted });
    }

    // 2. Query open issues of the same category
    const { data: issues, error: queryErr } = await supabase
      .from('issues')
      .select('id, category, status, score, score_breakdown, reasoning_key, geog, address, created_at, issue_media(url, kind)')
      .eq('category', category)
      .neq('status', 'resolved')
      .limit(20);

    if (queryErr) {
      console.warn('Fallback duplicate query error:', queryErr.message);
      return NextResponse.json({ success: true, duplicates: [] });
    }

    // Filter within 100m using true Haversine distance
    const candidates = (issues || [])
      .map((iss: any) => {
        const coords = parsePostGISPoint(iss.geog);
        const distance = coords
          ? haversineDistanceMeters(lat, lng, coords.lat, coords.lng)
          : 999;
        const beforePhoto = iss.issue_media?.find((m: any) => m.kind === 'before')?.url || iss.issue_media?.[0]?.url;

        return {
          issue_id: iss.id,
          category: iss.category,
          status: iss.status,
          priority_score: iss.score || 0,
          priority_band: iss.score_breakdown?.band || 'Medium',
          reasons_text: iss.reasoning_key?.reasoningSentence || 'Open issue in this area.',
          address: iss.address,
          photo_url: beforePhoto || null,
          distance_m: distance,
          is_firm: distance <= 50,
          prompt_type: distance <= 50 ? 'firm' : 'soft',
        };
      })
      .filter((iss: any) => iss.distance_m <= 100)
      .sort((a: any, b: any) => a.distance_m - b.distance_m);

    return NextResponse.json({ success: true, duplicates: candidates });
  } catch (err: any) {
    console.error('Error checking duplicates:', err);
    return NextResponse.json({ success: true, duplicates: [] });
  }
}
