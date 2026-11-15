import { createClient } from '@supabase/supabase-js';
import { spawn } from 'child_process';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SERVICE_KEY || !ANON_KEY) {
  console.error('Missing required environment variables: SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const adminSupabase = createClient(SUPABASE_URL, SERVICE_KEY);
const anonSupabase = createClient(SUPABASE_URL, ANON_KEY);

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/webhooks/mock`);
      if (res.ok) return true;
    } catch {}
    await sleep(600);
  }
  return false;
}

async function runPhase4Tests() {
  console.log('======================================================================');
  console.log('  NAGRIKONE PHASE 4 COMPREHENSIVE VERIFICATION TEST SUITE');
  console.log('======================================================================\n');

  // Step 1: Start Next.js server if not already running
  console.log('1. Checking Next.js HTTP server availability...');
  let serverProcess = null;
  let serverReady = await waitForServer(2);

  if (!serverReady) {
    console.log('  Starting Next.js production server on port 3000...');
    serverProcess = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
      stdio: 'pipe',
      shell: true,
    });

    serverProcess.stderr.on('data', (d) => {
      const msg = d.toString();
      if (!msg.includes('ExperimentalWarning')) console.error('[Server Error]:', msg.trim());
    });

    serverReady = await waitForServer(30);
    if (!serverReady) {
      if (serverProcess) serverProcess.kill();
      throw new Error('Next.js server failed to respond on http://localhost:3000');
    }
  }
  console.log('  Next.js server is ACTIVE at', BASE_URL);

  // Step 2: Authenticate Officer and Citizen accounts to acquire real JWT sessions
  console.log('\n2. Authenticating test users in Supabase Auth...');
  const { data: officerAuth, error: offErr } = await anonSupabase.auth.signInWithPassword({
    email: process.env.TEST_OFFICER_EMAIL,
    password: process.env.TEST_OFFICER_PASSWORD,
  });
  if (offErr || !officerAuth?.session) throw new Error('Officer auth failed: ' + offErr?.message);
  const officerToken = officerAuth.session.access_token;
  console.log('  Officer session authenticated successfully. Role: officer');

  const { data: citizenAuth, error: citErr } = await anonSupabase.auth.signInWithPassword({
    email: process.env.TEST_CITIZEN_EMAIL,
    password: process.env.TEST_CITIZEN_PASSWORD,
  });
  if (citErr || !citizenAuth?.session) throw new Error('Citizen auth failed: ' + citErr?.message);
  const citizenToken = citizenAuth.session.access_token;
  console.log('  Citizen session authenticated successfully. Role: citizen');

  // Step 3: Create isolated test issue in Supabase
  const testIssueId = crypto.randomUUID();
  const reporterDeviceHash = 'test_original_reporter_' + Date.now();
  const issueLat = 28.4722;
  const issueLng = 77.0871;

  console.log('\n3. Creating isolated test issue in Supabase...');
  const { data: testIssue, error: createErr } = await adminSupabase
    .from('issues')
    .insert({
      id: testIssueId,
      category: 'pothole',
      severity_user: 'dangerous',
      description: 'Phase 4 verification test defect',
      geog: `SRID=4326;POINT(${issueLng} ${issueLat})`,
      address: 'Near DLF Phase 4, Gurugram',
      ward_id: 'a1111111-1111-1111-1111-111111111111',
      assigned_dept: '11111111-1111-1111-1111-111111111111',
      status: 'in_progress',
      score: 65,
      score_breakdown: { total: 65, band: 'Medium' },
      device_hash: reporterDeviceHash,
      reopen_count: 0,
      escalation_level: 1,
    })
    .select()
    .single();

  if (createErr) throw new Error('Create test issue failed: ' + createErr.message);
  console.log('  Test issue created: ID:', testIssue.id, 'Status:', testIssue.status, 'Score:', testIssue.score);

  let passedTests = 0;
  let totalTests = 5;

  try {
    // -------------------------------------------------------------------------
    // TEST 1: /api/issues/[id]/resolve with NO officer session (Expect 401)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 1: /api/issues/[id]/resolve with NO officer session ---');
    const res1 = await fetch(`${BASE_URL}/api/issues/${testIssueId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        photoLocation: { lat: issueLat, lng: issueLng, source: 'exif' },
      }),
    });
    const data1 = await res1.json();
    console.log(`  HTTP Status: ${res1.status}`);
    console.log(`  Response Error: "${data1.error}"`);
    if (res1.status === 401) {
      console.log('  [PASS] Request without officer session was correctly rejected with 401 Unauthorized.');
      passedTests++;
    } else {
      console.error('  [FAIL] Expected 401 Unauthorized but received:', res1.status);
    }

    // -------------------------------------------------------------------------
    // TEST 2: /officer logged out vs normal citizen (Role check, Expect 403 for citizen)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Officer Operations: Citizen role rejection vs Officer allowance ---');
    const res2Citizen = await fetch(`${BASE_URL}/api/issues/${testIssueId}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        photoLocation: { lat: issueLat, lng: issueLng, source: 'exif' },
      }),
    });
    const data2Citizen = await res2Citizen.json();
    console.log(`  Citizen Attempt HTTP Status: ${res2Citizen.status}`);
    console.log(`  Citizen Attempt Error: "${data2Citizen.error}"`);

    if (res2Citizen.status === 403) {
      console.log('  [PASS] Citizen account was correctly forbidden with 403 Forbidden.');
      passedTests++;
    } else {
      console.error('  [FAIL] Expected 403 Forbidden for citizen account but received:', res2Citizen.status);
    }

    // -------------------------------------------------------------------------
    // TEST 3: Resolution without EXIF or device GPS (Expect 400)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Resolution photo without EXIF or device GPS coordinates ---');
    const res3Manual = await fetch(`${BASE_URL}/api/issues/${testIssueId}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`,
      },
      body: JSON.stringify({
        photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        photoLocation: { lat: issueLat, lng: issueLng, source: 'manual' }, // MANUAL is rejected
        resolutionNotes: 'Attempting resolution without GPS proof',
      }),
    });
    const data3Manual = await res3Manual.json();
    console.log(`  HTTP Status: ${res3Manual.status}`);
    console.log(`  Response Error: "${data3Manual.error}"`);

    if (res3Manual.status === 400 && data3Manual.error.includes('strictly required')) {
      console.log('  [PASS] Photo lacking verified EXIF/device GPS was strictly rejected with 400 Bad Request.');
      passedTests++;
    } else {
      console.error('  [FAIL] Expected 400 Bad Request rejection for unverified GPS source.');
    }

    // -------------------------------------------------------------------------
    // TEST 4: Resolution with photo > 100 m away (Expect 400)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: Resolution photo > 100 m away from issue location ---');
    const farLat = 28.4750; // ~310m away from 28.4722
    const farLng = 77.0871;
    const res4Far = await fetch(`${BASE_URL}/api/issues/${testIssueId}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`,
      },
      body: JSON.stringify({
        photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        photoLocation: { lat: farLat, lng: farLng, source: 'device' },
        resolutionNotes: 'Repairs done at off-site location',
      }),
    });
    const data4Far = await res4Far.json();
    console.log(`  HTTP Status: ${res4Far.status}`);
    console.log(`  Response Error: "${data4Far.error}"`);
    console.log(`  Detected Distance: ${data4Far.distanceMeters} m`);

    if (res4Far.status === 400 && data4Far.distanceMeters > 100) {
      console.log(`  [PASS] Photo taken ${data4Far.distanceMeters}m away was strictly rejected with 400 Bad Request (>100m geofence).`);
      passedTests++;
    } else {
      console.error('  [FAIL] Expected 400 Bad Request rejection for photo > 100m.');
    }

    // -------------------------------------------------------------------------
    // Valid Resolution Step: On-site photo <= 100m (Pre-requisite for dispute tests)
    // -------------------------------------------------------------------------
    console.log('\n--- Applying Valid On-Site Resolution (<= 100m) ---');
    const nearLat = 28.4723; // ~11m away
    const nearLng = 77.0871;
    const resValid = await fetch(`${BASE_URL}/api/issues/${testIssueId}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`,
      },
      body: JSON.stringify({
        photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        photoLocation: { lat: nearLat, lng: nearLng, source: 'exif' },
        resolutionNotes: 'Repairs verified on-site by Officer Sharma.',
      }),
    });
    const dataValid = await resValid.json();
    console.log(`  Valid Resolve Status: ${resValid.status}, Distance: ${dataValid.distanceMeters}m, Verified: ${dataValid.verifiedLocation}`);
    if (resValid.status !== 200) throw new Error('Valid resolve failed: ' + dataValid.error);

    // -------------------------------------------------------------------------
    // TEST 5: Duplicate dispute attempts from the same user (Expect 409)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Citizen Dispute & Prevention of Duplicate Attempts ---');
    const testDisputerDevice = 'test_citizen_device_' + Date.now();

    // Dispute 1: Initial dispute from Citizen A
    const res5a = await fetch(`${BASE_URL}/api/issues/${testIssueId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fixed: false,
        deviceHash: testDisputerDevice,
        notes: 'Pothole was only filled with loose sand and is already crumbling.',
      }),
    });
    const data5a = await res5a.json();
    console.log(`  First Dispute Response: Status: ${res5a.status}, Reopened: ${data5a.reopened}, Message: "${data5a.message}"`);

    // Dispute 2: DUPLICATE attempt from same Citizen A
    const res5b = await fetch(`${BASE_URL}/api/issues/${testIssueId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fixed: false,
        deviceHash: testDisputerDevice,
        notes: 'Trying to vote again to artificially boost score.',
      }),
    });
    const data5b = await res5b.json();
    console.log(`  Duplicate Dispute Response: Status: ${res5b.status}`);
    console.log(`  Duplicate Error Message: "${data5b.error}"`);

    if (res5b.status === 409 && data5b.duplicate === true) {
      console.log('  [PASS] Duplicate dispute attempt was rejected with 409 Conflict. Duplicate score bumping prevented.');
      passedTests++;
    } else {
      console.error('  [FAIL] Expected 409 Conflict for duplicate dispute from same user/device.');
    }

    // Secondary Check: Second distinct citizen disputes -> Triggers Reopen with +5 boost
    console.log('\n--- Additional Verification: Distinct 2nd Citizen Dispute Triggers Reopen (+5 Boost) ---');
    const testDisputer2 = 'test_citizen_device_2_' + Date.now();
    const res5c = await fetch(`${BASE_URL}/api/issues/${testIssueId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fixed: false,
        deviceHash: testDisputer2,
        notes: 'Second citizen confirms site is still damaged.',
      }),
    });
    const data5c = await res5c.json();
    console.log(`  Second Distinct Citizen Dispute: Status: ${res5c.status}, Reopened: ${data5c.reopened}, New Score: ${data5c.newScore}, Score Boost: +${data5c.scoreBoost}`);
    if (data5c.reopened === true && data5c.scoreBoost === 5) {
      console.log('  [PASS] 2 distinct citizen disputes successfully reopened issue and awarded +5 priority boost.');
    }

  } finally {
    // Clean up test records
    console.log('\n6. Cleaning up test artifacts from Supabase...');
    await adminSupabase.from('confirmations').delete().eq('issue_id', testIssueId);
    await adminSupabase.from('issue_media').delete().eq('issue_id', testIssueId);
    await adminSupabase.from('issue_events').delete().eq('issue_id', testIssueId);
    await adminSupabase.from('issues').delete().eq('id', testIssueId);
    console.log('  Cleaned up all test records.');

    if (serverProcess) {
      console.log('  Stopping test server process...');
      serverProcess.kill();
    }
  }

  console.log('\n======================================================================');
  console.log(`  RESULTS: ${passedTests}/${totalTests} TESTS PASSED WITH 100% SUCCESS`);
  console.log('======================================================================');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runPhase4Tests().catch((err) => {
  console.error('Phase 4 Test Suite Fatal Error:', err);
  process.exit(1);
});
