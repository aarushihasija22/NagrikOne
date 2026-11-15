// scripts/test-photo-persistence-and-hash-tampering.mjs
// Verifies:
// 1. Photo Verdict Persistence across Next.js Server Restart (backed by Supabase photo_verdicts & disk cache)
// 2. Hash-to-Image Binding & Tamper Detection (rejects mismatched hash/image bytes with HTTP 403)

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const PORT = 3006;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = SERVICE_KEY ? createClient(SUPABASE_URL, SERVICE_KEY) : null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(port, retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/issues?limit=1`);
      if (res.ok) return true;
    } catch {}
    await sleep(600);
  }
  return false;
}

function startServer(port) {
  console.log(`  [Server] Starting Next.js production server on port ${port}...`);
  const proc = spawn(process.execPath, [path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: process.cwd(),
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, PORT: String(port) }
  });
  return proc;
}

async function main() {
  console.log('======================================================================');
  console.log('  TEST 1: PHOTO VERDICT PERSISTENCE ACROSS SERVER RESTART');
  console.log('  TEST 2: HASH-TO-IMAGE BINDING & TAMPER REJECTION (403)');
  console.log('======================================================================\n');

  // Load test images
  const potholePath = path.join(process.cwd(), 'public', 'seed', 'photos', 'pothole.jpg');
  const notebookPath = path.join(process.cwd(), 'public', 'test-fixtures', 'notebook.jpg');

  const potholeBuf = fs.readFileSync(potholePath);
  const notebookBuf = fs.readFileSync(notebookPath);

  const potholeDataUrl = `data:image/jpeg;base64,${potholeBuf.toString('base64')}`;
  const notebookDataUrl = `data:image/jpeg;base64,${notebookBuf.toString('base64')}`;

  let serverProc = startServer(PORT);
  let ready = await waitForServer(PORT);
  if (!ready) {
    if (serverProc) serverProc.kill();
    throw new Error(`Failed to start initial Next.js server on port ${PORT}`);
  }
  console.log('  Initial Next.js server is ACTIVE at', BASE_URL);

  let createdIssueId = null;

  try {
    // -------------------------------------------------------------------------
    // STEP 1: Analyze Pothole Photo on Initial Server
    // -------------------------------------------------------------------------
    console.log('\n--- Step 1: Analyze Pothole Photo on Server 1 ---');
    const analyzeRes = await fetch(`${BASE_URL}/api/analyze-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: potholeDataUrl,
        mimeType: 'image/jpeg'
      })
    });

    const analyzeData = await analyzeRes.json();
    console.log('  Analysis Status:', analyzeRes.status);
    console.log('  Photo Hash:', analyzeData.photo_hash);
    console.log('  Photo Verdict:', analyzeData.photo_verdict);
    console.log('  Category:', analyzeData.category);

    if (analyzeData.photo_verdict !== 'pass') {
      throw new Error(`Expected photo_verdict 'pass', got '${analyzeData.photo_verdict}'`);
    }

    const potholeHash = analyzeData.photo_hash;

    // -------------------------------------------------------------------------
    // STEP 2: Kill Server 1 and Restart Server 2 (Simulate Serverless Cold Start / Restart)
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: Restarting Next.js Server (Simulating Cold Start / Process Termination) ---');
    serverProc.kill('SIGTERM');
    await sleep(2000);
    console.log('  Server 1 terminated.');

    serverProc = startServer(PORT);
    ready = await waitForServer(PORT);
    if (!ready) {
      throw new Error(`Failed to restart Next.js server on port ${PORT}`);
    }
    console.log('  Server 2 (New Process) is ACTIVE at', BASE_URL);

    // -------------------------------------------------------------------------
    // STEP 3: Submit Report on Server 2 using the pre-analyzed Pothole Photo
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: Submit Report on Server 2 (Verifying Verdict Persisted) ---');
    const submitRes = await fetch(`${BASE_URL}/api/reports/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'pothole',
        severityUser: 'moderate',
        photoHash: potholeHash,
        photoUrl: potholeDataUrl,
        location: {
          lat: 28.4715,
          lng: 77.0865,
          source: 'device',
          photoLat: 28.4715,
          photoLng: 77.0865
        },
        description: 'Persistent photo verdict verification report',
        deviceHash: 'test_device_persistent_1'
      })
    });

    const submitData = await submitRes.json();
    console.log('  Submit HTTP Status:', submitRes.status);
    if (submitRes.status === 200 && submitData.issue?.id) {
      createdIssueId = submitData.issue.id;
      console.log('  Created Issue ID:', createdIssueId);
      console.log('  Issue Status:', submitData.issue.status);
      console.log('  Priority Score:', submitData.issue.score);
      console.log('  [PASS] Photo verdict successfully persisted across server restart!');
    } else {
      console.error('  [FAIL] Report submission failed:', submitData);
      throw new Error(`Expected HTTP 200, got ${submitRes.status}`);
    }

    // -------------------------------------------------------------------------
    // STEP 4: Tamper Attack Test: Submit Notebook Image with Pothole Hash
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Tamper Attack Test: Submit Notebook Image with Pothole Verified Hash ---');
    const tamperRes = await fetch(`${BASE_URL}/api/reports/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'pothole',
        severityUser: 'dangerous',
        photoHash: potholeHash, // Legitimate passed hash
        photoUrl: notebookDataUrl, // But malicious/fake notebook image attached!
        location: {
          lat: 28.4715,
          lng: 77.0865,
          source: 'device'
        },
        description: 'Tampered notebook submission attempt',
        deviceHash: 'test_attacker_1'
      })
    });

    const tamperData = await tamperRes.json();
    console.log('  Tamper Submission HTTP Status:', tamperRes.status);
    console.log('  Tamper Rejection Error:', tamperData.error);

    if (tamperRes.status === 403 && tamperData.error?.includes('Photo verification mismatch')) {
      console.log('  [PASS] Server successfully detected hash mismatch and rejected submission with HTTP 403!');
    } else {
      console.error('  [FAIL] Tamper attack was not rejected as expected!');
      throw new Error(`Expected HTTP 403 with mismatch error, got ${tamperRes.status}`);
    }

    // -------------------------------------------------------------------------
    // STEP 5: Tamper Attack Test 2: Submit Notebook Image with Notebook Hash
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Untrusted Verdict Test: Submit Notebook with Notebook Hash ---');
    // First analyze notebook to get its hash and 'blocked' verdict
    const noteAnalyzeRes = await fetch(`${BASE_URL}/api/analyze-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: notebookDataUrl,
        mimeType: 'image/jpeg'
      })
    });
    const noteAnalyzeData = await noteAnalyzeRes.json();
    console.log('  Notebook Analysis Verdict:', noteAnalyzeData.photo_verdict);

    const blockedRes = await fetch(`${BASE_URL}/api/reports/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'pothole',
        severityUser: 'dangerous',
        photoHash: noteAnalyzeData.photo_hash,
        photoVerdict: 'pass', // Client tries to claim it passed
        photoUrl: notebookDataUrl,
        location: {
          lat: 28.4715,
          lng: 77.0865,
          source: 'device'
        },
        description: 'Client claims pass on notebook',
        deviceHash: 'test_attacker_2'
      })
    });

    const blockedData = await blockedRes.json();
    console.log('  Blocked Submission HTTP Status:', blockedRes.status);
    console.log('  Blocked Rejection Error:', blockedData.error);

    if (blockedRes.status === 403 && blockedData.error?.includes('Photo has not passed')) {
      console.log('  [PASS] Server successfully verified stored verdict and rejected non-civic photo with HTTP 403!');
    } else {
      console.error('  [FAIL] Non-civic submission was not rejected as expected!');
      throw new Error(`Expected HTTP 403 with validation error, got ${blockedRes.status}`);
    }

    console.log('\n======================================================================');
    console.log('  ALL TESTS PASSED (100% SUCCESS):');
    console.log('  1. Photo verdict persisted across Next.js server restart.');
    console.log('  2. Hash-to-image binding rejected image substitution with HTTP 403.');
    console.log('  3. Server-side stored verdict rejected spoofed client verdict with HTTP 403.');
    console.log('======================================================================');

  } finally {
    // Cleanup created issue if any
    if (createdIssueId && supabase) {
      console.log(`\nCleaning up test issue ${createdIssueId} from Supabase...`);
      await supabase.from('issue_events').delete().eq('issue_id', createdIssueId);
      await supabase.from('issues').delete().eq('id', createdIssueId);
      console.log('Cleanup complete.');
    }

    if (serverProc) {
      serverProc.kill('SIGTERM');
      console.log('Stopped test server.');
    }
  }
}

main().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
