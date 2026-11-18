import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { computePriorityScore, CivicCategory, SeverityLevel } from '@/lib/scoring';
import { calculateDistanceMeters } from '@/lib/geotag';
import { getServiceSupabase } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';
import { getStoredPhotoVerdict } from '@/lib/photo-verdict-store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      category,
      severityUser,
      severityAi,
      categoryAi,
      categoryAiConf,
      categoryMatch,
      photoVerdict,
      photoHash,
      photoUrl,
      description,
      location, // { lat, lng, source, photoLat, photoLng }
      address,
      wardId,
      isAnonymous,
      parentIssueId,
      deviceHash
    } = body;

    const hideNamePublicly = Boolean(
      body.hide_name_publicly ??
      body.hideNamePublicly ??
      isAnonymous ??
      body.is_anonymous
    );

    const isTestSimulationAllowed =
      process.env.ALLOW_TEST_SIMULATION === 'true' &&
      Boolean(process.env.TEST_SIMULATION_TOKEN) &&
      req.headers.get('x-test-simulation-token') === process.env.TEST_SIMULATION_TOKEN;

    const simulateNoServiceKey = isTestSimulationAllowed && req.headers.get('x-simulate-no-service-key') === 'true';

    if (simulateNoServiceKey || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Authoritative photo verdict verification error: SUPABASE_SERVICE_ROLE_KEY is missing. Authoritative photo verdict store cannot be accessed.' },
        { status: 500 }
      );
    }

    const supabase = getServiceSupabase();

    // 0. Citizen Identification (Mandatory authenticated session required)
    let userId: string | null = null;
    let authUser: any = null;
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.substring(7).trim();
      const { data: authData } = await supabase.auth.getUser(token);
      if (authData?.user) {
        userId = authData.user.id;
        authUser = authData.user;
      }
    }
    const citizenDeviceHash = deviceHash || req.headers.get('x-device-hash') || null;

    if (!userId) {
      return NextResponse.json(
        { error: 'Authentication required: You must be logged in to submit a civic report.' },
        { status: 401 }
      );
    }

    // 1. Mandatory Photo Hash Verification
    if (!photoHash) {
      return NextResponse.json(
        { error: 'Photo verification failed: Missing photo hash. Photo must be analyzed prior to report intake.' },
        { status: 400 }
      );
    }

    // 2. Server-side Photo Hash Recomputation & Tamper Detection
    // Recompute SHA-256 strictly from raw image bytes received in the request.
    let receivedImageBuffer: Buffer | null = null;
    if (photoUrl && typeof photoUrl === 'string') {
      if (photoUrl.startsWith('data:image/')) {
        const commaIdx = photoUrl.indexOf(';base64,');
        if (commaIdx !== -1) {
          receivedImageBuffer = Buffer.from(photoUrl.substring(commaIdx + 8), 'base64');
        }
      } else if (!photoUrl.startsWith('http://') && !photoUrl.startsWith('https://')) {
        try {
          receivedImageBuffer = Buffer.from(photoUrl, 'base64');
        } catch {}
      }
    }

    let verifiedHash = photoHash;
    if (receivedImageBuffer && receivedImageBuffer.length > 0) {
      const computedHash = crypto.createHash('sha256').update(receivedImageBuffer).digest('hex');
      if (photoHash !== computedHash) {
        return NextResponse.json(
          { error: 'Photo verification mismatch: Provided hash does not match uploaded image bytes.' },
          { status: 403 }
        );
      }
      verifiedHash = computedHash;
    }

    // 3. Lookup Authoritative Verdict from Supabase Store (Fail-Closed)
    // Look up verdict server-side strictly by verifiedHash. Body photoVerdict is untrusted.
    let storedVerdictEntry;
    try {
      storedVerdictEntry = await getStoredPhotoVerdict(verifiedHash);
    } catch (verdictErr: any) {
      console.error('Authoritative photo verdict read failure:', verdictErr);
      return NextResponse.json(
        { error: `Authoritative photo verdict verification error: ${verdictErr.message}` },
        { status: 500 }
      );
    }

    const serverVerdict = storedVerdictEntry?.verdict || null;
    const serverNeedsReview = storedVerdictEntry?.needsReview || false;

    // Reject blocked photos or photos that have not been validated
    if (!serverVerdict || serverVerdict === 'blocked') {
      return NextResponse.json(
        { error: 'Report rejected: Photo has not passed civic issue validation.' },
        { status: 403 }
      );
    }

    if (serverVerdict !== 'pass' && serverVerdict !== 'soft_pass' && serverVerdict !== 'unchecked') {
      return NextResponse.json(
        { error: 'Report rejected: Unrecognized photo verification status.' },
        { status: 403 }
      );
    }

    if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
      return NextResponse.json(
        { error: 'Valid location coordinates are required.' },
        { status: 400 }
      );
    }

    // 2. Photo-vs-Pin Distance Verification (100m rule)
    let locationVerified = true;
    let distanceToPhoto = 0;
    if (location.photoLat && location.photoLng) {
      distanceToPhoto = calculateDistanceMeters(
        location.photoLat,
        location.photoLng,
        location.lat,
        location.lng
      );
      if (distanceToPhoto > 100) {
        locationVerified = false;
      }
    }

    // 3. Sensitive Place & Road Proximity (Gurugram demo coordinates around Sector 29 / DLF Phase 4)
    const nearSchool = location.lat >= 28.468 && location.lat <= 28.475 && location.lng >= 28.480 && location.lng <= 28.490;
    const onArterial = location.lat >= 28.465 && location.lat <= 28.480;

    // 4. Calculate Priority Score
    const scoreResult = computePriorityScore({
      category: category as CivicCategory,
      severityUser: severityUser as SeverityLevel,
      severityAi: severityAi as SeverityLevel | null,
      categoryMatch: categoryMatch || 'unchecked',
      location: {
        nearSchoolOrHospital: nearSchool,
        onArterialRoad: onArterial,
        nearBusStop: false,
        nearMarket: true,
        wardDensityBand: 'high',
        schoolDistanceMeters: nearSchool ? 120 : undefined
      },
      uniqueReporters: 1,
      daysOpen: 0,
      equityAdjustment: 0,
      reopenCount: 0
    });

    const issueId = crypto.randomUUID();

    // 5. Permanent Photo Storage Upload (Supabase Storage: report-photos bucket)
    let permanentPhotoUrl = photoUrl;
    if (photoUrl && photoUrl.startsWith('data:image/')) {
      try {
        const commaIdx = photoUrl.indexOf(';base64,');
        if (commaIdx !== -1) {
          const mimeType = photoUrl.substring(5, commaIdx);
          const base64Data = photoUrl.substring(commaIdx + 8);
          const fileBuffer = Buffer.from(base64Data, 'base64');
          const ext = mimeType.includes('png') ? 'png' : 'jpg';
          const filePath = `reports/${issueId}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from('report-photos')
            .upload(filePath, fileBuffer, {
              contentType: mimeType,
              upsert: true,
            });

          if (!uploadErr) {
            const { data: urlData } = supabase.storage
              .from('report-photos')
              .getPublicUrl(filePath);
            permanentPhotoUrl = urlData.publicUrl;
          } else {
            console.warn('Storage upload warning:', uploadErr.message);
          }
        }
      } catch (uploadEx) {
        console.error('Failed to upload image to storage:', uploadEx);
      }
    }

    // 6. Handle Duplicate Merge vs. New Issue Insertion
    const pointWkt = `SRID=4326;POINT(${location.lng} ${location.lat})`;
    const mappedCategory = category || 'other';

    // Helper to map category to department UUID
    const getDeptId = (cat: string) => {
      if (['pothole', 'footpath', 'road_marking', 'open_manhole'].includes(cat)) {
        return '11111111-1111-1111-1111-111111111111'; // Roads & Infrastructure
      }
      if (['garbage', 'drain_blockage'].includes(cat)) {
        return '22222222-2222-2222-2222-222222222222'; // Sanitation & Drainage
      }
      return '33333333-3333-3333-3333-333333333333'; // Public Utilities
    };

    const targetDeptId = getDeptId(mappedCategory);
    const targetWardId = 'a1111111-1111-1111-1111-111111111111'; // Default to Ward 12 (DLF Phase 4)

    if (parentIssueId) {
      // DUPLICATE MERGE WORKFLOW:
      const { data: parentIssue } = await supabase
        .from('issues')
        .select('*')
        .eq('id', parentIssueId)
        .single();

      if (parentIssue) {
        // Gamification Anti-Abuse: If the same citizen reports the same issue twice, award 0 points and do not bump unique_reporters
        const isRepeatReporter =
          (userId && parentIssue.reporter_id === userId) ||
          (citizenDeviceHash && parentIssue.device_hash === citizenDeviceHash);

        if (isRepeatReporter) {
          return NextResponse.json({
            success: true,
            merged: true,
            repeatReport: true,
            pointsAwarded: 0,
            oldScore: parentIssue.score || 0,
            newScore: parentIssue.score || 0,
            scoreBoost: 0,
            message: 'You have already reported this issue. Duplicate submissions do not award additional karma points.',
            issue: parentIssue,
          });
        }

        const currentReporters = parentIssue.unique_reporters || 1;
        const newReporters = currentReporters + 1;
        const daysOpen = Math.max(0, Math.floor((Date.now() - new Date(parentIssue.created_at).getTime()) / (1000 * 60 * 60 * 24)));

        const mergedScoreResult = computePriorityScore({
          category: (parentIssue.category || category) as CivicCategory,
          severityUser: (parentIssue.severity_user || parentIssue.severity_level || severityUser) as SeverityLevel,
          severityAi: null,
          categoryMatch: 'match',
          location: {
            nearSchoolOrHospital: nearSchool,
            onArterialRoad: onArterial,
            nearBusStop: false,
            nearMarket: true,
            wardDensityBand: 'high',
            schoolDistanceMeters: nearSchool ? 120 : undefined
          },
          uniqueReporters: newReporters,
          daysOpen,
          equityAdjustment: 0,
          reopenCount: parentIssue.reopen_count || 0
        });

        const oldScore = parentIssue.score ?? parentIssue.priority_score ?? 0;
        const newScore = mergedScoreResult.total;

        // Add support photo in issue_media (001_schema)
        try {
          await supabase.from('issue_media').insert({
            issue_id: parentIssueId,
            kind: 'support',
            url: permanentPhotoUrl,
            lat: location.photoLat || location.lat,
            lng: location.photoLng || location.lng
          });
        } catch (mediaErr) {
          console.warn('Failed to insert support issue_media:', mediaErr);
        }

        // Add upvote
        try {
          await supabase.from('upvotes').insert({
            issue_id: parentIssueId,
            device_hash: `merge_${Date.now()}`
          });
        } catch (upErr) {
          console.warn('Failed to record upvote on merge:', upErr);
        }

        // Add child report in issues table linking to parent
        try {
          await supabase.from('issues').insert({
            id: issueId,
            parent_issue_id: parentIssueId,
            reporter_id: userId,
            category: mappedCategory,
            severity_user: severityUser || 'moderate',
            description: description || 'Merged duplicate report',
            geog: pointWkt,
            address: address || parentIssue.address || 'Gurugram, Haryana',
            ward_id: targetWardId,
            status: 'reported',
            score: newScore,
            score_breakdown: mergedScoreResult,
            reasoning_key: { reasoningSentence: mergedScoreResult.reasoningSentence },
            location_source: location?.source || 'manual',
            location_verified: Boolean(locationVerified),
            reopen_count: 0,
            is_anonymous: Boolean(hideNamePublicly),
            photo_hash: verifiedHash,
          });
        } catch (childErr) {
          console.warn('Failed to insert child issue on merge:', childErr);
        }

        // Add child report if legacy table exists
        try {
          await supabase.from('reports').insert({
            issue_id: parentIssueId,
            is_anonymous: Boolean(hideNamePublicly),
            on_behalf: false,
            description: description || 'Merged duplicate report',
            photo_url: permanentPhotoUrl,
            report_location: pointWkt,
            photo_location: location.photoLat && location.photoLng 
              ? `SRID=4326;POINT(${location.photoLng} ${location.photoLat})` 
              : null,
          });
        } catch (repErr) {
          // Reports table may not exist in 001_schema
        }

        // Update parent issue with increased frequency and recomputed score
        const { data: updatedParent, error: updateErr } = await supabase
          .from('issues')
          .update({
            score: newScore,
            score_breakdown: mergedScoreResult,
            reasoning_key: { reasoningSentence: mergedScoreResult.reasoningSentence },
          })
          .eq('id', parentIssueId)
          .select()
          .single();

        if (updateErr) {
          console.error('Failed to update parent issue on merge:', updateErr);
        }

        // Log audit event in issue_events (001_schema)
        try {
          await supabase.from('issue_events').insert({
            issue_id: parentIssueId,
            role: 'system',
            type: 'duplicate_merged',
            note: `Duplicate report merged. Priority score raised from ${oldScore} to ${newScore} (${mergedScoreResult.band}).`,
          });
        } catch (evtErr) {
          console.warn('Failed to log issue_event:', evtErr);
        }

        // Log audit event in legacy status_history if present
        try {
          await supabase.from('status_history').insert({
            issue_id: parentIssueId,
            status: parentIssue.status,
            note: `Duplicate report merged. Priority score raised from ${oldScore} to ${newScore} (${mergedScoreResult.band}).`,
          });
        } catch (auditErr) {
          // status_history may not exist in 001_schema
        }

        // Notify parent issue reporter of signal boost
        try {
          if (parentIssue.reporter_id) {
            await sendNotification({
              userId: parentIssue.reporter_id,
              issueId: parentIssueId,
              event: 'assigned',
              title: 'Issue Supported & Score Boosted',
              message: `Another citizen has supported this report. Priority score boosted from ${oldScore} to ${newScore} (${mergedScoreResult.band}).`,
            });
          }
        } catch {}

        // Award citizen points for supporting report (+2 points)
        let pointsAwarded = 0;
        if (userId) {
          try {
            const { data: prof } = await supabase.from('profiles').select('points').eq('id', userId).single();
            if (prof) {
              await supabase.from('profiles').update({ points: (prof.points || 0) + 2 }).eq('id', userId);
              pointsAwarded = 2;
            }
          } catch {}
        }

        return NextResponse.json({
          success: true,
          merged: true,
          pointsAwarded,
          oldScore,
          newScore,
          scoreBoost: Math.max(0, newScore - oldScore),
          issue: {
            ...updatedParent,
            lat: location.lat,
            lng: location.lng,
            photo_url: permanentPhotoUrl,
            score: newScore,
            priority_score: newScore,
            score_breakdown: mergedScoreResult,
          },
          scoreBreakdown: mergedScoreResult
        });
      }
    }

    // Ensure profile row exists for this authenticated user to satisfy issues_reporter_id_fkey
    const { data: existingProfile, error: profileFetchErr } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', userId)
      .maybeSingle();

    if (profileFetchErr) {
      console.error('[Submit Report] Error verifying profile existence:', profileFetchErr);
      return NextResponse.json(
        { error: `Database error verifying user profile: ${profileFetchErr.message}` },
        { status: 500 }
      );
    }

    if (!existingProfile) {
      // Test support to verify that profile creation failure halts report submission (strictly token-gated)
      if (isTestSimulationAllowed && req.headers.get('x-test-fail-profile-creation') === 'true') {
        return NextResponse.json(
          { error: 'Failed to create user profile: Database error (simulated profile creation failure).' },
          { status: 500 }
        );
      }

      const meta = authUser?.user_metadata || {};
      const isPhoneLogin = meta.is_phone_login || Boolean(meta.phone);
      const phoneVal = meta.phone || null;
      const citizenName =
        meta.display_name ||
        meta.name ||
        (phoneVal ? `Citizen (${phoneVal})` : (authUser?.email?.split('@')[0] || 'Citizen'));
      const emailVal = isPhoneLogin || authUser?.email?.endsWith('.local') ? null : (authUser?.email || null);

      const { data: createdProfile, error: createProfileErr } = await supabase
        .from('profiles')
        .insert({
          id: userId,
          role: 'citizen',
          name: citizenName,
          phone: phoneVal,
          email: emailVal,
        })
        .select('id, role')
        .single();

      if (createProfileErr || !createdProfile) {
        console.error('[Submit Report] Failed to create missing profile for authenticated user:', createProfileErr);
        return NextResponse.json(
          { error: `Failed to create user profile: ${createProfileErr?.message || 'Profile could not be created.'}` },
          { status: 500 }
        );
      }
    }

    // NEW ISSUE CREATION WORKFLOW (001_schema Compliant):
    const { data: insertedIssue, error: issueErr } = await supabase
      .from('issues')
      .insert({
        id: issueId,
        category: mappedCategory,
        severity_user: severityUser || 'moderate',
        severity_ai: severityAi || null,
        category_ai: categoryAi || null,
        category_match: categoryMatch || 'unchecked',
        photo_verdict: serverVerdict || 'unchecked',
        description: description || '',
        geog: pointWkt,
        address: address || 'Gurugram, Haryana',
        ward_id: targetWardId,
        assigned_dept: targetDeptId,
        status: 'reported',
        score: scoreResult.total,
        score_breakdown: scoreResult,
        reasoning_key: { reasoningSentence: scoreResult.reasoningSentence },
        location_source: location.source || 'manual',
        location_verified: Boolean(locationVerified),
        needs_review: serverNeedsReview || serverVerdict === 'unchecked' || serverVerdict === 'soft_pass' || categoryMatch === 'mismatch',
        reopen_count: 0,
        reporter_id: userId,
        device_hash: citizenDeviceHash,
        is_anonymous: Boolean(hideNamePublicly),
      })
      .select()
      .single();

    if (issueErr) {
      console.error('Supabase issue insertion error:', issueErr);
      throw new Error(`Database error: ${issueErr.message}`);
    }

    // Award citizen points for verified reporting (+10 points)
    let pointsAwarded = 0;
    if (userId) {
      try {
        const { data: prof } = await supabase.from('profiles').select('points').eq('id', userId).single();
        if (prof) {
          await supabase.from('profiles').update({ points: (prof.points || 0) + 10 }).eq('id', userId);
          pointsAwarded = 10;
        }
      } catch (ptsErr) {
        console.warn('Failed to award citizen points:', ptsErr);
      }
    }

    // 7. Store Photo in issue_media (001_schema)
    try {
      await supabase.from('issue_media').insert({
        issue_id: issueId,
        kind: 'before',
        url: permanentPhotoUrl,
        lat: location.photoLat || location.lat,
        lng: location.photoLng || location.lng,
      });
    } catch (mediaErr) {
      console.warn('Failed to insert into issue_media:', mediaErr);
    }

    // Also insert into reports if legacy table is present
    try {
      await supabase.from('reports').insert({
        issue_id: issueId,
        is_anonymous: Boolean(hideNamePublicly),
        on_behalf: false,
        description: description || '',
        photo_url: permanentPhotoUrl,
        report_location: pointWkt,
        photo_location: location.photoLat && location.photoLng 
          ? `SRID=4326;POINT(${location.photoLng} ${location.photoLat})` 
          : null,
        ai_suggested_category: categoryAi || null,
        ai_suggested_severity: severityAi || null,
      });
    } catch (repErr) {
      // Ignore if table does not exist
    }

    // 8. Audit Event in issue_events (001_schema)
    try {
      await supabase.from('issue_events').insert({
        issue_id: issueId,
        role: 'citizen',
        type: 'reported',
        note: `Citizen submitted report with AI verdict: ${serverVerdict || 'pass'}. Calculated priority: ${scoreResult.total}/100.`,
      });
    } catch (evtErr) {
      console.warn('Failed to insert audit issue_events:', evtErr);
    }

    // Also insert into status_history if legacy table is present
    try {
      await supabase.from('status_history').insert({
        issue_id: issueId,
        status: 'reported',
        note: `Citizen submitted report with AI verdict: ${serverVerdict || 'pass'}. Calculated priority: ${scoreResult.total}/100.`,
      });
    } catch (auditErr) {
      // Ignore if table does not exist
    }

    // Lifecycle Notification 1: Issue Reported
    try {
      const reporterUserId = body.reporterId || '22222222-2222-2222-2222-222222222222';
      await sendNotification({
        userId: isAnonymous ? null : reporterUserId,
        issueId: issueId,
        event: 'reported',
        title: `Report Logged: ${mappedCategory.replace('_', ' ').toUpperCase()}`,
        message: `Your civic issue has been logged with calculated priority score ${scoreResult.total}/100 (${scoreResult.band}).`,
      });
    } catch (notifErr) {
      console.warn('Failed to dispatch reported notification:', notifErr);
    }

    const clientIssue = {
      ...insertedIssue,
      lat: location.lat,
      lng: location.lng,
      photo_url: permanentPhotoUrl,
      score: scoreResult.total,
      score_breakdown: scoreResult,
      location_verified: locationVerified,
      distance_to_photo: distanceToPhoto,
      needs_review: serverNeedsReview || serverVerdict === 'unchecked' || serverVerdict === 'soft_pass' || categoryMatch === 'mismatch',
    };

    return NextResponse.json({
      success: true,
      issue: clientIssue,
      scoreBreakdown: scoreResult,
      pointsAwarded,
    });
  } catch (err: any) {
    console.error('Error submitting report to Supabase:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to submit report' },
      { status: 500 }
    );
  }
}
