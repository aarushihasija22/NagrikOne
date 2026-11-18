import { NextRequest, NextResponse } from 'next/server';
import { POST as confirmPost } from '../confirm/route';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    // Wrap body with fixed: false
    const disputeBody = {
      ...body,
      fixed: false,
    };

    const url = new URL(req.url);
    const modifiedReq = new NextRequest(url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(disputeBody),
    });

    return confirmPost(modifiedReq, context);
  } catch (err: any) {
    console.error('Dispute API error:', err);
    return NextResponse.json({ error: err.message || 'Dispute failed' }, { status: 500 });
  }
}
