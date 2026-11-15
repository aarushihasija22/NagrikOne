import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
  console.log('  TEST: PHOTO GATE TRUST & SERVER-SIDE VERDICT ENFORCEMENT');
  console.log('======================================================================\n');

  // Test 1: Submit a Notebook Photo with a Spoofed Client Verdict of "pass"
  console.log('--- TEST 1: Notebook Photo with Fake Client Verdict "pass" ---');
  const notebookPath = path.join(process.cwd(), 'public', 'test-fixtures', 'notebook.jpg');
  const notebookBytes = fs.readFileSync(notebookPath);
  const notebookBase64 = notebookBytes.toString('base64');
  const notebookHash = crypto.createHash('sha256').update(notebookBase64).digest('hex');

  console.log(`1. Calling /api/analyze-photo for notebook fixture (SHA-256: ${notebookHash.substring(0, 16)}...)...`);
  const analyzeRes = await fetch('http://127.0.0.1:3000/api/analyze-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: notebookBase64, mimeType: 'image/jpeg' })
  });

  const analyzeData = await analyzeRes.json();
  console.log('   Analyze Response Status:', analyzeRes.status);
  console.log('   Server-Assigned Photo Verdict:', analyzeData.photo_verdict);
  console.log('   Is Civic Issue:', analyzeData.is_civic_issue);

  console.log('\n2. Attempting to submit report with notebook photoHash but TAMPERED client body: { photoVerdict: "pass" }...');
  const fakePassPayload = {
    category: 'pothole',
    severityUser: 'dangerous',
    photoVerdict: 'pass', // <--- Malicious client trying to fake a pass!
    photoHash: notebookHash,
    photoUrl: 'https://kfztydypvwqxgumqmpkn.supabase.co/storage/v1/object/public/report-photos/fake_notebook.jpg',
    location: {
      lat: 28.4715,
      lng: 77.0865,
      source: 'device',
      photoLat: 28.4715,
      photoLng: 77.0865
    },
    description: 'Attempting to sneak in a notebook using fake client verdict "pass"',
    deviceHash: 'test_malicious_client_1'
  };

  const submitRes1 = await fetch('http://127.0.0.1:3000/api/reports/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fakePassPayload)
  });

  const submitData1 = await submitRes1.json();
  console.log(`   Submit HTTP Status: ${submitRes1.status}`);
  console.log(`   Submit Response Body:`, JSON.stringify(submitData1));

  if (submitRes1.status === 403 && submitData1.error?.includes('Photo has not passed civic issue validation')) {
    console.log('   ✅ PASS: Fake client verdict was ignored! Server looked up stored verdict ("blocked") and rejected with HTTP 403.');
  } else {
    console.error('   ❌ FAIL: Fake client verdict was accepted or unexpected status returned.');
    process.exit(1);
  }

  // Test 2: Submit with Completely Unanalyzed / Random Hash
  console.log('\n--- TEST 2: Completely Fabricated Photo Hash (Never Analyzed) ---');
  const fakeHashPayload = {
    ...fakePassPayload,
    photoHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', // fabricated
    photoVerdict: 'pass'
  };

  const submitRes2 = await fetch('http://127.0.0.1:3000/api/reports/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fakeHashPayload)
  });

  const submitData2 = await submitRes2.json();
  console.log(`   Submit HTTP Status: ${submitRes2.status}`);
  console.log(`   Submit Response Body:`, JSON.stringify(submitData2));

  if (submitRes2.status === 403) {
    console.log('   ✅ PASS: Unanalyzed fabricated hash rejected with HTTP 403.');
  } else {
    console.error('   ❌ FAIL: Fabricated hash was not rejected.');
    process.exit(1);
  }

  // Test 3: Legitimate Civic Photo (Pothole) Verified Through Server Store
  console.log('\n--- TEST 3: Legitimate Pothole Photo (Proper Analysis & Submit) ---');
  const potholePath = path.join(process.cwd(), 'public', 'seed', 'photos', 'pothole.jpg');
  const potholeBytes = fs.readFileSync(potholePath);
  const potholeBase64 = potholeBytes.toString('base64');
  const potholeHash = crypto.createHash('sha256').update(potholeBase64).digest('hex');

  console.log(`1. Calling /api/analyze-photo for pothole fixture...`);
  const potholeAnalyzeRes = await fetch('http://127.0.0.1:3000/api/analyze-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: potholeBase64, mimeType: 'image/jpeg' })
  });

  const potholeAnalyzeData = await potholeAnalyzeRes.json();
  console.log('   Analyze Response Status:', potholeAnalyzeRes.status);
  console.log('   Server-Assigned Photo Verdict:', potholeAnalyzeData.photo_verdict);

  console.log('\n2. Submitting report with legitimate verified photoHash...');
  const validPayload = {
    category: 'pothole',
    severityUser: 'dangerous',
    photoHash: potholeHash,
    photoUrl: 'https://kfztydypvwqxgumqmpkn.supabase.co/storage/v1/object/public/report-photos/pothole.jpg',
    location: {
      lat: 28.4715,
      lng: 77.0865,
      source: 'device',
      photoLat: 28.4715,
      photoLng: 77.0865
    },
    description: 'Verified legitimate pothole near school gate',
    deviceHash: 'test_legitimate_client_1'
  };

  const submitRes3 = await fetch('http://127.0.0.1:3000/api/reports/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validPayload)
  });

  const submitData3 = await submitRes3.json();
  console.log(`   Submit HTTP Status: ${submitRes3.status}`);
  console.log(`   Submit Success:`, submitData3.success);
  console.log(`   Saved Issue ID:`, submitData3.issue?.id);
  console.log(`   Saved Photo Verdict in DB:`, submitData3.issue?.photo_verdict);

  if (submitRes3.status === 200 && submitData3.success && (submitData3.issue?.photo_verdict === 'pass' || submitData3.issue?.photo_verdict === 'unchecked')) {
    console.log(`   ✅ PASS: Legitimate photo accepted with stored verdict "${submitData3.issue.photo_verdict}".`);
    // Clean up test issue
    await supabase.from('issues').delete().eq('id', submitData3.issue.id);
    console.log('   Cleaned up test issue:', submitData3.issue.id);
  } else {
    console.error('   ❌ FAIL: Legitimate photo submission failed.');
    process.exit(1);
  }

  console.log('\n======================================================================');
  console.log('ALL PHOTO GATE TRUST TESTS PASSED SUCCESSFULLY! ✅');
  console.log('======================================================================');
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
