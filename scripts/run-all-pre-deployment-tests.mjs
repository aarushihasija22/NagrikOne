import { spawn } from 'child_process';
import http from 'http';
import path from 'path';

function isPortOpen(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => resolve(true)).on('error', () => resolve(false));
  });
}

function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      http.get(url, (res) => {
        resolve();
      }).on('error', (err) => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`));
        } else {
          setTimeout(check, 800);
        }
      });
    }
    check();
  });
}

function runScript(scriptPath, env = process.env) {
  return new Promise((resolve, reject) => {
    console.log(`\n========================================================================================`);
    console.log(`RUNNING: node ${scriptPath}`);
    console.log(`========================================================================================\n`);

    const child = spawn(process.execPath, [scriptPath], {
      env: { ...env, PORT: '3000' },
      stdio: 'inherit'
    });

    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Script ${scriptPath} exited with code ${code}`));
    });
  });
}

async function main() {
  console.log('=== STARTING COMPLETE PRE-DEPLOYMENT TEST SUITE ===\n');

  // STEP 1: Run Parity Test
  console.log('>>> [ITEM 1] SCORING PARITY TEST');
  await runScript('scripts/test-scoring-parity.mjs');

  // STEP 2: Extended Credential Scanner (Repo & Git History)
  console.log('\n>>> [ITEM 7] CREDENTIAL SCANNER (WORKING TREE & GIT HISTORY)');
  await runScript('scripts/search_credentials.cjs');

  // STEP 3: Check or Start Next.js Production Server on Port 3000
  let server = null;
  const alreadyRunning = await isPortOpen('http://localhost:3000');

  if (alreadyRunning) {
    console.log('\n[Next.js Server] Server is already running and ready at http://localhost:3000');
  } else {
    console.log('\n>>> STARTING NEXT.JS PRODUCTION SERVER (PORT 3000)...');
    const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
    server = spawn(process.execPath, [nextBin, 'start', '-p', '3000'], {
      env: { ...process.env, PORT: '3000' },
      stdio: 'pipe'
    });

    server.stdout.on('data', (d) => process.stdout.write(`[Next.js Server] ${d}`));
    server.stderr.on('data', (d) => process.stderr.write(`[Next.js Server ERR] ${d}`));

    await waitForServer('http://localhost:3000');
    console.log('\n[Next.js Server] Ready and accepting HTTP requests at http://localhost:3000\n');
  }

  try {
    // STEP 4: Photo Gate Trust (Server-side hash lookup, fake verdict rejection)
    console.log('\n>>> [ITEM 1] PHOTO GATE TRUST & FAKE CLIENT VERDICT TEST');
    await runScript('scripts/test-photo-gate-trust.mjs');

    // STEP 4b: Persistent Photo Verdicts & Hash Tampering
    console.log('\n>>> [ITEMS 1 & 2] PHOTO VERDICT PERSISTENCE & HASH TAMPER TEST');
    await runScript('scripts/test-photo-persistence-and-hash-tampering.mjs');

    // STEP 5: Reopen Boost (+5 per reopen, max +10)
    console.log('\n>>> [ITEM 3] REOPEN BOOST VERIFICATION');
    await runScript('scripts/test-reopen-boost.mjs');

    // STEP 6: Gamification Anti-Abuse (+5 first confirmation, 0 duplicate)
    console.log('\n>>> [ITEM 4] GAMIFICATION ANTI-ABUSE TEST');
    await runScript('scripts/test-gamification-abuse.mjs');

    // STEP 7: Offline Queue and Sync Test
    console.log('\n>>> OFFLINE QUEUE AND SYNC TEST');
    await runScript('scripts/test-offline-sync.mjs');

    // STEP 8: Notification Delivery Test
    console.log('\n>>> NOTIFICATION DELIVERY TEST');
    await runScript('scripts/test-notifications-verified.mjs');

    // STEP 9: Real Browser Verification
    console.log('\n>>> REAL BROWSER RESPONSIVE & OFFICER ACCESS TESTS');
    await runScript('scripts/verify-browser-responsive.cjs');

    // STEP 10: Hindi Screen Inspection & Translation Audit
    console.log('\n>>> [ITEM 5] HINDI SCREEN INSPECTION & TRANSLATION AUDIT');
    await runScript('scripts/verify-hindi-screens.cjs');

    console.log('\n========================================================================================');
    console.log('ALL PRE-DEPLOYMENT TEST SUITES EXECUTED SUCCESSFULLY!');
    console.log('======================================================================\n');
  } finally {
    if (server) {
      console.log('Shutting down spawned Next.js production server...');
      server.kill('SIGINT');
    }
  }
}

main().catch((err) => {
  console.error('\n❌ Pre-deployment test run failed:', err);
  process.exit(1);
});
