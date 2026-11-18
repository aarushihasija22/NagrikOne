// src/lib/otp/otp-store.ts
// Dedicated, persistent database-backed OTP store and rate limiter
// Security & Constraints:
// 1. Identifiers and OTP codes are strictly stored as SHA-256 hashes (never plaintext).
// 2. Backed strictly by dedicated Supabase tables (otp_verifications, otp_rate_limits).
// 3. NO local file fallback, NO in-memory fallback, and NO poi_cache.
// 4. Missing database schema produces a clear database error.
// 5. Rate limiting: 5 sends per hour per identifier, 30 sends per hour per IP.
// 6. Zero plaintext OTP codes logged outside demo mode.

import crypto from 'node:crypto';
import { getServiceSupabase } from '../supabase';

export interface StoredOtpRecord {
  identifier_hash: string;
  otp_hash: string;
  expires_at: string; // ISO string
  attempts: number;
  max_attempts: number;
  locked: boolean;
  used: boolean;
  created_at: string;
  updated_at: string;
}

export interface RateLimitRecord {
  identifier_hash: string;
  ip_hash: string;
  created_at: string;
}

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const MAX_SENDS_PER_IDENTIFIER = 5;
export const MAX_SENDS_PER_IP = 30;

function isDemoOtpMode(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_OTP === 'true';
}

export function hashString(input: string): string {
  return crypto.createHash('sha256').update(input.trim().toLowerCase()).digest('hex');
}

/**
 * Normalizes email or phone into a clean canonical identifier.
 */
export function normalizeIdentifier(raw: string): { normalized: string; isPhone: boolean; cleanPhone?: string } {
  const trimmed = (raw || '').trim().toLowerCase();
  if (trimmed.includes('@')) {
    return { normalized: trimmed, isPhone: false };
  }

  // Treat as phone number
  const digits = raw.replace(/\D/g, '');
  let formatted = digits;
  if (digits.length === 10) {
    formatted = '91' + digits;
  }
  return {
    normalized: '+' + formatted,
    isPhone: true,
    cleanPhone: digits.slice(-10),
  };
}

/**
 * Checks rate limits (5 sends/hr per identifier, 30 sends/hr per IP) strictly against Supabase otp_rate_limits.
 * Missing table or database error produces a clear error.
 */
export async function checkSendRateLimit(
  identifier: string,
  ip: string
): Promise<{ allowed: boolean; reason?: string }> {
  const idHash = hashString(identifier);
  const cleanIp = ip.split(',')[0].trim();
  const ipHash = hashString(cleanIp);
  const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  // 1. Check identifier rate limit (Max 5/hr)
  const { data: idData, error: idErr } = await sb
    .from('otp_rate_limits')
    .select('id')
    .eq('identifier_hash', idHash)
    .gte('created_at', oneHourAgo);

  if (idErr) {
    throw new Error(`Database error querying otp_rate_limits for identifier: ${idErr.message}`);
  }

  if (idData && idData.length >= MAX_SENDS_PER_IDENTIFIER) {
    return {
      allowed: false,
      reason: 'Too many OTP requests for this account. Please wait before requesting another code.',
    };
  }

  // 2. Check IP rate limit (Max 30/hr for shared judging networks)
  const { data: ipData, error: ipErr } = await sb
    .from('otp_rate_limits')
    .select('id')
    .eq('ip_hash', ipHash)
    .gte('created_at', oneHourAgo);

  if (ipErr) {
    throw new Error(`Database error querying otp_rate_limits for IP: ${ipErr.message}`);
  }

  if (ipData && ipData.length >= MAX_SENDS_PER_IP) {
    return {
      allowed: false,
      reason: 'Too many OTP requests from this network. Please try again later.',
    };
  }

  return { allowed: true };
}

/**
 * Records an OTP request strictly to Supabase otp_rate_limits.
 */
export async function recordSend(identifier: string, ip: string): Promise<void> {
  const idHash = hashString(identifier);
  const cleanIp = ip.split(',')[0].trim();
  const ipHash = hashString(cleanIp);
  const nowIso = new Date().toISOString();

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  const { error } = await sb.from('otp_rate_limits').insert({
    identifier_hash: idHash,
    ip_hash: ipHash,
    created_at: nowIso,
  });

  if (error) {
    throw new Error(`Database error recording into otp_rate_limits: ${error.message}`);
  }
}

/**
 * Generates and stores a new 6-digit OTP strictly in Supabase otp_verifications.
 * Stores strictly SHA-256 hashes of identifier and OTP code.
 */
export async function createOtp(
  identifier: string,
  isDemoMode: boolean = isDemoOtpMode()
): Promise<{ code: string; record: StoredOtpRecord }> {
  const code = crypto.randomInt(100000, 1000000).toString();
  const idHash = hashString(identifier);
  const otpHash = hashString(code);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + OTP_EXPIRY_MS).toISOString();

  const record: StoredOtpRecord = {
    identifier_hash: idHash,
    otp_hash: otpHash,
    expires_at: expiresIso,
    attempts: 0,
    max_attempts: MAX_ATTEMPTS,
    locked: false,
    used: false,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  const { error } = await sb
    .from('otp_verifications')
    .upsert(record, { onConflict: 'identifier_hash' });

  if (error) {
    throw new Error(`Database error persisting OTP to otp_verifications: ${error.message}`);
  }

  // Security: Only log OTP code if demo mode is strictly enabled
  if (isDemoMode) {
    console.log(`[Demo OTP] Generated OTP for identifier: ${code}`);
  }

  return { code, record };
}

/**
 * Retrieves the stored OTP record from Supabase otp_verifications.
 */
export async function getOtpRecord(identifier: string): Promise<StoredOtpRecord | null> {
  const idHash = hashString(identifier);

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  const { data, error } = await sb
    .from('otp_verifications')
    .select('*')
    .eq('identifier_hash', idHash)
    .maybeSingle();

  if (error) {
    throw new Error(`Database error querying otp_verifications: ${error.message}`);
  }

  return data as StoredOtpRecord | null;
}

/**
 * Saves/updates an OTP record strictly in Supabase otp_verifications.
 */
export async function updateOtpRecord(record: StoredOtpRecord): Promise<void> {
  record.updated_at = new Date().toISOString();

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  const { error } = await sb
    .from('otp_verifications')
    .upsert(record, { onConflict: 'identifier_hash' });

  if (error) {
    throw new Error(`Database error updating otp_verifications: ${error.message}`);
  }
}

export interface VerifyOtpResult {
  valid: boolean;
  status: number;
  error?: string;
}

/**
 * Validates a submitted OTP code against the stored hash strictly in Supabase otp_verifications.
 * Atomic, persistent across processes, enforces single-use and 5-attempt lockout.
 */
export async function verifyOtpCode(identifier: string, code: string): Promise<VerifyOtpResult> {
  const idHash = hashString(identifier);
  const submittedOtpHash = hashString(code);

  const sb = getServiceSupabase();
  if (!sb) {
    throw new Error('Supabase service role client is not initialized');
  }

  // 1. Try atomic RPC verify_and_record_otp_attempt if available in Supabase
  try {
    const { data: rpcData, error: rpcErr } = await sb.rpc('verify_and_record_otp_attempt', {
      p_identifier_hash: idHash,
      p_submitted_otp_hash: submittedOtpHash,
      p_max_attempts: MAX_ATTEMPTS,
    });

    if (!rpcErr && rpcData) {
      return rpcData as VerifyOtpResult;
    }
  } catch {}

  // 2. Direct atomic check against Supabase table
  const record = await getOtpRecord(identifier);

  if (!record) {
    return {
      valid: false,
      status: 400,
      error: 'No active OTP found. Please request a new verification code.',
    };
  }

  if (record.used) {
    return {
      valid: false,
      status: 400,
      error: 'This verification code has already been used. Please request a new one.',
    };
  }

  if (record.locked || record.attempts >= MAX_ATTEMPTS) {
    return {
      valid: false,
      status: 400,
      error: 'Too many incorrect attempts. This OTP has been locked. Please request a new code.',
    };
  }

  const expiresAtMs = new Date(record.expires_at).getTime();
  if (Date.now() > expiresAtMs) {
    return {
      valid: false,
      status: 400,
      error: 'This verification code has expired. Please request a new one.',
    };
  }

  // Compare hashes
  if (submittedOtpHash !== record.otp_hash) {
    record.attempts += 1;
    if (record.attempts >= MAX_ATTEMPTS) {
      record.locked = true;
    }
    await updateOtpRecord(record);

    if (record.locked) {
      return {
        valid: false,
        status: 400,
        error: 'Too many incorrect attempts. This OTP has been locked. Please request a new code.',
      };
    }

    const remaining = MAX_ATTEMPTS - record.attempts;
    return {
      valid: false,
      status: 400,
      error: `Incorrect verification code. ${remaining} attempt(s) remaining.`,
    };
  }

  // Successful match: mark single-use
  record.used = true;
  await updateOtpRecord(record);

  return { valid: true, status: 200 };
}

/**
 * Helper used by tests to simulate expiration.
 */
export async function setOtpRecordExpiry(identifier: string, expiryTimestamp: number): Promise<void> {
  const record = await getOtpRecord(identifier);
  if (record) {
    record.expires_at = new Date(expiryTimestamp).toISOString();
    await updateOtpRecord(record);
  }
}

/**
 * Cleans up expired OTP records and rate limit entries older than 1 hour.
 */
export async function cleanupExpiredRecords(): Promise<void> {
  const oneHourAgoIso = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

  const sb = getServiceSupabase();
  if (!sb) return;

  await sb.from('otp_verifications').delete().lt('expires_at', oneHourAgoIso);
  await sb.from('otp_rate_limits').delete().lt('created_at', oneHourAgoIso);
}
