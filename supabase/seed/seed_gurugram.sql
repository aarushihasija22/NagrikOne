-- NagrikOne Gurugram Seed Data
-- 4 Wards, 3 Departments, POI Cache (Schools, Roads, Bus Stops, Markets),
-- SLA Rules, Demo Profiles, and 50 Issues with Clusters + Worked Example (73 score)

-- 1. Departments
INSERT INTO public.departments (id, name, categories) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Roads & Infrastructure', ARRAY['pothole', 'footpath', 'road_marking', 'open_manhole']),
  ('22222222-2222-2222-2222-222222222222', 'Sanitation & Drainage', ARRAY['garbage', 'drain_blockage']),
  ('33333333-3333-3333-3333-333333333333', 'Public Utilities', ARRAY['streetlight', 'water_leak', 'waterlogging', 'fallen_tree', 'other'])
ON CONFLICT (id) DO NOTHING;

-- 2. Wards (Gurugram)
INSERT INTO public.wards (id, name, population_sim, reports_per_1000, old_infra, density_band, geom) VALUES
  ('a1111111-1111-1111-1111-111111111111', 'Ward 12 - DLF Phase 4', 65000, 3.8, false, 'high', 
    ST_GeomFromText('POLYGON((77.075 28.460, 77.095 28.460, 77.095 28.480, 77.075 28.480, 77.075 28.460))', 4326)),
  ('a2222222-2222-2222-2222-222222222222', 'Ward 15 - Sector 29', 52000, 18.5, false, 'high',
    ST_GeomFromText('POLYGON((77.055 28.460, 77.075 28.460, 77.075 28.480, 77.055 28.480, 77.055 28.460))', 4326)),
  ('a3333333-3333-3333-3333-333333333333', 'Ward 18 - Sushant Lok 1', 48000, 8.4, false, 'medium',
    ST_GeomFromText('POLYGON((77.065 28.445, 77.090 28.445, 77.090 28.460, 77.065 28.460, 77.065 28.445))', 4326)),
  ('a4444444-4444-4444-4444-444444444444', 'Ward 22 - Old Gurugram', 82000, 2.1, true, 'medium',
    ST_GeomFromText('POLYGON((77.020 28.445, 77.050 28.445, 77.050 28.475, 77.020 28.475, 77.020 28.445))', 4326))
ON CONFLICT (id) DO NOTHING;

-- 3. POI Cache (Schools, Hospitals, Arterial Roads, Bus Stops, Markets)
INSERT INTO public.poi_cache (id, cell, type, name, geog) VALUES
  (gen_random_uuid(), 'gurugram_center', 'school', 'The Shri Ram School', ST_MakePoint(77.0862, 28.4715)::geography),
  (gen_random_uuid(), 'gurugram_center', 'school', 'DPS Sushant Lok', ST_MakePoint(77.0760, 28.4550)::geography),
  (gen_random_uuid(), 'gurugram_center', 'hospital', 'Fortis Memorial Research Institute', ST_MakePoint(77.0725, 28.4635)::geography),
  (gen_random_uuid(), 'gurugram_center', 'hospital', 'Max Hospital Gurugram', ST_MakePoint(77.0780, 28.4590)::geography),
  (gen_random_uuid(), 'gurugram_center', 'arterial_road', 'Mehrauli-Gurgaon Road (MG Road)', ST_MakePoint(77.0820, 28.4780)::geography),
  (gen_random_uuid(), 'gurugram_center', 'arterial_road', 'Golf Course Road (Arterial)', ST_MakePoint(77.0871, 28.4720)::geography),
  (gen_random_uuid(), 'gurugram_center', 'bus_stop', 'IFFCO Chowk Bus Stop', ST_MakePoint(77.0710, 28.4720)::geography),
  (gen_random_uuid(), 'gurugram_center', 'bus_stop', 'Huda City Centre Terminal', ST_MakePoint(77.0730, 28.4595)::geography),
  (gen_random_uuid(), 'gurugram_center', 'market', 'Galleria Market DLF-IV', ST_MakePoint(77.0815, 28.4675)::geography),
  (gen_random_uuid(), 'gurugram_center', 'market', 'Sector 29 Food Hub', ST_MakePoint(77.0635, 28.4685)::geography)
ON CONFLICT DO NOTHING;

-- 4. SLA Rules (Hours to resolve)
INSERT INTO public.sla_rules (category, band, hours) VALUES
  ('open_manhole', 'High', 24),
  ('pothole', 'High', 48),
  ('waterlogging', 'High', 48),
  ('water_leak', 'High', 48),
  ('fallen_tree', 'High', 48),
  ('streetlight', 'High', 48),
  ('garbage', 'High', 48),
  ('drain_blockage', 'High', 48),
  ('footpath', 'High', 72),
  ('road_marking', 'High', 72),
  ('other', 'High', 72),
  ('pothole', 'Medium', 168),
  ('garbage', 'Medium', 168),
  ('streetlight', 'Medium', 168),
  ('pothole', 'Low', 720),
  ('garbage', 'Low', 720),
  ('streetlight', 'Low', 720)
ON CONFLICT (category, band) DO NOTHING;

-- 5. WORKED EXAMPLE ISSUE (Exact 73 Score)
-- Dangerous Pothole (24) on Arterial Road (7), 120m from School (10), High density ward (2) => Location = 19
-- 6 unique reports (18), open 7 days (7), equity adjustment (5) => Total = 73 (High)
INSERT INTO public.issues (
  id, category, severity_user, severity_ai, category_ai, category_ai_conf, category_match,
  photo_verdict, description, geog, address, ward_id, status, score,
  score_breakdown, reporter_id, device_hash, is_anonymous, location_source,
  location_verified, needs_review, assigned_dept, reopen_count, created_at
) VALUES (
  '00000000-0000-0000-0000-000000000073',
  'pothole',
  'dangerous',
  'dangerous',
  'pothole',
  0.94,
  'match',
  'pass',
  'Deep dangerous pothole right in front of school gate on main road. Immediate risk to morning school buses.',
  ST_MakePoint(77.0871, 28.4722)::geography,
  'Near The Shri Ram School, DLF Phase 4, Gurugram',
  'a1111111-1111-1111-1111-111111111111',
  'assigned',
  73,
  '{"age": 7, "band": "High", "total": 73, "equity": 5, "reopen": 0, "severity": 24, "frequency": 18, "location": 19}'::jsonb,
  NULL,
  'demo_reporter_worked_example',
  false,
  'exif',
  true,
  false,
  '11111111-1111-1111-1111-111111111111',
  0,
  NOW() - INTERVAL '7 days'
) ON CONFLICT (id) DO UPDATE SET score = 73;

-- Worked Example Media (Pothole seed photo)
INSERT INTO public.issue_media (issue_id, kind, url, lat, lng, taken_at)
VALUES (
  '00000000-0000-0000-0000-000000000073',
  'before',
  '/seed/photos/pothole.jpg',
  28.4722,
  77.0871,
  NOW() - INTERVAL '7 days'
) ON CONFLICT DO NOTHING;

-- Worked Example 5 Supporting Upvotes (Total 6 reports)
INSERT INTO public.upvotes (issue_id, device_hash) VALUES
  ('00000000-0000-0000-0000-000000000073', 'seed_citizen_1'),
  ('00000000-0000-0000-0000-000000000073', 'seed_citizen_2'),
  ('00000000-0000-0000-0000-000000000073', 'seed_citizen_3'),
  ('00000000-0000-0000-0000-000000000073', 'seed_citizen_4'),
  ('00000000-0000-0000-0000-000000000073', 'seed_citizen_5')
ON CONFLICT DO NOTHING;

-- Worked Example Audit Timeline
INSERT INTO public.issue_events (issue_id, role, type, note, created_at) VALUES
  ('00000000-0000-0000-0000-000000000073', 'citizen', 'reported', 'Issue submitted with verified photo proof.', NOW() - INTERVAL '7 days'),
  ('00000000-0000-0000-0000-000000000073', 'system', 'verified', 'AI photo validation passed with 94% confidence. Photo matches category.', NOW() - INTERVAL '7 days'),
  ('00000000-0000-0000-0000-000000000073', 'officer', 'assigned', 'Assigned to Roads & Infrastructure department.', NOW() - INTERVAL '5 days')
ON CONFLICT DO NOTHING;
