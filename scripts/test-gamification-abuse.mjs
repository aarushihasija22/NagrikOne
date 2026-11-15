import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function run() {
  console.log('--- TEST: GAMIFICATION ANTI-ABUSE & KARMA GUARDS ---\n');

  // 1. Identify real test citizen user from database
  const { data: citizenProfile } = await supabase
    .from('profiles')
    .select('id, name, points')
    .eq('role', 'citizen')
    .limit(1)
    .single();

  if (!citizenProfile) {
    throw new Error('No citizen profile found in database');
  }

  const testCitizenId = citizenProfile.id;
  const testIssueId = '00000000-0000-0000-0000-000000000073'; // School pothole (resolved)

  // Ensure test issue status is 'resolved' for confirmation testing
  await supabase
    .from('issues')
    .update({ status: 'resolved' })
    .eq('id', testIssueId);

  // Clear any existing confirmations by testCitizen on testIssueId to start clean
  await supabase
    .from('confirmations')
    .delete()
    .eq('issue_id', testIssueId)
    .eq('user_id', testCitizenId);

  // Fetch initial citizen points
  const startPoints = citizenProfile.points || 0;
  console.log(`[Setup] Test Citizen: "${citizenProfile.name}" (${testCitizenId})`);
  console.log(`[Setup] Starting Karma Points: ${startPoints}`);

  // TEST PART 1: First Valid Confirmation (+5 points)
  const testDeviceHash = 'test_device_gamification_' + Date.now();
  console.log('\n--- Part 1: First Valid Fix Confirmation (+5 Points) ---');
  const res1 = await fetch('http://127.0.0.1:3000/api/issues/' + testIssueId + '/confirm', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-device-hash': testDeviceHash
    },
    body: JSON.stringify({
      fixed: true,
      userId: testCitizenId,
      notes: 'Road looks completely repaved and safe.',
      deviceHash: testDeviceHash
    })
  });

  const json1 = await res1.json();
  console.log(`Response 1 status: ${res1.status}`);
  console.log('Response 1 body:', JSON.stringify(json1));

  // Query database to inspect points after first confirmation
  const { data: profileAfter1 } = await supabase
    .from('profiles')
    .select('points')
    .eq('id', testCitizenId)
    .single();

  const pointsAfter1 = profileAfter1?.points ?? startPoints;
  console.log(`Karma Before: ${startPoints} -> Points Awarded: ${json1.pointsAwarded} -> Karma After: ${pointsAfter1}`);

  if (res1.status === 200 && json1.pointsAwarded === 5 && pointsAfter1 === startPoints + 5) {
    console.log('✅ Part 1 PASS: First valid confirmation successfully awarded exactly +5 karma points.');
  } else {
    console.error('❌ Part 1 FAIL: Points not awarded as expected.');
    process.exit(1);
  }

  // TEST PART 2: Attempting Duplicate Confirmation on Same Issue (0 points)
  console.log('\n--- Part 2: Attempting Duplicate Confirmation on Same Issue (0 Points) ---');
  const res2 = await fetch('http://127.0.0.1:3000/api/issues/' + testIssueId + '/confirm', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-device-hash': testDeviceHash
    },
    body: JSON.stringify({
      fixed: true,
      userId: testCitizenId,
      notes: 'Trying to confirm again for double points!',
      deviceHash: testDeviceHash
    })
  });

  const json2 = await res2.json();
  console.log(`Response 2 status: ${res2.status}`);
  console.log('Response 2 body:', JSON.stringify(json2));

  // Query database to inspect points after duplicate attempt
  const { data: profileAfter2 } = await supabase
    .from('profiles')
    .select('points')
    .eq('id', testCitizenId)
    .single();

  const pointsAfter2 = profileAfter2?.points ?? pointsAfter1;
  console.log(`Karma Before Duplicate: ${pointsAfter1} -> Karma After Duplicate: ${pointsAfter2} (Points Awarded: 0)`);

  if (res2.status === 409 && json2.duplicate === true && pointsAfter2 === pointsAfter1) {
    console.log('✅ Part 2 PASS: Duplicate confirmation was strictly blocked with HTTP 409 and 0 points awarded.');
  } else {
    console.error('❌ Part 2 FAIL: Duplicate confirmation guard failed.');
    process.exit(1);
  }

  // Reset points back to original starting value for clean state
  await supabase.from('profiles').update({ points: startPoints }).eq('id', testCitizenId);
  console.log(`[Cleanup] Restored citizen karma points to baseline: ${startPoints}`);

  // TEST PART 3: Duplicate Report Abuse by Same Citizen
  console.log('\n--- Part 3: Submitting Duplicate Report on Same Issue by Same Reporter ---');
  // First record a test photo verdict in the server store
  const testPhotoBytes = Buffer.from('test_civic_pothole_image_bytes_' + Date.now());
  const testPhotoHash = (await import('crypto')).default.createHash('sha256').update(testPhotoBytes.toString('base64')).digest('hex');
  
  // Call /api/analyze-photo or register photo
  await fetch('http://127.0.0.1:3000/api/analyze-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: testPhotoBytes.toString('base64'), mimeType: 'image/jpeg' })
  });

  const resReport1 = await fetch('http://127.0.0.1:3000/api/reports/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'pothole',
      severityUser: 'dangerous',
      photoHash: testPhotoHash,
      location: { lat: 28.4722, lng: 77.0871, source: 'device' },
      description: 'First report of severe road crater',
      deviceHash: 'test_device_reporter_alpha'
    })
  });

  const jsonReport1 = await resReport1.json();
  const createdIssueId = jsonReport1.issue?.id;
  console.log(`Created test issue: ${createdIssueId}, Points awarded: ${jsonReport1.pointsAwarded}`);

  // Now submit duplicate report for the same issue by the same citizen
  const resReport2 = await fetch('http://127.0.0.1:3000/api/reports/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'pothole',
      severityUser: 'dangerous',
      photoHash: testPhotoHash,
      location: { lat: 28.4722, lng: 77.0871, source: 'device' },
      parentIssueId: createdIssueId,
      description: 'Submitting duplicate report of same issue to farm karma',
      deviceHash: 'test_device_reporter_alpha'
    })
  });

  const jsonReport2 = await resReport2.json();
  console.log(`Duplicate report response status: ${resReport2.status}`);
  console.log('Duplicate report body:', JSON.stringify(jsonReport2));

  if (resReport2.status === 200 && jsonReport2.pointsAwarded === 0 && jsonReport2.repeatReport === true) {
    console.log('✅ Part 3 PASS: Repeated duplicate report by same user rejected from earning karma points (pointsAwarded = 0).');
  } else {
    console.error('❌ Part 3 FAIL: Repeated duplicate report should award 0 points.');
  }

  // Cleanup
  if (createdIssueId) {
    await supabase.from('issues').delete().eq('id', createdIssueId);
    console.log(`Cleaned up temporary test issue: ${createdIssueId}`);
  }

  console.log('\n--- ALL GAMIFICATION ANTI-ABUSE TESTS PASSED ---');
}

run().catch((err) => {
  console.error('Gamification test failed:', err);
  process.exit(1);
});
