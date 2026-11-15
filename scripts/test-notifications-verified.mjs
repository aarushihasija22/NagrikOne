import { createClient } from '@supabase/supabase-js';
import { sendNotification, getSandboxLogs, clearSandboxLogs } from '../src/lib/notifications.ts';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function run() {
  console.log('--- TEST: NOTIFICATION DISPATCH, LIFECYCLE EVENTS & IN-APP DB ROWS ---\n');

  clearSandboxLogs();

  // Find a real test user from profiles table
  const { data: profiles, error: profErr } = await supabase
    .from('profiles')
    .select('id, name, email')
    .limit(1);

  if (profErr || !profiles || profiles.length === 0) {
    console.error('No profiles found in database:', profErr);
    process.exit(1);
  }

  const testUserId = profiles[0].id;
  const testIssueId = '00000000-0000-0000-0000-000000000073';
  console.log(`Using real database test user: ${profiles[0].name} (${testUserId})`);

  // 1. Check API Keys configuration
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasTelegram = Boolean(process.env.TELEGRAM_BOT_TOKEN && (process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHAT_ID));
  
  console.log('\nChannels Configuration Check:');
  console.log(`- In-App DB Notifications: ENABLED`);
  console.log(`- Sandbox SMS/WhatsApp: ENABLED`);
  console.log(`- Resend Email: ${hasResend ? 'CONFIGURED' : 'SKIPPED (no RESEND_API_KEY provided)'}`);
  console.log(`- Telegram Bot: ${hasTelegram ? 'CONFIGURED' : 'SKIPPED (no TELEGRAM_BOT_TOKEN provided)'}`);

  // 2. Dispatch 'verified' lifecycle notification
  console.log('\n--- Dispatching "verified" Lifecycle Event ---');
  const uniqueTitle = `Resolution Verified on Site [${Date.now().toString().slice(-4)}]`;
  const result = await sendNotification({
    userId: testUserId,
    issueId: testIssueId,
    event: 'verified',
    title: uniqueTitle,
    message: 'Field repair at DLF Phase 4 verified with location-checked photo proof.',
    metadata: { testRun: true, timestamp: Date.now() }
  });

  console.log('Notification Dispatch Result:', result);

  if (!result.channels.inApp) {
    console.error('❌ In-app notification delivery failed:', result.errors);
    process.exit(1);
  }

  // 3. Verify in-app row created in Supabase database
  console.log('\n--- Verifying In-App Notification Row in Supabase DB ---');
  const { data: dbRows, error: dbErr } = await supabase
    .from('notifications')
    .select('id, user_id, issue_id, title, message, is_read, created_at')
    .eq('user_id', testUserId)
    .eq('title', uniqueTitle)
    .limit(1);

  if (dbErr) {
    console.error('❌ Failed to query notifications table:', dbErr);
    process.exit(1);
  }

  console.log('Database notification row found:', dbRows?.[0]);

  if (dbRows && dbRows.length > 0 && dbRows[0].user_id === testUserId) {
    console.log('✅ PASS: In-app notification row successfully created and verified in Supabase DB.');
  } else {
    console.error('❌ FAIL: Notification row not found in database.');
    process.exit(1);
  }

  // 4. Verify Sandbox Logs
  const sandboxLogs = getSandboxLogs();
  console.log(`\nSandbox logs count: ${sandboxLogs.length}`);
  sandboxLogs.forEach(log => {
    console.log(`- [${log.channel.toUpperCase()}] To: ${log.recipient} | Event: ${log.event} | Body: ${log.body}`);
  });

  if (sandboxLogs.length > 0) {
    console.log('✅ PASS: Mock SMS/WhatsApp delivery logged successfully.');
  }

  console.log('\n--- NOTIFICATION TESTS COMPLETE ---');
}

run().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
