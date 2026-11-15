// scripts/delete-test-users.mjs
// Secure test user deletion utility for NagrikOne Supabase Auth.
// Requires: SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL
// Usage: node --env-file=.env scripts/delete-test-users.mjs [--dry-run | --confirm]

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('ERROR: SUPABASE_SERVICE_ROLE_KEY environment variable is required.');
  console.error('Run with: node --env-file=.env scripts/delete-test-users.mjs');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const isConfirm = process.argv.includes('--confirm');

const KNOWN_TEST_EMAILS = new Set([
  process.env.TEST_CITIZEN_EMAIL,
  process.env.TEST_OFFICER_EMAIL,
  process.env.TEST_DEPTHEAD_EMAIL,
].filter(Boolean));

async function main() {
  console.log('======================================================================');
  console.log('  NAGRIKONE SUPABASE AUTH TEST ACCOUNT MANAGEMENT');
  console.log('======================================================================\n');
  console.log(`Connecting to: ${SUPABASE_URL}`);
  console.log(`Mode: ${isConfirm ? 'EXECUTE DELETION (--confirm)' : 'DRY-RUN (Pass --confirm to execute deletion)'}\n`);

  const { data, error } = await supabase.auth.admin.listUsers();
  if (error) {
    console.error('Failed to list Supabase auth users:', error.message);
    process.exit(1);
  }

  const allUsers = data?.users || [];
  console.log(`Found ${allUsers.length} total user accounts in Supabase Auth:\n`);

  const testUsers = [];
  allUsers.forEach((u, idx) => {
    const isTest = KNOWN_TEST_EMAILS.has(u.email || '') || u.email?.endsWith('@example.com');
    if (isTest) testUsers.push(u);
    console.log(`  ${idx + 1}. Email: ${u.email} | ID: ${u.id} | Flag: ${isTest ? '[TEST/DEMO]' : '[PRODUCTION]'}`);
  });

  console.log(`\nIdentified ${testUsers.length} test/demo accounts.`);

  if (testUsers.length === 0) {
    console.log('No test accounts found to delete.');
    return;
  }

  if (!isConfirm) {
    console.log('\nDRY-RUN SUMMARY:');
    console.log(`  The following ${testUsers.length} accounts would be permanently deleted with --confirm:`);
    testUsers.forEach((u) => console.log(`  - ${u.email} (${u.id})`));
    console.log('\nTo permanently delete these accounts, re-run with:');
    console.log('  node --env-file=.env scripts/delete-test-users.mjs --confirm');
    return;
  }

  console.log('\nExecuting deletion of test accounts...');
  for (const u of testUsers) {
    const { error: delErr } = await supabase.auth.admin.deleteUser(u.id);
    if (delErr) {
      console.error(`  ❌ Failed to delete ${u.email} (${u.id}): ${delErr.message}`);
    } else {
      console.log(`  ✅ Successfully deleted: ${u.email} (${u.id})`);
    }
  }

  console.log('\nDeletion operation completed.');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
