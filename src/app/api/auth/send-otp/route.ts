// src/app/api/auth/send-otp/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import {
  normalizeIdentifier,
  checkSendRateLimit,
  recordSend,
  createOtp,
} from '@/lib/otp/otp-store';
import { getOtpProvider } from '@/lib/otp/provider';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawIdentifier = body.identifier || '';

    if (!rawIdentifier || typeof rawIdentifier !== 'string') {
      return NextResponse.json(
        { error: 'A valid email address or phone number is required.' },
        { status: 400 }
      );
    }

    const { normalized, isPhone, cleanPhone } = normalizeIdentifier(rawIdentifier);

    // Validate phone length if phone
    if (isPhone && (!cleanPhone || cleanPhone.length !== 10)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    // Validate basic email format if email
    if (!isPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    // Security Check: Citizen Only (Run before rate limiter so staff accounts are always identified and refused)
    // If the identifier belongs to an officer, dept_head or admin, refuse and tell user to use staff login
    const sb = getServiceSupabase();

    // Check profiles table for staff roles
    const syntheticEmail = isPhone
      ? `phone_+91${cleanPhone}@citizen.nagrikone.local`
      : normalized;

    // Check by email in profiles
    const { data: existingProfile } = await sb
      .from('profiles')
      .select('id, role, email')
      .or(`email.eq.${normalized},email.eq.${syntheticEmail}`)
      .maybeSingle();

    if (existingProfile && ['officer', 'dept_head', 'admin'].includes(existingProfile.role)) {
      return NextResponse.json(
        {
          error:
            'This account belongs to municipal staff. Please use the Staff Portal to log in.',
          isStaff: true,
        },
        { status: 403 }
      );
    }

    // Also check auth.users directly in case profile role is stored in metadata or matched
    try {
      const { data: usersData } = await sb.auth.admin.listUsers();
      if (usersData?.users) {
        const staffUser = usersData.users.find(
          (u) =>
            u.email?.toLowerCase() === normalized ||
            u.phone === normalized ||
            u.user_metadata?.phone === normalized
        );
        if (staffUser) {
          const { data: userProf } = await sb
            .from('profiles')
            .select('role')
            .eq('id', staffUser.id)
            .maybeSingle();

          const role = userProf?.role || staffUser.user_metadata?.role;
          if (role && ['officer', 'dept_head', 'admin'].includes(role)) {
            return NextResponse.json(
              {
                error:
                  'This account belongs to municipal staff. Please use the Staff Portal to log in.',
                isStaff: true,
              },
              { status: 403 }
            );
          }
        }
      }
    } catch (err: any) {
      // Non-blocking if listUsers is restricted, profiles check above already verified
    }

    // Rate limiting check: 5 per hour per identifier and per IP
    const clientIp =
      req.headers.get('x-forwarded-for') ||
      req.headers.get('x-real-ip') ||
      '127.0.0.1';

    const rateCheck = await checkSendRateLimit(normalized, clientIp);
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: rateCheck.reason }, { status: 429 });
    }

    // Send through adapter
    const isTestSimulationAllowed =
      process.env.ALLOW_TEST_SIMULATION === 'true' &&
      Boolean(process.env.TEST_SIMULATION_TOKEN) &&
      req.headers.get('x-test-simulation-token') === process.env.TEST_SIMULATION_TOKEN;

    const simulateFlagOff = isTestSimulationAllowed && req.headers.get('x-simulate-flag-off') === 'true';
    const isDemoMode = !simulateFlagOff && process.env.NEXT_PUBLIC_ENABLE_DEMO_OTP === 'true';

    // Generate & store OTP (5-minute expiry, hashed)
    const { code } = await createOtp(normalized, isDemoMode);

    // Record for rate limiting
    await recordSend(normalized, clientIp);

    const provider = getOtpProvider();
    const delivery = await provider.send(normalized, code, isPhone, isDemoMode);

    return NextResponse.json({
      success: true,
      message: delivery.message || 'OTP dispatched successfully.',
      channel: delivery.channel,
      ...(isDemoMode && delivery.demoCode ? { demoCode: delivery.demoCode } : {}),
      expiresInSeconds: 300,
    });
  } catch (err: any) {
    console.error('[Send OTP Error]', err);
    return NextResponse.json(
      { error: 'Failed to process OTP request. Please try again.' },
      { status: 500 }
    );
  }
}
