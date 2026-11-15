import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function run() {
  console.log('======================================================================');
  console.log('  TEST: REOPEN BOOST (+5 PER REOPEN, MAX +10 TOTAL)');
  console.log('======================================================================\n');

  const testIssueId = crypto.randomUUID();
  const reporterDeviceHash = 'test_reopen_reporter_' + Date.now();

  // Create isolated test issue in 'resolved' status with baseline score 50
  const { data: createdIssue, error: createErr } = await supabase
    .from('issues')
    .insert({
      id: testIssueId,
      category: 'pothole',
      severity_user: 'moderate',
      geog: 'SRID=4326;POINT(77.0871 28.4722)',
      address: 'DLF Phase 4, Gurugram',
      status: 'resolved',
      score: 50,
      reopen_count: 0,
      device_hash: reporterDeviceHash
    })
    .select()
    .single();

  if (createErr || !createdIssue) {
    throw new Error('Failed to create test issue: ' + createErr?.message);
  }
  console.log(`[Setup] Created test issue: ${testIssueId} (Initial score: 50, reopen_count: 0)`);

  // --- REOPEN 1: First dispute by original reporter (+5 boost) ---
  console.log('\n--- Cycle 1: First Dispute (Reopen #1) ---');
  const res1 = await fetch(`http://127.0.0.1:3000/api/issues/${testIssueId}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fixed: false,
      notes: 'Road was not patched properly, still cracking.',
      deviceHash: reporterDeviceHash
    })
  });

  const data1 = await res1.json();
  console.log(`Response Status: ${res1.status}`);
  console.log(`Reopened: ${data1.reopened}, Score Boost: +${data1.scoreBoost}, New Score: ${data1.newScore}, Reopen Count: ${data1.reopenCount}`);

  if (res1.status === 200 && data1.reopened && data1.scoreBoost === 5 && data1.newScore === 55 && data1.reopenCount === 1) {
    console.log('✅ Cycle 1 PASS: First dispute awarded exactly +5 boost (50 -> 55).');
  } else {
    console.error('❌ Cycle 1 FAIL');
    process.exit(1);
  }

  // Officer marks resolved again
  await supabase.from('issues').update({ status: 'resolved' }).eq('id', testIssueId);
  // Remove confirmation entry so reporter can re-evaluate cycle 2
  await supabase.from('confirmations').delete().eq('issue_id', testIssueId);

  // --- REOPEN 2: Second dispute (+5 boost, max +10 reached) ---
  console.log('\n--- Cycle 2: Second Dispute (Reopen #2) ---');
  const res2 = await fetch(`http://127.0.0.1:3000/api/issues/${testIssueId}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fixed: false,
      notes: 'Second repair washed away in the rain.',
      deviceHash: reporterDeviceHash
    })
  });

  const data2 = await res2.json();
  console.log(`Response Status: ${res2.status}`);
  console.log(`Reopened: ${data2.reopened}, Score Boost: +${data2.scoreBoost}, New Score: ${data2.newScore}, Reopen Count: ${data2.reopenCount}`);

  if (res2.status === 200 && data2.reopened && data2.scoreBoost === 5 && data2.newScore === 60 && data2.reopenCount === 2) {
    console.log('✅ Cycle 2 PASS: Second dispute awarded exactly +5 boost (55 -> 60, total cumulative boost: +10).');
  } else {
    console.error('❌ Cycle 2 FAIL');
    process.exit(1);
  }

  // Officer marks resolved again
  await supabase.from('issues').update({ status: 'resolved' }).eq('id', testIssueId);
  await supabase.from('confirmations').delete().eq('issue_id', testIssueId);

  // --- REOPEN 3: Third dispute (0 boost, capped at +10 max) ---
  console.log('\n--- Cycle 3: Third Dispute (Reopen #3 - Cap Verification) ---');
  const res3 = await fetch(`http://127.0.0.1:3000/api/issues/${testIssueId}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fixed: false,
      notes: 'Third dispute, testing cap.',
      deviceHash: reporterDeviceHash
    })
  });

  const data3 = await res3.json();
  console.log(`Response Status: ${res3.status}`);
  console.log(`Reopened: ${data3.reopened}, Score Boost: +${data3.scoreBoost}, New Score: ${data3.newScore}, Reopen Count: ${data3.reopenCount}`);

  if (res3.status === 200 && data3.reopened && data3.scoreBoost === 0 && data3.newScore === 60 && data3.reopenCount === 3) {
    console.log('✅ Cycle 3 PASS: Third dispute capped at +0 additional boost (score stayed at 60, max +10 total respected).');
  } else {
    console.error('❌ Cycle 3 FAIL: Cap was not respected.');
    process.exit(1);
  }

  // Cleanup test issue
  await supabase.from('issues').delete().eq('id', testIssueId);
  console.log(`\n[Cleanup] Cleaned up test issue: ${testIssueId}`);

  console.log('\n======================================================================');
  console.log('REOPEN BOOST VERIFICATION PASSED: +5 per reopen, max +10 total! ✅');
  console.log('======================================================================');
}

run().catch((err) => {
  console.error('Reopen test failed:', err);
  process.exit(1);
});
