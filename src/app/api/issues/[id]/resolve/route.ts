import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, parsePostGISPoint } from '@/lib/supabase';
import { verifyStaffAuth } from '@/lib/auth-check';
import { sendNotification } from '@/lib/notifications';

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 1. Independent Staff Role Verification (Officer / Dept Head / Admin)
    const authCheck = await verifyStaffAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const body = await req.json();
    const { photoUrl, photoLocation, resolutionNotes } = body;

    if (!photoUrl) {
      return NextResponse.json(
        { error: 'Officer resolution after-photo is required' },
        { status: 400 }
      );
    }

    // 2. Strict Resolution Photo Location Validation
    // Coordinates MUST come strictly from EXIF GPS or live device GPS. If absent or manual -> REJECT.
    if (
      !photoLocation ||
      typeof photoLocation.lat !== 'number' ||
      typeof photoLocation.lng !== 'number' ||
      !photoLocation.source ||
      !['exif', 'device'].includes(photoLocation.source)
    ) {
      return NextResponse.json(
        {
          error:
            'Resolution photo rejected: Verified on-site coordinates (EXIF GPS or live device GPS) are strictly required. Photos without verified location metadata or manual locations cannot be accepted.',
        },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // 3. Fetch target issue
    const { data: issue, error: fetchErr } = await supabase
      .from('issues')
      .select('id, geog, status, category, reporter_id, assigned_to')
      .eq('id', id)
      .single();

    if (fetchErr || !issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    // Security Check: Officers can only resolve issues assigned to them
    if (authCheck.profile?.role === 'officer') {
      if (!issue.assigned_to || issue.assigned_to !== authCheck.user?.id) {
        return NextResponse.json(
          { error: 'Forbidden: Officers can only resolve issues that are assigned to them.' },
          { status: 403 }
        );
      }
    }

    // 4. Strict 100m Geofence Verification
    const issueCoords = parsePostGISPoint(issue.geog) || { lat: 28.4722, lng: 77.0871 };
    const distance = haversineDistanceMeters(
      issueCoords.lat,
      issueCoords.lng,
      photoLocation.lat,
      photoLocation.lng
    );

    if (distance > 100) {
      return NextResponse.json(
        {
          error: `Resolution photo rejected: Photo was taken ${distance}m away from the issue location (Maximum allowable distance is 100m).`,
          distanceMeters: distance,
        },
        { status: 400 }
      );
    }

    // 5. Upload photo to Supabase Storage: resolution-photos bucket
    let permanentPhotoUrl = photoUrl;
    if (photoUrl && photoUrl.startsWith('data:image/')) {
      try {
        const commaIdx = photoUrl.indexOf(';base64,');
        if (commaIdx !== -1) {
          const mimeType = photoUrl.substring(5, commaIdx);
          const base64Data = photoUrl.substring(commaIdx + 8);
          const fileBuffer = Buffer.from(base64Data, 'base64');
          const ext = mimeType.includes('png') ? 'png' : 'jpg';
          const filePath = `resolutions/${id}_after_${Date.now()}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from('resolution-photos')
            .upload(filePath, fileBuffer, {
              contentType: mimeType,
              upsert: true,
            });

          if (!uploadErr) {
            const { data: urlData } = supabase.storage
              .from('resolution-photos')
              .getPublicUrl(filePath);
            permanentPhotoUrl = urlData.publicUrl;
          } else {
            console.warn('Resolution storage upload error:', uploadErr.message);
          }
        }
      } catch (uploadEx) {
        console.error('Failed to upload resolution image:', uploadEx);
      }
    }

    // 6. Record after-photo in issue_media (real table)
    const { error: mediaErr } = await supabase.from('issue_media').insert({
      issue_id: id,
      kind: 'after',
      url: permanentPhotoUrl,
      lat: photoLocation.lat,
      lng: photoLocation.lng,
      taken_at: new Date().toISOString(),
    });

    if (mediaErr) {
      console.warn('Failed to insert issue_media:', mediaErr.message);
    }

    // 7. Update issue status to resolved
    const nowIso = new Date().toISOString();
    const { data: updatedIssue, error: updateErr } = await supabase
      .from('issues')
      .update({
        status: 'resolved',
        resolved_at: nowIso,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      console.error('Failed to update issue to resolved:', updateErr);
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // 8. Record audit event in issue_events (real table)
    const officerName = authCheck.profile?.name || 'Municipal Officer';
    await supabase.from('issue_events').insert({
      issue_id: id,
      actor_id: authCheck.user?.id || null,
      role: 'officer',
      type: 'resolved',
      note:
        resolutionNotes ||
        `${officerName} verified repairs on-site with after-photo proof (${distance}m proximity, ${photoLocation.source.toUpperCase()} GPS).`,
    });

    // 9. Trigger mock webhook notification
    try {
      const webhookPayload = {
        event: 'issue.resolved',
        issue_id: id,
        category: issue.category,
        resolved_at: nowIso,
        actor: { id: authCheck.user?.id, name: officerName, role: authCheck.profile?.role },
        distance_meters: distance,
        photo_url: permanentPhotoUrl,
      };
      const host = req.headers.get('host') || 'localhost:3000';
      const proto = host.includes('localhost') ? 'http' : 'https';
      const webhookSecret = process.env.WEBHOOK_SECRET || 'nagrikone_webhook_mock_secret';
      fetch(`${proto}://${host}/api/webhooks/mock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret,
        },
        body: JSON.stringify(webhookPayload),
      }).catch(() => {});
    } catch {}

    // Dispatch Lifecycle Notification: resolved
    try {
      await sendNotification({
        userId: issue.reporter_id,
        issueId: id,
        event: 'resolved',
        title: 'Issue Resolved — Citizen Verification Requested',
        message: `Field officer has completed repairs with location-checked photo proof within ${distance}m. Please inspect and confirm if it is fixed!`,
      });
    } catch (notifErr) {
      console.warn('Failed to dispatch resolution notification:', notifErr);
    }

    return NextResponse.json({
      success: true,
      issue: updatedIssue,
      afterPhotoUrl: permanentPhotoUrl,
      distanceMeters: distance,
      verifiedLocation: true,
      locationSource: photoLocation.source,
    });
  } catch (err: any) {
    console.error('Resolution API error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to process resolution' },
      { status: 500 }
    );
  }
}
