-- NagrikOne Database Schema: PostGIS, Tables & Indexes
-- Compliant with NagrikOne_Antigravity_Spec.md Section 12

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'officer', 'dept_head', 'admin')),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  lang TEXT DEFAULT 'en' CHECK (lang IN ('en', 'hi', 'pa', 'mr', 'ta', 'bn')),
  ward_id UUID,
  points INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Wards Table
CREATE TABLE IF NOT EXISTS public.wards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  geom GEOMETRY(Polygon, 4326),
  population_sim INTEGER DEFAULT 50000,
  reports_per_1000 NUMERIC DEFAULT 0,
  old_infra BOOLEAN DEFAULT FALSE,
  density_band TEXT DEFAULT 'medium' CHECK (density_band IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add foreign key constraint to profiles after wards exists
ALTER TABLE public.profiles 
  DROP CONSTRAINT IF EXISTS fk_profiles_ward,
  ADD CONSTRAINT fk_profiles_ward FOREIGN KEY (ward_id) REFERENCES public.wards(id) ON DELETE SET NULL;

-- 3. Departments Table
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  categories TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Issues Table (Core Table)
CREATE TABLE IF NOT EXISTS public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  severity_user TEXT NOT NULL CHECK (severity_user IN ('minor', 'moderate', 'dangerous')),
  severity_ai TEXT CHECK (severity_ai IN ('minor', 'moderate', 'dangerous')),
  category_ai TEXT,
  category_ai_conf NUMERIC,
  category_match TEXT DEFAULT 'unchecked' CHECK (category_match IN ('match', 'mismatch', 'unchecked')),
  photo_verdict TEXT DEFAULT 'unchecked' CHECK (photo_verdict IN ('pass', 'soft_pass', 'blocked', 'unchecked')),
  description TEXT,
  geog GEOGRAPHY(Point, 4326) NOT NULL,
  address TEXT,
  ward_id UUID REFERENCES public.wards(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'verified', 'assigned', 'in_progress', 'resolved', 'reopened', 'needs_review')),
  score INTEGER NOT NULL DEFAULT 0,
  score_breakdown JSONB DEFAULT '{}'::jsonb,
  reasoning_key JSONB DEFAULT '{}'::jsonb,
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_hash TEXT,
  is_anonymous BOOLEAN DEFAULT FALSE,
  parent_issue_id UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  photo_hash TEXT,
  location_source TEXT DEFAULT 'manual' CHECK (location_source IN ('exif', 'device', 'manual')),
  location_verified BOOLEAN DEFAULT TRUE,
  needs_review BOOLEAN DEFAULT FALSE,
  assigned_dept UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sla_due_at TIMESTAMPTZ,
  escalation_level INTEGER DEFAULT 1 CHECK (escalation_level BETWEEN 1 AND 3),
  reopen_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- Spatial and relational indexes
CREATE INDEX IF NOT EXISTS idx_issues_geog ON public.issues USING GIST(geog);
CREATE INDEX IF NOT EXISTS idx_issues_status ON public.issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_score ON public.issues(score DESC);
CREATE INDEX IF NOT EXISTS idx_issues_category ON public.issues(category);
CREATE INDEX IF NOT EXISTS idx_issues_ward ON public.issues(ward_id);
CREATE INDEX IF NOT EXISTS idx_issues_parent ON public.issues(parent_issue_id);

-- 5. Issue Media Table
CREATE TABLE IF NOT EXISTS public.issue_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('before', 'after', 'support')),
  url TEXT NOT NULL,
  lat NUMERIC,
  lng NUMERIC,
  accuracy NUMERIC,
  taken_at TIMESTAMPTZ DEFAULT NOW(),
  phash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_issue ON public.issue_media(issue_id);

-- 6. Issue Audit Events Table (Timeline)
CREATE TABLE IF NOT EXISTS public.issue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'officer', 'system', 'admin')),
  type TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_issue ON public.issue_events(issue_id, created_at ASC);

-- 7. Upvotes Table ("I'm affected too")
CREATE TABLE IF NOT EXISTS public.upvotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_upvote_device UNIQUE (issue_id, device_hash)
);

CREATE INDEX IF NOT EXISTS idx_upvotes_issue ON public.upvotes(issue_id);

-- 8. Follows Table
CREATE TABLE IF NOT EXISTS public.follows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_follow_user UNIQUE (issue_id, user_id)
);

-- 9. Citizen Confirmations Table
CREATE TABLE IF NOT EXISTS public.confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_hash TEXT,
  fixed BOOLEAN NOT NULL,
  photo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_confirmations_issue ON public.confirmations(issue_id);

-- 10. In-App Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  issue_id UUID REFERENCES public.issues(id) ON DELETE CASCADE,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);

-- 11. Work Orders Table
CREATE TABLE IF NOT EXISTS public.work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES public.profiles(id),
  date DATE NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Work Order Stops Table
CREATE TABLE IF NOT EXISTS public.work_order_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.work_orders(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_order_seq UNIQUE(order_id, seq)
);

-- 13. POI Cache Table (Schools, Hospitals, Bus Stops, Markets)
CREATE TABLE IF NOT EXISTS public.poi_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cell TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('school', 'hospital', 'bus_stop', 'market', 'arterial_road')),
  name TEXT,
  geog GEOGRAPHY(Point, 4326),
  geojson JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_poi_geog ON public.poi_cache USING GIST(geog);
CREATE INDEX IF NOT EXISTS idx_poi_cell ON public.poi_cache(cell, type);

-- 14. SLA Rules Table
CREATE TABLE IF NOT EXISTS public.sla_rules (
  category TEXT NOT NULL,
  band TEXT NOT NULL CHECK (band IN ('High', 'Medium', 'Low')),
  hours INTEGER NOT NULL,
  PRIMARY KEY (category, band)
);
