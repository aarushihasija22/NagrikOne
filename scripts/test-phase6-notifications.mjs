import { sendNotification, getSandboxLogs, clearSandboxLogs } from '../src/lib/notifications.ts';

async function runTest() {
  console.log('--- Testing Phase 6 Notifications ---');
  clearSandboxLogs();

  const testEvents = [
    { event: 'reported', title: 'Issue Reported: Pothole', message: 'Report received with score 73/100.' },
    { event: 'assigned', title: 'Issue Assigned', message: 'Assigned to Roads & Infrastructure.' },
    { event: 'in_progress', title: 'Work In Progress', message: 'Repair crew dispatched to DLF Phase 4.' },
    { event: 'resolved', title: 'Issue Resolved — Verification Needed', message: 'Officer completed repair with photo proof within 15m.' },
    { event: 'confirmed', title: 'Resolution Confirmed', message: 'Original reporter confirmed satisfactory repair.' },
    { event: 'reopened', title: 'Issue Reopened & Boosted', message: 'Citizen disputed resolution. Score boosted by +5.' },
    { event: 'escalated', title: 'SLA Escalated (Level 2)', message: 'SLA breached. Escalated to Department Head.' },
  ];

  console.log(`Testing all 7 lifecycle events...`);
  for (const item of testEvents) {
    const res = await sendNotification({
      event: item.event,
      title: item.title,
      message: item.message,
      recipientPhone: '+91 98111 22233',
    });
    console.log(`[Event: ${item.event}] Dispatched. Result:`, {
      success: res.success,
      sms: res.channels.sandboxSms,
      whatsApp: res.channels.sandboxWhatsApp,
    });
  }

  const logs = getSandboxLogs();
  console.log(`\nSandbox logs count: ${logs.length} (Expected: 14 = 7 SMS + 7 WhatsApp)`);
  if (logs.length === 14) {
    console.log('✅ PASS: All 7 lifecycle events captured in SMS & WhatsApp sandbox log.');
  } else {
    console.error('❌ FAIL: Expected 14 logs, got ' + logs.length);
    process.exit(1);
  }

  const sampleSMS = logs.find((l) => l.channel === 'sms');
  console.log('\nSample SMS log:', sampleSMS);

  const sampleWA = logs.find((l) => l.channel === 'whatsapp');
  console.log('\nSample WhatsApp log:', sampleWA);

  console.log('\n✅ Phase 6 Notifications verified successfully!');
}

runTest().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
