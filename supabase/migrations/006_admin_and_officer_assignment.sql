-- ============================================================================
-- NagrikOne Migration: 006_admin_and_officer_assignment.sql
-- Admin Role Support & Department-Ward Officer Matching
-- ============================================================================
-- 1. Adds department_id to public.profiles referencing public.departments(id).
-- 2. Enables matching officers by department_id and ward_id for issue assignment.
-- 3. Adds indexes for fast assigned queue querying by officer and admin.
-- ============================================================================

-- Add nullable department_id to profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL;

-- Indexes for department and ward matching
CREATE INDEX IF NOT EXISTS idx_profiles_dept_ward ON public.profiles(department_id, ward_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- Ensure index on issues(assigned_to) and issues(assigned_dept)
CREATE INDEX IF NOT EXISTS idx_issues_assigned_to ON public.issues(assigned_to);
CREATE INDEX IF NOT EXISTS idx_issues_assigned_dept ON public.issues(assigned_dept);
