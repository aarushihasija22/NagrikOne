import { NextRequest, NextResponse } from 'next/server';

export interface WebhookLog {
  id: string;
  timestamp: string;
  event: string;
  payload: any;
}

// In-memory ring buffer of recent mock webhooks for inspection (strictly non-destructive)
const recentWebhooks: WebhookLog[] = [];

function checkWebhookAuth(req: NextRequest): boolean {
  const authHeader = req.headers.get('authorization');
  const secretHeader = req.headers.get('x-webhook-secret');
  const expectedSecret = process.env.WEBHOOK_SECRET || 'nagrikone_webhook_mock_secret';

  return (
    (authHeader !== null && (authHeader === `Bearer ${expectedSecret}` || authHeader === expectedSecret)) ||
    (secretHeader !== null && secretHeader === expectedSecret)
  );
}

export async function POST(req: NextRequest) {
  try {
    if (!checkWebhookAuth(req)) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid WEBHOOK_SECRET authorization required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const event = body.event || 'issue.updated';

    // Strictly non-destructive logging
    const logEntry: WebhookLog = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      event,
      payload: body,
    };

    recentWebhooks.unshift(logEntry);
    if (recentWebhooks.length > 50) recentWebhooks.pop();

    console.log(`[MOCK WEBHOOK DISPATCHED] Event: ${event}`, JSON.stringify(body).slice(0, 150));

    return NextResponse.json({
      received: true,
      webhookId: logEntry.id,
      timestamp: logEntry.timestamp,
      event,
      destructive: false,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Webhook failed' }, { status: 400 });
  }
}

export async function GET(req: NextRequest) {
  if (!checkWebhookAuth(req)) {
    return NextResponse.json(
      { error: 'Unauthorized: Valid WEBHOOK_SECRET authorization required.' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    active: true,
    count: recentWebhooks.length,
    recent: recentWebhooks.slice(0, 10),
  });
}
