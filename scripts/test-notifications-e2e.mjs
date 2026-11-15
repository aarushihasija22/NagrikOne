import { sendNotification, getSandboxLogs, clearSandboxLogs } from '../src/lib/notifications.ts';

async function testNotifications() {
  console.log('=== PHASE 6: NOTIFICATIONS TEST SUITE ===');
  clearSandboxLogs();

  const events = [
    { event: 'reported', title: 'Issue Reported: Pothole', message: 'Report received with calculated priority score 73/100.' },
    { event: 'assigned', title: 'Issue Assigned to Department', message: 'Assigned to Roads & Infrastructure for municipal resolution.' },
    { event: 'in_progress', title: 'Work In Progress', message: 'Field crew has arrived on site at DLF Phase 4 and begun repairs.' },
    { event: 'resolved', title: 'Issue Resolved — Citizen Verification Requested', message: 'Officer completed repairs with geotagged photo proof within 15m.' },
    { event: 'confirmed', title: 'Resolution Confirmed & Closed', message: 'Original reporter verified the repair. Issue is officially closed!' },
    { event: 'reopened', title: 'Issue Disputed & Reopened (+5 Boost)', message: 'Citizen reported the issue remains unresolved. Score boosted by +5 to 78/100.' },
    { event: 'escalated', title: 'Issue Escalated (Level 2)', message: 'SLA threshold reached. Escalated to Executive Engineer.' },
  ];

  console.log(`\nDispatching all 7 lifecycle events through notification adapter...`);
  for (const ev of events) {
    const res = await sendNotification({
      event: ev.event,
      title: ev.title,
      message: ev.message,
      recipientPhone: '+91 98123 45678',
      recipientEmail: process.env.TEST_CITIZEN_EMAIL || 'test-recipient@nagrikone.internal',
    });
    console.log(`  ✓ Event [${ev.event.padEnd(11)}]: Dispatched (SMS: ${res.channels.sandboxSms}, WA: ${res.channels.sandboxWhatsApp})`);
  }

  const logs = getSandboxLogs();
  console.log(`\nSandbox Log Buffer verification:`);
  console.log(`  Total logs recorded: ${logs.length} (Expected: 14)`);

  const smsLogs = logs.filter((l) => l.channel === 'sms');
  const waLogs = logs.filter((l) => l.channel === 'whatsapp');

  console.log(`  SMS count: ${smsLogs.length} / 7`);
  console.log(`  WhatsApp count: ${waLogs.length} / 7`);

  console.log('\n--- Sample Log Entries ---');
  console.log('SMS Sample:', {
    channel: smsLogs[0]?.channel,
    recipient: smsLogs[0]?.recipient,
    event: smsLogs[0]?.event,
    body: smsLogs[0]?.body,
    status: smsLogs[0]?.status,
  });

  console.log('WhatsApp Sample:', {
    channel: waLogs[0]?.channel,
    recipient: waLogs[0]?.recipient,
    event: waLogs[0]?.event,
    body: waLogs[0]?.body,
    status: waLogs[0]?.status,
  });

  if (logs.length === 14 && smsLogs.length === 7 && waLogs.length === 7) {
    console.log('\n✅ ALL 7 LIFECYCLE EVENTS PASSED FOR PHASE 6 NOTIFICATIONS!');
  } else {
    throw new Error(`Expected 14 logs (7 SMS + 7 WA), found ${logs.length}`);
  }
}

testNotifications().catch((err) => {
  console.error('❌ Notification test failed:', err);
  process.exit(1);
});
