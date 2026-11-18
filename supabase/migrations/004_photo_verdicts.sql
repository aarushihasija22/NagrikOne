-- ============================================================================
-- NagrikOne Migration: 004_photo_verdicts.sql
-- Persistent Photo Verdicts Table & Demo Data Support
-- ============================================================================
-- Stores server-verified photo analysis verdicts keyed by SHA-256 hash.
-- Eliminates in-memory state on Vercel serverless and prevents client tampering.
-- Row Level Security (RLS) is enabled with NO public access policies.
-- Access is strictly reserved for internal API routes using the Supabase service role.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.photo_verdicts (
  hash TEXT PRIMARY KEY,
  verdict TEXT NOT NULL CHECK (verdict IN ('pass', 'soft_pass', 'blocked', 'unchecked')),
  category TEXT,
  confidence NUMERIC(4, 3),
  severity INTEGER,
  reject_reason TEXT,
  summary TEXT,
  needs_review BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.photo_verdicts ENABLE ROW LEVEL SECURITY;

-- Ensure NO public policies exist (accessible strictly via service_role key)
DROP POLICY IF EXISTS "Allow public select" ON public.photo_verdicts;
DROP POLICY IF EXISTS "Allow public insert" ON public.photo_verdicts;
DROP POLICY IF EXISTS "Allow public update" ON public.photo_verdicts;
DROP POLICY IF EXISTS "Allow public delete" ON public.photo_verdicts;

-- Audit and cleanup index
CREATE INDEX IF NOT EXISTS idx_photo_verdicts_created_at ON public.photo_verdicts(created_at DESC);

-- Add is_demo flag column to issues table for demo cluster data isolation
ALTER TABLE public.issues ADD COLUMN IF NOT EXISTS is_demo BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_issues_is_demo ON public.issues(is_demo);

