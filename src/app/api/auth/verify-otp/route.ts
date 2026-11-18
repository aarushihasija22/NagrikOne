// src/app/api/auth/verify-otp/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getServiceSupabase } from '@/lib/supabase';
import { normalizeIdentifier, verifyOtpCode } from '@/lib/otp/otp-store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawIdentifier = body.identifier || '';
    const code = (body.code || '').trim();

    if (!rawIdentifier || !code) {
      return NextResponse.json(
        { error: 'Identifier and 6-digit OTP code are required.' },
        { status: 400 }
      );
    }

    const { normalized, isPhone, cleanPhone } = normalizeIdentifier(rawIdentifier);

    // Security Gate: Simulation hooks are strictly disabled in production unless authorized with token
    const isTestSimulationAllowed =
      process.env.ALLOW_TEST_SIMULATION === 'true' &&
      Boolean(process.env.TEST_SIMULATION_TOKEN) &&
      req.headers.get('x-test-simulation-token') === process.env.TEST_SIMULATION_TOKEN;

    if (isTestSimulationAllowed && req.headers.get('x-test-simulate-expiry') === 'true') {
      const { setOtpRecordExpiry } = await import('@/lib/otp/otp-store');
      await setOtpRecordExpiry(normalized, Date.now() - 1000);
    }

    // 1. Verify OTP code against stored hash
    const verification = await verifyOtpCode(normalized, code);
    if (!verification.valid) {
      return NextResponse.json(
        { error: verification.error || 'Invalid OTP code.' },
        { status: verification.status || 400 }
      );
    }

    // 2. Identify email for Supabase Auth
    const userEmail = isPhone
      ? `phone_+91${cleanPhone}@citizen.nagrikone.local`
      : normalized;

    const sb = getServiceSupabase();

    // 3. Security Rule: Verify that this account is NOT staff
    const { data: existingProfile } = await sb
      .from('profiles')
      .select('id, role, email')
      .or(`email.eq.${normalized},email.eq.${userEmail}`)
      .maybeSingle();

    if (existingProfile && ['officer', 'dept_head', 'admin'].includes(existingProfile.role)) {
      return NextResponse.json(
        {
          error:
            'This account belongs to municipal staff. Staff must log in through the Staff Portal.',
          isStaff: true,
        },
        { status: 403 }
      );
    }

    // 4. Create/retrieve user and generate server-side Supabase session via Admin API
    const { data: linkData, error: linkErr } = await sb.auth.admin.generateLink({
      type: 'magiclink',
      email: userEmail,
      options: {
        data: {
          role: 'citizen',
          phone: isPhone ? `+91${cleanPhone}` : undefined,
          is_phone_login: isPhone,
          display_name: isPhone ? `Citizen (+91 ${cleanPhone})` : normalized.split('@')[0],
        },
      },
    });

    if (linkErr || !linkData?.properties?.hashed_token) {
      console.error('[Verify OTP] generateLink error:', linkErr);
      return NextResponse.json(
        { error: 'Failed to initialize authenticated session: ' + (linkErr?.message || 'Unknown error') },
        { status: 500 }
      );
    }

    // 5. Exchange hashed token for a live Supabase session
    const anonUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    const anonClient = createClient(anonUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const verificationType = linkData.properties.verification_type as any;
    const { data: sessionData, error: sessionErr } = await anonClient.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: verificationType || 'signup',
    });

    if (sessionErr || !sessionData?.session || !sessionData?.user) {
      console.error('[Verify OTP] session verification error:', sessionErr);
      return NextResponse.json(
        { error: 'Failed to verify session token: ' + (sessionErr?.message || 'Session not created') },
        { status: 500 }
      );
    }

    const userId = sessionData.user.id;

    // 6. Force role to 'citizen' in public.profiles
    const citizenName = isPhone
      ? `Citizen (+91 ${cleanPhone})`
      : normalized.split('@')[0];

    if (isTestSimulationAllowed && req.headers.get('x-test-simulate-profile-failure') === 'true') {
      return NextResponse.json(
        { error: 'Failed to create user profile: Simulated profile creation failure.' },
        { status: 500 }
      );
    }

    const { error: upsertErr } = await sb.from('profiles').upsert(
      {
        id: userId,
        role: 'citizen',
        name: citizenName,
        phone: isPhone ? `+91${cleanPhone}` : null,
        email: isPhone ? null : normalized,
      },
      { onConflict: 'id' }
    );

    if (upsertErr) {
      console.error('[Verify OTP] Profile upsert error:', upsertErr);
      return NextResponse.json(
        { error: `Failed to create user profile: ${upsertErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Authentication successful.',
      session: {
        access_token: sessionData.session.access_token,
        refresh_token: sessionData.session.refresh_token,
        expires_in: sessionData.session.expires_in,
        token_type: sessionData.session.token_type,
      },
      user: {
        id: userId,
        email: sessionData.user.email,
        role: 'citizen',
        name: citizenName,
      },
    });
  } catch (err: any) {
    console.error('[Verify OTP Error]', err);
    return NextResponse.json(
      { error: 'Authentication verification failed. Please try again.' },
      { status: 500 }
    );
  }
}
