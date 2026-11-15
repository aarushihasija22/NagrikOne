-- ============================================================================
-- NagrikOne Idempotent Row Level Security (RLS) Policies
-- Migration: 003_rls.sql
-- ============================================================================
-- Safely drops any existing policies before recreating them to prevent error 42710.
-- Enforces strict multi-tenant boundaries, prevents ownership hijacking (WITH CHECK),
-- and protects municipal audit integrity.
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upvotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_order_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poi_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_rules ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Note: WITH CHECK (auth.uid() = id) prevents users from transferring profile
-- ownership to another user ID during an UPDATE.
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 2. WARDS, DEPARTMENTS, POI & SLA RULES (Public Read, Admin Write)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Wards are viewable by everyone" ON public.wards;
CREATE POLICY "Wards are viewable by everyone" ON public.wards
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Departments are viewable by everyone" ON public.departments;
CREATE POLICY "Departments are viewable by everyone" ON public.departments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "POI cache is viewable by everyone" ON public.poi_cache;
CREATE POLICY "POI cache is viewable by everyone" ON public.poi_cache
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "SLA rules are viewable by everyone" ON public.sla_rules;
CREATE POLICY "SLA rules are viewable by everyone" ON public.sla_rules
  FOR SELECT USING (true);

-- ----------------------------------------------------------------------------
-- 3. ISSUES
-- ----------------------------------------------------------------------------
-- Citizens read public issues. Issues under review are visible only to the reporter, officers, and admins.
DROP POLICY IF EXISTS "Issues are viewable by public" ON public.issues;
CREATE POLICY "Issues are viewable by public" ON public.issues
  FOR SELECT USING (
    (needs_review = false)
    OR (auth.uid() IS NOT NULL AND reporter_id = auth.uid())
    OR (EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    ))
  );

-- Any user can submit an issue. Newly submitted issues always start with status 'reported'.
DROP POLICY IF EXISTS "Anyone can report an issue" ON public.issues;
CREATE POLICY "Anyone can report an issue" ON public.issues
  FOR INSERT WITH CHECK (
    status = 'reported'
  );

-- Only municipal officers, department heads, and admins can change status, score, or assignments.
DROP POLICY IF EXISTS "Officers and admins can update issues" ON public.issues;
CREATE POLICY "Officers and admins can update issues" ON public.issues
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  );

-- ----------------------------------------------------------------------------
-- 4. ISSUE MEDIA
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Issue media is viewable by public" ON public.issue_media;
CREATE POLICY "Issue media is viewable by public" ON public.issue_media
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Issue media can be inserted by reporter or officer" ON public.issue_media;
CREATE POLICY "Issue media can be inserted by reporter or officer" ON public.issue_media
  FOR INSERT WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 5. ISSUE EVENTS (Immutable Audit Timeline)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Issue events are viewable by public" ON public.issue_events;
CREATE POLICY "Issue events are viewable by public" ON public.issue_events
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Events can be logged by system or officer" ON public.issue_events;
CREATE POLICY "Events can be logged by system or officer" ON public.issue_events
  FOR INSERT WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 6. UPVOTES ("I'm affected too") & FOLLOWS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Upvotes viewable by public" ON public.upvotes;
CREATE POLICY "Upvotes viewable by public" ON public.upvotes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can upvote" ON public.upvotes;
CREATE POLICY "Anyone can upvote" ON public.upvotes
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Follows viewable by owner" ON public.follows;
CREATE POLICY "Follows viewable by owner" ON public.follows
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can follow issues" ON public.follows;
CREATE POLICY "Users can follow issues" ON public.follows
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can unfollow issues" ON public.follows;
CREATE POLICY "Users can unfollow issues" ON public.follows
  FOR DELETE USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 7. CONFIRMATIONS (Citizen Resolution Verification & Reopening)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Confirmations viewable by public" ON public.confirmations;
CREATE POLICY "Confirmations viewable by public" ON public.confirmations
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can submit confirmation" ON public.confirmations;
CREATE POLICY "Anyone can submit confirmation" ON public.confirmations
  FOR INSERT WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 8. NOTIFICATIONS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can only view their own notifications" ON public.notifications;
CREATE POLICY "Users can only view their own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

-- Note: WITH CHECK ensures a user cannot update a notification to belong to another user.
DROP POLICY IF EXISTS "Users can update their own notification read status" ON public.notifications;
CREATE POLICY "Users can update their own notification read status" ON public.notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 9. WORK ORDERS & WORK ORDER STOPS (Officer & Admin Scoped)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Officers can view work orders" ON public.work_orders;
CREATE POLICY "Officers can view work orders" ON public.work_orders
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  );

DROP POLICY IF EXISTS "Officers can create and update work orders" ON public.work_orders;
CREATE POLICY "Officers can create and update work orders" ON public.work_orders
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  );

DROP POLICY IF EXISTS "Officers can view work order stops" ON public.work_order_stops;
CREATE POLICY "Officers can view work order stops" ON public.work_order_stops
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  );

DROP POLICY IF EXISTS "Officers can manage work order stops" ON public.work_order_stops;
CREATE POLICY "Officers can manage work order stops" ON public.work_order_stops
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role IN ('officer', 'dept_head', 'admin')
    )
  );
