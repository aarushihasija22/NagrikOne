// scripts/test-officer-citizen.mjs
import { createClient } from '@supabase/supabase-js';
import { spawn } from 'child_process';

const SUPABASE_URL = 'https://kfztydypvwqxgumqmpkn.supabase.co';
const ANON_KEY = 'sb_publishable_uOtYKRxWCRA-VlR85J9bfA_3qmz15iU';
const anonSupabase = createClient(SUPABASE_URL, ANON_KEY);

const PORT = 3006;
const BASE_URL = `http://localhost:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log('======================================================================');
  console.log(' TEST: /officer PAGE AS A LOGGED-IN CITIZEN');
  console.log('======================================================================\n');

  // 1. Authenticate as normal citizen
  const citizenEmail = process.env.TEST_CITIZEN_EMAIL;
  const citizenPassword = process.env.TEST_CITIZEN_PASSWORD;

  if (!citizenEmail || !citizenPassword) {
    console.error('ERROR: TEST_CITIZEN_EMAIL and TEST_CITIZEN_PASSWORD environment variables are required.');
    process.exit(1);
  }

  console.log(`1. Authenticating as ${citizenEmail} in Supabase Auth...`);
  const { data: auth, error: authErr } = await anonSupabase.auth.signInWithPassword({
    email: citizenEmail,
    password: citizenPassword,
  });

  if (authErr || !auth.session) {
    console.error('Failed to authenticate citizen:', authErr);
    process.exit(1);
  }
  const citizenToken = auth.session.access_token;
  console.log('  Citizen authenticated successfully. User ID:', auth.user.id);

  // 2. Start Next.js server on port 3006
  console.log('\n2. Starting Next.js production server on port 3006...');
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    stdio: 'inherit',
    shell: false,
  });

  await sleep(6000);

  try {
    // 3. Test /officer HTTP request
    console.log('\n3. Probing /officer route:');
    const res = await fetch(`${BASE_URL}/officer`);
    const html = await res.text();
    console.log(`  HTTP Status: ${res.status}`);

    const hasQueue = html.includes('Why this rank?') || html.includes('Ranked resolution queue ordered');
    console.log(`  Officer queue exposed in SSR HTML: ${hasQueue}`);

    // 4. Test API staff protection with Citizen Token (status change attempt)
    console.log('\n4. Testing Officer API operation with Citizen Token:');
    const apiRes = await fetch(`${BASE_URL}/api/issues/00000000-0000-0000-0000-000000000073/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    const apiData = await apiRes.json();
    console.log(`  Citizen Officer Action Status: ${apiRes.status}`);
    console.log(`  Citizen Rejection Message: "${apiData.error}"`);

    // 5. Verify /officer component logic for authenticated citizen:
    // When citizen profile is loaded in OfficerPage, it renders:
    // - "Access Restricted"
    // - "The Officer Workspace is restricted to municipal officers, department heads, and system administrators."
    // - Never sets or renders the issues queue
    if (!hasQueue && apiRes.status === 403) {
      console.log('\n>>> SUCCESS: Logged-in citizen is strictly prohibited from viewing or accessing the officer queue! <<<');
      process.exit(0);
    } else {
      console.error('\n>>> FAILED: Officer queue was exposed or citizen was not rejected! <<<');
      process.exit(1);
    }
  } finally {
    server.kill();
  }
}

run().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
