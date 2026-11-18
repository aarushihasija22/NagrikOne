-- ============================================================================
-- NagrikOne Migration: 005_otp_store.sql
-- Dedicated Persistent OTP Storage & Rate Limiting
-- ============================================================================
-- Stores hashed citizen OTP verification codes and rate-limiting counters.
-- Persists across separate serverless instances without using in-memory state
-- or general cache tables (poi_cache).
--
-- Security:
-- 1. Identifiers (email / phone) and OTP codes are strictly stored as SHA-256 hashes.
-- 2. Row Level Security (RLS) is ENABLED on all tables.
-- 3. Access is revoked from anon and authenticated roles.
-- 4. Only server-side service_role operations are granted access.
-- 5. Atomic transaction support for verification and attempt increments.
-- ============================================================================

-- Table 1: OTP Verifications
CREATE TABLE IF NOT EXISTS public.otp_verifications (
  identifier_hash TEXT PRIMARY KEY,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  locked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 2: OTP Rate Limits
CREATE TABLE IF NOT EXISTS public.otp_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookup, lockout checking, and expiry cleanup
CREATE INDEX IF NOT EXISTS idx_otp_verifications_expires_at ON public.otp_verifications(expires_at);
CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_id_created ON public.otp_rate_limits(identifier_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_rate_limits_ip_created ON public.otp_rate_limits(ip_hash, created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_rate_limits ENABLE ROW LEVEL SECURITY;

-- Revoke all permissions from anon and authenticated users
REVOKE ALL ON public.otp_verifications FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.otp_rate_limits FROM PUBLIC, anon, authenticated;

-- Grant full access strictly to service_role (backend API routes)
GRANT ALL ON public.otp_verifications TO service_role;
GRANT ALL ON public.otp_rate_limits TO service_role;

-- Ensure NO permissive policies exist for anon or authenticated users
DROP POLICY IF EXISTS "No anon access to otp_verifications" ON public.otp_verifications;
DROP POLICY IF EXISTS "No anon access to otp_rate_limits" ON public.otp_rate_limits;

-- Function: Atomic verification and attempt increment
CREATE OR REPLACE FUNCTION public.verify_and_record_otp_attempt(
  p_identifier_hash TEXT,
  p_submitted_otp_hash TEXT,
  p_max_attempts INTEGER DEFAULT 5
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rec RECORD;
  v_now TIMESTAMPTZ := NOW();
  v_remaining INTEGER;
BEGIN
  -- Acquire lock on the record to prevent race conditions across concurrent serverless workers
  SELECT * INTO v_rec
  FROM public.otp_verifications
  WHERE identifier_hash = p_identifier_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'status', 400,
      'error', 'No active OTP found. Please request a new verification code.'
    );
  END IF;

  IF v_rec.used THEN
    RETURN jsonb_build_object(
      'valid', false,
      'status', 400,
      'error', 'This verification code has already been used. Please request a new one.'
    );
  END IF;

  IF v_rec.locked OR v_rec.attempts >= p_max_attempts THEN
    RETURN jsonb_build_object(
      'valid', false,
      'status', 400,
      'error', 'Too many incorrect attempts. This OTP has been locked. Please request a new code.'
    );
  END IF;

  IF v_now > v_rec.expires_at THEN
    RETURN jsonb_build_object(
      'valid', false,
      'status', 400,
      'error', 'This verification code has expired. Please request a new one.'
    );
  END IF;

  -- Verify OTP Hash Match
  IF v_rec.otp_hash = p_submitted_otp_hash THEN
    -- Successful match: mark code as used atomically
    UPDATE public.otp_verifications
    SET used = TRUE,
        updated_at = v_now
    WHERE identifier_hash = p_identifier_hash;

    RETURN jsonb_build_object(
      'valid', true,
      'status', 200
    );
  ELSE
    -- Incorrect attempt: increment counter atomically
    UPDATE public.otp_verifications
    SET attempts = attempts + 1,
        locked = (attempts + 1 >= p_max_attempts),
        updated_at = v_now
    WHERE identifier_hash = p_identifier_hash
    RETURNING attempts, locked INTO v_rec.attempts, v_rec.locked;

    IF v_rec.locked THEN
      RETURN jsonb_build_object(
        'valid', false,
        'status', 400,
        'error', 'Too many incorrect attempts. This OTP has been locked. Please request a new code.'
      );
    ELSE
      v_remaining := p_max_attempts - v_rec.attempts;
      RETURN jsonb_build_object(
        'valid', false,
        'status', 400,
        'error', format('Incorrect verification code. %s attempt(s) remaining.', v_remaining)
      );
    END IF;
  END IF;
END;
$$;

-- Function: Periodic or on-demand cleanup of expired OTPs
CREATE OR REPLACE FUNCTION public.cleanup_expired_otps()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Remove expired verifications older than 1 hour
  DELETE FROM public.otp_verifications
  WHERE expires_at < NOW() - INTERVAL '1 hour';

  -- Remove rate-limit records older than 2 hours
  DELETE FROM public.otp_rate_limits
  WHERE created_at < NOW() - INTERVAL '2 hours';
END;
$$;
