-- NagrikOne Scoring Functions & Spatial Procedures
-- Mirrors /src/lib/scoring.ts exactly

-- 1. Helper function to get category weight
CREATE OR REPLACE FUNCTION public.get_category_weight(cat TEXT)
RETURNS NUMERIC AS $$
BEGIN
  RETURN CASE cat
    WHEN 'open_manhole' THEN 1.0
    WHEN 'pothole' THEN 0.8
    WHEN 'water_leak' THEN 0.7
    WHEN 'waterlogging' THEN 0.7
    WHEN 'fallen_tree' THEN 0.7
    WHEN 'streetlight' THEN 0.6
    WHEN 'garbage' THEN 0.6
    WHEN 'drain_blockage' THEN 0.6
    WHEN 'footpath' THEN 0.5
    WHEN 'road_marking' THEN 0.4
    ELSE 0.4
  END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 2. Helper function to get severity multiplier
CREATE OR REPLACE FUNCTION public.get_severity_multiplier(sev TEXT)
RETURNS NUMERIC AS $$
BEGIN
  RETURN CASE sev
    WHEN 'minor' THEN 0.4
    WHEN 'moderate' THEN 0.7
    WHEN 'dangerous' THEN 1.0
    ELSE 0.4
  END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 3. Core Priority Calculation Function
CREATE OR REPLACE FUNCTION public.compute_priority(target_issue_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_issue RECORD;
  v_ward RECORD;
  v_cat_weight NUMERIC;
  v_user_mult NUMERIC;
  v_final_mult NUMERIC;
  v_severity_score INTEGER := 0;
  
  v_loc_score INTEGER := 0;
  v_has_school BOOLEAN := FALSE;
  v_has_road BOOLEAN := FALSE;
  v_has_bus BOOLEAN := FALSE;
  v_has_market BOOLEAN := FALSE;
  v_density_pts INTEGER := 0;
  
  v_unique_reporters INTEGER := 1;
  v_upvotes_count INTEGER := 0;
  v_freq_score INTEGER := 0;
  
  v_days_open INTEGER := 0;
  v_age_score INTEGER := 0;
  
  v_equity_score INTEGER := 0;
  v_reopen_score INTEGER := 0;
  
  v_total_score INTEGER := 0;
  v_band TEXT := 'Low';
  v_breakdown JSONB;
BEGIN
  -- Fetch issue
  SELECT * INTO v_issue FROM public.issues WHERE id = target_issue_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  -- Fetch ward
  SELECT * INTO v_ward FROM public.wards WHERE id = v_issue.ward_id;

  -- 1. Severity Score (max 30)
  v_cat_weight := public.get_category_weight(v_issue.category);
  v_user_mult := public.get_severity_multiplier(v_issue.severity_user);
  v_final_mult := v_user_mult;

  -- Blend 50/50 if AI suggests different severity and no category mismatch
  IF v_issue.severity_ai IS NOT NULL AND v_issue.category_match != 'mismatch' AND v_issue.severity_ai != v_issue.severity_user THEN
    v_final_mult := 0.5 * v_user_mult + 0.5 * public.get_severity_multiplier(v_issue.severity_ai);
  END IF;

  v_severity_score := ROUND(v_cat_weight * v_final_mult * 30);

  -- 2. Location Criticality (max 25)
  -- School/hospital within 200m (+10)
  SELECT EXISTS(
    SELECT 1 FROM public.poi_cache 
    WHERE type IN ('school', 'hospital') 
      AND ST_DWithin(geog, v_issue.geog, 200)
  ) INTO v_has_school;
  IF v_has_school THEN v_loc_score := v_loc_score + 10; END IF;

  -- Arterial road within 35m (+7)
  SELECT EXISTS(
    SELECT 1 FROM public.poi_cache 
    WHERE type = 'arterial_road' 
      AND ST_DWithin(geog, v_issue.geog, 35)
  ) INTO v_has_road;
  IF v_has_road THEN v_loc_score := v_loc_score + 7; END IF;

  -- Bus stop within 100m (+3)
  SELECT EXISTS(
    SELECT 1 FROM public.poi_cache 
    WHERE type = 'bus_stop' 
      AND ST_DWithin(geog, v_issue.geog, 100)
  ) INTO v_has_bus;
  IF v_has_bus THEN v_loc_score := v_loc_score + 3; END IF;

  -- Market within 150m (+3)
  SELECT EXISTS(
    SELECT 1 FROM public.poi_cache 
    WHERE type = 'market' 
      AND ST_DWithin(geog, v_issue.geog, 150)
  ) INTO v_has_market;
  IF v_has_market THEN v_loc_score := v_loc_score + 3; END IF;

  -- Ward density points inside location factor
  IF v_ward.density_band = 'high' THEN
    v_density_pts := 2;
  ELSIF v_ward.density_band = 'medium' THEN
    v_density_pts := 1;
  ELSE
    v_density_pts := 0;
  END IF;
  v_loc_score := v_loc_score + v_density_pts;
  IF v_loc_score > 25 THEN v_loc_score := 25; END IF;

  -- 3. Frequency Score (max 25)
  SELECT COUNT(*) INTO v_upvotes_count FROM public.upvotes WHERE issue_id = target_issue_id;
  v_unique_reporters := 1 + v_upvotes_count;
  
  IF v_unique_reporters = 1 THEN
    v_freq_score := 0;
  ELSIF v_unique_reporters <= 3 THEN
    v_freq_score := 10;
  ELSIF v_unique_reporters <= 6 THEN
    v_freq_score := 18;
  ELSE
    v_freq_score := 25;
  END IF;

  -- 4. Age Score (max 20)
  v_days_open := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - v_issue.created_at)) / 86400)::INTEGER);
  v_age_score := LEAST(20, v_days_open);

  -- 5. Equity Adjustment (max 10)
  -- If ward reports_per_1000 is low and old infrastructure or high road risk is present
  IF v_ward.reports_per_1000 < 5 AND (v_ward.old_infra OR v_has_road OR v_has_school) THEN
    v_equity_score := 5;
  ELSE
    v_equity_score := 0;
  END IF;

  -- 6. Reopen Boost (max 10)
  v_reopen_score := LEAST(10, COALESCE(v_issue.reopen_count, 0) * 5);

  -- Total Score
  v_total_score := LEAST(100, v_severity_score + v_loc_score + v_freq_score + v_age_score + v_equity_score + v_reopen_score);

  IF v_total_score >= 70 THEN
    v_band := 'High';
  ELSIF v_total_score >= 40 THEN
    v_band := 'Medium';
  ELSE
    v_band := 'Low';
  END IF;

  -- JSON Breakdown
  v_breakdown := jsonb_build_object(
    'severity', v_severity_score,
    'location', v_loc_score,
    'frequency', v_freq_score,
    'age', v_age_score,
    'equity', v_equity_score,
    'reopen', v_reopen_score,
    'total', v_total_score,
    'band', v_band
  );

  -- Update Issue
  UPDATE public.issues SET
    score = v_total_score,
    score_breakdown = v_breakdown
  WHERE id = target_issue_id;

  RETURN v_total_score;
END;
$$ LANGUAGE plpgsql;

-- 4. Duplicate Finder
CREATE OR REPLACE FUNCTION public.find_duplicates(
  p_point GEOGRAPHY,
  p_category TEXT,
  p_radius_meters NUMERIC DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  category TEXT,
  status TEXT,
  score INTEGER,
  address TEXT,
  distance_meters NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.category,
    i.status,
    i.score,
    i.address,
    ROUND(ST_Distance(i.geog, p_point)::NUMERIC, 1) AS distance_meters
  FROM public.issues i
  WHERE i.category = p_category
    AND i.status NOT IN ('resolved')
    AND i.parent_issue_id IS NULL
    AND ST_DWithin(i.geog, p_point, p_radius_meters)
  ORDER BY distance_meters ASC
  LIMIT 3;
END;
$$ LANGUAGE plpgsql;

-- 5. Merge Issue Procedure
CREATE OR REPLACE FUNCTION public.merge_issue(
  p_parent_id UUID,
  p_child_id UUID
)
RETURNS VOID AS $$
BEGIN
  -- Mark child as duplicate pointing to parent
  UPDATE public.issues SET
    parent_issue_id = p_parent_id,
    status = 'resolved'
  WHERE id = p_child_id;

  -- Transfer child media as support media to parent
  UPDATE public.issue_media SET
    issue_id = p_parent_id,
    kind = 'support'
  WHERE issue_id = p_child_id;

  -- Add an upvote to parent representing child reporter
  INSERT INTO public.upvotes (issue_id, device_hash)
  VALUES (p_parent_id, 'merged_' || p_child_id::text)
  ON CONFLICT DO NOTHING;

  -- Recompute parent priority score
  PERFORM public.compute_priority(p_parent_id);

  -- Log event in parent timeline
  INSERT INTO public.issue_events (issue_id, role, type, note)
  VALUES (p_parent_id, 'system', 'duplicate_merged', 'Duplicate report merged. Priority score increased.');
END;
$$ LANGUAGE plpgsql;

-- 6. SLA Auto Escalation Procedure
CREATE OR REPLACE FUNCTION public.escalate_overdue()
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER := 0;
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT id, escalation_level, category FROM public.issues
    WHERE status IN ('reported', 'verified', 'assigned', 'in_progress')
      AND sla_due_at IS NOT NULL
      AND sla_due_at < NOW()
      AND escalation_level < 3
  LOOP
    UPDATE public.issues SET
      escalation_level = escalation_level + 1
    WHERE id = v_rec.id;

    INSERT INTO public.issue_events (issue_id, role, type, note)
    VALUES (
      v_rec.id, 
      'system', 
      'sla_escalated', 
      'SLA breached. Escalated to Level ' || (v_rec.escalation_level + 1)::text
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- 7. Check Duplicates Procedure (Section 4 & 5)
CREATE OR REPLACE FUNCTION public.check_duplicates(
  p_lat NUMERIC,
  p_lng NUMERIC,
  p_category TEXT,
  p_radius_meters NUMERIC DEFAULT 100
)
RETURNS TABLE (
  id UUID,
  category TEXT,
  status TEXT,
  score INTEGER,
  address TEXT,
  distance_m NUMERIC,
  photo_url TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.category,
    i.status,
    i.score,
    i.address,
    ROUND(ST_Distance(i.geog, ST_MakePoint(p_lng, p_lat)::geography)::NUMERIC, 1) AS distance_m,
    (SELECT m.url FROM public.issue_media m WHERE m.issue_id = i.id AND m.kind = 'before' LIMIT 1) AS photo_url
  FROM public.issues i
  WHERE i.category = p_category
    AND i.status NOT IN ('resolved')
    AND i.parent_issue_id IS NULL
    AND ST_DWithin(i.geog, ST_MakePoint(p_lng, p_lat)::geography, p_radius_meters)
  ORDER BY distance_m ASC
  LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Backward Compatibility Views (reports & status_history)
CREATE OR REPLACE VIEW public.reports AS
SELECT 
  id,
  issue_id,
  url AS photo_url,
  lat,
  lng,
  created_at
FROM public.issue_media;

CREATE OR REPLACE VIEW public.status_history AS
SELECT 
  id,
  issue_id,
  type AS status,
  note,
  created_at
FROM public.issue_events;
