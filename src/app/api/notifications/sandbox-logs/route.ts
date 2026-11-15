import { NextRequest, NextResponse } from 'next/server';
import { getSandboxLogs, clearSandboxLogs } from '@/lib/notifications';

export const dynamic = 'force-dynamic';

export async function GET() {
  const logs = getSandboxLogs();
  return NextResponse.json({
    success: true,
    count: logs.length,
    logs,
  });
}

export async function DELETE() {
  clearSandboxLogs();
  return NextResponse.json({
    success: true,
    message: 'Sandbox logs cleared',
  });
}
