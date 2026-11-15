import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';

export const dynamic = 'force-dynamic';

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export async function GET(req: NextRequest) {
  // 1. Server-side role check
  const auth = await verifyStaffAuth(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const supabase = getServiceSupabase();
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action');

    // Action A: Suggest greedy nearest-neighbor route (~1.5km threshold)
    if (action === 'suggest') {
      const workerId = searchParams.get('worker_id');
      const targetDate = searchParams.get('date') || new Date().toISOString().slice(0, 10);
      const maxStops = parseInt(searchParams.get('max_stops') || '7', 10);

      // Fetch open/active issues
      const { data: rawIssues, error: issuesErr } = await supabase
        .from('issues')
        .select('id, category, severity_user, description, address, geog, status, score, ward_id, wards(name)')
        .in('status', ['reported', 'verified', 'assigned', 'in_progress', 'reopened'])
        .order('score', { ascending: false })
        .limit(30);

      if (issuesErr) throw issuesErr;

      const candidates = (rawIssues || []).map((iss) => {
        const coords = parsePostGISPoint(iss.geog) || { lat: 28.4722, lng: 77.0871 };
        return {
          id: iss.id,
          category: iss.category,
          severity: iss.severity_user || 'moderate',
          description: iss.description,
          address: iss.address || 'Gurugram Municipal Area',
          status: iss.status,
          score: iss.score || 0,
          ward_name:
            (Array.isArray(iss.wards) ? iss.wards[0]?.name : (iss.wards as any)?.name) ||
            'Gurugram',
          lat: coords.lat,
          lng: coords.lng,
        };
      });

      if (candidates.length === 0) {
        return NextResponse.json({
          success: true,
          stops: [],
          totalDistanceMeters: 0,
          message: 'No open civic issues available for work order generation.',
        });
      }

      // Greedy Nearest-Neighbor Route Algorithm
      // 1. Start with the highest-priority open issue
      const unvisited = [...candidates];
      const routeStops: any[] = [];
      let totalDistance = 0;

      let current = unvisited.shift()!;
      routeStops.push({
        ...current,
        seq: 1,
        distanceFromPrevMeters: 0,
      });

      const MAX_DISTANCE_THRESHOLD_METERS = 1800; // ~1.5 - 1.8 km clustering limit

      while (routeStops.length < maxStops && unvisited.length > 0) {
        let bestIndex = -1;
        let bestDistance = Infinity;

        for (let i = 0; i < unvisited.length; i++) {
          const candidate = unvisited[i];
          const dist = haversineDistanceMeters(current.lat, current.lng, candidate.lat, candidate.lng);

          if (dist < bestDistance) {
            bestDistance = dist;
            bestIndex = i;
          }
        }

        // Check if nearest issue is within reasonable clustering radius
        if (bestIndex !== -1 && bestDistance <= MAX_DISTANCE_THRESHOLD_METERS) {
          const nextStop = unvisited.splice(bestIndex, 1)[0];
          totalDistance += bestDistance;
          routeStops.push({
            ...nextStop,
            seq: routeStops.length + 1,
            distanceFromPrevMeters: bestDistance,
          });
          current = nextStop;
        } else {
          // If no more issues within ~1.5km cluster, take the next highest priority if route is small
          if (routeStops.length < 3 && unvisited.length > 0) {
            const nextStop = unvisited.shift()!;
            const dist = haversineDistanceMeters(current.lat, current.lng, nextStop.lat, nextStop.lng);
            totalDistance += dist;
            routeStops.push({
              ...nextStop,
              seq: routeStops.length + 1,
              distanceFromPrevMeters: dist,
            });
            current = nextStop;
          } else {
            break;
          }
        }
      }

      return NextResponse.json({
        success: true,
        worker_id: workerId,
        date: targetDate,
        stops: routeStops,
        totalStops: routeStops.length,
        totalDistanceMeters: totalDistance,
        totalDistanceKm: (totalDistance / 1000).toFixed(2),
      });
    }

    // Action B: List existing work orders
    const { data: orders, error: ordersErr } = await supabase
      .from('work_orders')
      .select('*, profiles:worker_id(id, name, role), work_order_stops(*, issues(*, wards(name)))')
      .order('created_at', { ascending: false })
      .limit(20);

    if (ordersErr) throw ordersErr;

    return NextResponse.json({ success: true, workOrders: orders || [] });
  } catch (err: any) {
    console.error('Work orders GET error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  // 1. Server-side role check
  const auth = await verifyStaffAuth(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const supabase = getServiceSupabase();
    const body = await req.json();
    const { worker_id, date, stops } = body;

    if (!worker_id || !date || !Array.isArray(stops) || stops.length === 0) {
      return NextResponse.json(
        { error: 'Fields worker_id, date, and stops (non-empty array) are required.' },
        { status: 400 }
      );
    }

    // 1. Create work order in public.work_orders
    const { data: newOrder, error: orderErr } = await supabase
      .from('work_orders')
      .insert({
        worker_id,
        date,
        status: 'pending',
      })
      .select()
      .single();

    if (orderErr) throw orderErr;

    // 2. Insert sequenced stops in public.work_order_stops
    const stopRows = stops.map((st: any, idx: number) => ({
      order_id: newOrder.id,
      issue_id: st.id || st.issue_id,
      seq: idx + 1,
      completed: false,
    }));

    const { error: stopsErr } = await supabase.from('work_order_stops').insert(stopRows);
    if (stopsErr) throw stopsErr;

    // 3. Update issues status to 'assigned' and assign to worker
    const issueIds = stops.map((st: any) => st.id || st.issue_id);
    await supabase
      .from('issues')
      .update({
        status: 'assigned',
        assigned_to: worker_id,
      })
      .in('id', issueIds);

    // 4. Log timeline audit events for each issue
    const eventRows = issueIds.map((issId: string) => ({
      issue_id: issId,
      actor_id: auth.user?.id || null,
      role: auth.profile?.role || 'officer',
      type: 'assigned',
      note: `Added to route-optimized Work Order #${newOrder.id.slice(0, 8)} scheduled for ${date}.`,
    }));

    await supabase.from('issue_events').insert(eventRows);

    return NextResponse.json({
      success: true,
      workOrder: newOrder,
      stopsCount: stopRows.length,
      message: `Work Order created successfully with ${stopRows.length} optimized route stops.`,
    });
  } catch (err: any) {
    console.error('Work orders POST error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
