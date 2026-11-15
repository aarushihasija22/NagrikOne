import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function run() {
  console.log('--- TEST: OFFLINE REPORT QUEUE & SYNC ENGINE ---\n');

  // Pre-analyze sample images to establish server-side photo hashes and verdicts
  const potholeBytes = fs.readFileSync(path.join(process.cwd(), 'public', 'seed', 'photos', 'pothole.jpg'));
  const potholeBase64 = potholeBytes.toString('base64');
  const potholeRes = await fetch('http://127.0.0.1:3000/api/analyze-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: potholeBase64, mimeType: 'image/jpeg' })
  });
  const potholeAnalysis = await potholeRes.json();

  const notebookBytes = fs.readFileSync(path.join(process.cwd(), 'public', 'test-fixtures', 'notebook.jpg'));
  const notebookBase64 = notebookBytes.toString('base64');
  const notebookRes = await fetch('http://127.0.0.1:3000/api/analyze-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: notebookBase64, mimeType: 'image/jpeg' })
  });
  const notebookAnalysis = await notebookRes.json();

  // Simulated IndexedDB Offline Queue Storage
  const offlineQueue = [];

  function enqueue(payload) {
    const item = {
      id: `offline_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      payload,
      status: 'queued'
    };
    offlineQueue.push(item);
    console.log(`[Offline Queue] Report enqueued: ${item.id}`);
    return item;
  }

  // 1. Citizen is offline: records a valid civic issue report
  console.log('--- Step 1: Queuing Valid Report while Device is Offline ---');
  const validReportPayload = {
    category: 'pothole',
    severityUser: 'dangerous',
    photoHash: potholeAnalysis.photo_hash,
    photoVerdict: 'pass',
    location: {
      lat: 28.4715,
      lng: 77.0865,
      source: 'device',
      photoLat: 28.4715,
      photoLng: 77.0865
    },
    description: 'Offline recorded pothole near market entrance',
    deviceHash: 'device_offline_tester_1'
  };

  const item1 = enqueue(validReportPayload);
  console.log(`Queue size: ${offlineQueue.length}`);

  // 2. Citizen is offline: records an invalid/tampered report (blocked photo)
  console.log('\n--- Step 2: Queuing Invalid/Blocked Photo Report while Device is Offline ---');
  const blockedReportPayload = {
    category: 'pothole',
    severityUser: 'moderate',
    photoHash: notebookAnalysis.photo_hash,
    photoVerdict: 'blocked',
    location: {
      lat: 28.4715,
      lng: 77.0865,
      source: 'device'
    },
    description: 'Notebook or non-civic photo recorded offline',
    deviceHash: 'device_offline_tester_2'
  };

  const item2 = enqueue(blockedReportPayload);
  console.log(`Queue size: ${offlineQueue.length}`);

  // 3. Network connection restored: Sync Worker drains queue and submits to /api/reports/submit
  console.log('\n--- Step 3: Network Restored -> Executing Server Sync & Gate Verification ---');
  let syncedCount = 0;
  let rejectedCount = 0;
  const createdIssueIds = [];

  for (const item of [...offlineQueue]) {
    console.log(`\nAttempting sync for item: ${item.id} (Verdict: ${item.payload.photoVerdict})...`);
    
    const res = await fetch('http://127.0.0.1:3000/api/reports/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item.payload)
    });

    const status = res.status;
    const json = await res.json().catch(() => ({}));

    console.log(`Sync HTTP Status: ${status}`);
    console.log('Sync Response:', JSON.stringify(json));

    if (res.ok && json.success) {
      syncedCount++;
      createdIssueIds.push(json.issue.id);
      console.log(`✅ Item ${item.id} successfully passed photo gate, prioritized by server, and saved in DB (Issue ID: ${json.issue.id}).`);
    } else if (status === 403) {
      rejectedCount++;
      console.log(`🛡️ Item ${item.id} correctly rejected by server-side photo gate: ${json.error}`);
    } else {
      console.error(`❌ Unexpected failure on sync for item ${item.id}`);
    }
  }

  // 4. Verify DB state for synced report
  console.log('\n--- Step 4: Database State Verification ---');
  if (createdIssueIds.length > 0) {
    const { data: dbIssue, error: dbErr } = await supabase
      .from('issues')
      .select('id, category, score, status, photo_verdict')
      .eq('id', createdIssueIds[0])
      .single();

    if (dbErr || !dbIssue) {
      console.error('❌ Failed to verify synced issue in database:', dbErr);
    } else {
      console.log('Verified database record for synced report:', dbIssue);
      console.log('✅ Supabase permanent storage confirmed for synced offline report.');
      // Clean up
      await supabase.from('issues').delete().eq('id', dbIssue.id);
      console.log('Cleaned up test issue:', dbIssue.id);
    }
  }

  console.log(`\nSync Summary: Synced=${syncedCount}, Rejected by Photo Gate=${rejectedCount}`);
  if (syncedCount === 1 && rejectedCount === 1) {
    console.log('✅ OFFLINE QUEUE AND SERVER SYNC TEST PASSED.');
  } else {
    console.error('❌ OFFLINE QUEUE TEST FAILED.');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error in offline test:', err);
  process.exit(1);
});
