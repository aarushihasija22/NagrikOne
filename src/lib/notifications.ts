import { getServiceSupabase } from './supabase.ts';

export type NotificationEvent =
  | 'reported'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'confirmed'
  | 'verified'
  | 'reopened'
  | 'escalated';

export interface NotificationPayload {
  userId?: string | null;
  issueId?: string;
  event: NotificationEvent;
  title: string;
  message: string;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  telegramChatId?: string | null;
  metadata?: Record<string, any>;
}

export interface SandboxLogEntry {
  id: string;
  timestamp: string;
  channel: 'sms' | 'whatsapp';
  recipient: string;
  event: NotificationEvent;
  title: string;
  body: string;
  status: 'delivered';
}

// In-memory circular buffer for sandbox SMS / WhatsApp logs (stores last 100 entries)
const MAX_SANDBOX_LOGS = 100;
declare global {
  // eslint-disable-next-line no-var
  var __nagrikone_sandbox_logs: SandboxLogEntry[] | undefined;
}

if (!global.__nagrikone_sandbox_logs) {
  global.__nagrikone_sandbox_logs = [];
}

export function getSandboxLogs(): SandboxLogEntry[] {
  return [...(global.__nagrikone_sandbox_logs || [])];
}

export function clearSandboxLogs(): void {
  global.__nagrikone_sandbox_logs = [];
}

function pushSandboxLog(entry: Omit<SandboxLogEntry, 'id' | 'timestamp' | 'status'>) {
  const log: SandboxLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    status: 'delivered',
    ...entry,
  };
  if (!global.__nagrikone_sandbox_logs) {
    global.__nagrikone_sandbox_logs = [];
  }
  global.__nagrikone_sandbox_logs.unshift(log);
  if (global.__nagrikone_sandbox_logs.length > MAX_SANDBOX_LOGS) {
    global.__nagrikone_sandbox_logs.pop();
  }
  return log;
}

/**
 * Multi-channel notification dispatcher supporting:
 * 1. In-App Notifications (Supabase public.notifications)
 * 2. Resend Email (if RESEND_API_KEY is configured)
 * 3. Telegram Bot (if TELEGRAM_BOT_TOKEN is configured)
 * 4. Sandbox Mock SMS & WhatsApp with interactive dev logs
 */
export async function sendNotification(payload: NotificationPayload): Promise<{
  success: boolean;
  channels: {
    inApp: boolean;
    email: boolean;
    telegram: boolean;
    sandboxSms: boolean;
    sandboxWhatsApp: boolean;
  };
  errors?: string[];
}> {
  const errors: string[] = [];
  const results = {
    inApp: false,
    email: false,
    telegram: false,
    sandboxSms: false,
    sandboxWhatsApp: false,
  };

  const supabase = getServiceSupabase();

  // If userId is provided, look up profile to enrich email and phone if missing
  let email = payload.recipientEmail;
  let phone = payload.recipientPhone;
  let userId = payload.userId;

  if (userId) {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, email, phone')
        .eq('id', userId)
        .single();

      if (profile) {
        if (!email && profile.email) email = profile.email;
        if (!phone && profile.phone) phone = profile.phone;
      }
    } catch {}
  }

  // 1. In-App Notification (Supabase)
  if (userId) {
    try {
      const { error } = await supabase.from('notifications').insert({
        user_id: userId,
        title: payload.title,
        message: payload.message,
        issue_id: payload.issueId || null,
        is_read: false,
      });

      if (!error) {
        results.inApp = true;
      } else {
        errors.push(`In-app insert error: ${error.message}`);
      }
    } catch (err: any) {
      errors.push(`In-app error: ${err.message}`);
    }
  }

  // If issueId is present, also notify followers of this issue
  if (payload.issueId) {
    try {
      const { data: followers } = await supabase
        .from('follows')
        .select('user_id')
        .eq('issue_id', payload.issueId);

      if (followers && followers.length > 0) {
        const followerNotifications = followers
          .filter((f) => f.user_id !== userId)
          .map((f) => ({
            user_id: f.user_id,
            title: payload.title,
            message: payload.message,
            issue_id: payload.issueId,
            is_read: false,
          }));

        if (followerNotifications.length > 0) {
          await supabase.from('notifications').insert(followerNotifications);
        }
      }
    } catch {}
  }

  // 2. Resend Email Dispatcher
  const resendApiKey = process.env.RESEND_API_KEY;
  if (resendApiKey && email) {
    try {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const issueLink = payload.issueId ? `${appUrl}/issues/${payload.issueId}` : appUrl;
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'NagrikOne <alerts@nagrikone.gov.in>',
          to: [email],
          subject: `[NagrikOne] ${payload.title}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
              <h2 style="color: #1e3a8a;">NagrikOne Civic Notification</h2>
              <p style="font-size: 16px; font-weight: bold;">${payload.title}</p>
              <p style="font-size: 14px; line-height: 1.5;">${payload.message}</p>
              ${
                payload.issueId
                  ? `<p><a href="${issueLink}" style="background-color: #1e3a8a; color: white; padding: 8px 16px; text-decoration: none; border-radius: 4px; display: inline-block;">View Issue Details</a></p>`
                  : ''
              }
              <hr style="margin-top: 24px; border: 0; border-top: 1px solid #e2e8f0;" />
              <p style="font-size: 12px; color: #64748b;">NagrikOne • Municipal Civic Platform</p>
            </div>
          `,
        }),
      });
      if (res.ok) {
        results.email = true;
      } else {
        const errJson = await res.json().catch(() => ({}));
        errors.push(`Resend error: ${res.statusText} ${JSON.stringify(errJson)}`);
      }
    } catch (err: any) {
      errors.push(`Resend exception: ${err.message}`);
    }
  }

  // 3. Telegram Bot Dispatcher
  const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegramChatId = payload.telegramChatId || process.env.TELEGRAM_CHAT_ID;
  if (telegramBotToken && telegramChatId) {
    try {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const issueLink = payload.issueId ? `${appUrl}/issues/${payload.issueId}` : '';
      const text = `🔔 *[NagrikOne]* ${payload.title}\n\n${payload.message}${
        issueLink ? `\n\n🔗 [View Issue Details](${issueLink})` : ''
      }`;

      const tgRes = await fetch(
        `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: telegramChatId,
            text,
            parse_mode: 'Markdown',
          }),
        }
      );
      if (tgRes.ok) {
        results.telegram = true;
      } else {
        const tgErr = await tgRes.json().catch(() => ({}));
        errors.push(`Telegram error: ${JSON.stringify(tgErr)}`);
      }
    } catch (err: any) {
      errors.push(`Telegram exception: ${err.message}`);
    }
  }

  // 4. Sandbox Mock SMS & WhatsApp Dispatchers
  const targetPhone = phone || '+91 98765 43210 (Default Citizen)';

  // Mock SMS
  try {
    const smsLog = pushSandboxLog({
      channel: 'sms',
      recipient: targetPhone,
      event: payload.event,
      title: payload.title,
      body: `[NagrikOne] ${payload.title}: ${payload.message}`,
    });
    console.log(`[SANDBOX SMS to ${smsLog.recipient}]: ${smsLog.body}`);
    results.sandboxSms = true;
  } catch (err: any) {
    errors.push(`Sandbox SMS error: ${err.message}`);
  }

  // Mock WhatsApp
  try {
    const waLog = pushSandboxLog({
      channel: 'whatsapp',
      recipient: targetPhone,
      event: payload.event,
      title: payload.title,
      body: `*NagrikOne Civic Alert*\n${payload.title}\n${payload.message}`,
    });
    console.log(`[SANDBOX WhatsApp to ${waLog.recipient}]: ${waLog.body}`);
    results.sandboxWhatsApp = true;
  } catch (err: any) {
    errors.push(`Sandbox WhatsApp error: ${err.message}`);
  }

  return {
    success: results.inApp || results.sandboxSms || results.sandboxWhatsApp,
    channels: results,
    errors: errors.length > 0 ? errors : undefined,
  };
}
