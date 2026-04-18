-- ============================================================
-- CropGuard AI - Wave 4 Migration
-- NDVI, Batch Upload, Job Queue, Disease Forecast, SAM Segmentation
-- Run AFTER supabase_migration_v3.sql.
-- ============================================================

-- ============================================================
-- 1. FIELD NDVI HISTORY (Satellite)
-- ============================================================

CREATE TABLE IF NOT EXISTS field_ndvi_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
    captured_at DATE NOT NULL,
    mean_ndvi NUMERIC,
    std_ndvi NUMERIC,
    cloud_cover NUMERIC,
    zscore NUMERIC,
    baseline_ndvi NUMERIC,
    raster_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(field_id, captured_at)
);
CREATE INDEX IF NOT EXISTS idx_ndvi_field_date ON field_ndvi_history(field_id, captured_at DESC);

ALTER TABLE field_ndvi_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ndvi_field_owner" ON field_ndvi_history;
CREATE POLICY "ndvi_field_owner" ON field_ndvi_history FOR ALL
    USING (field_id IN (
        SELECT f.id FROM fields f JOIN farms fa ON fa.id = f.farm_id
        WHERE fa.user_id = auth.uid()
    ))
    WITH CHECK (field_id IN (
        SELECT f.id FROM fields f JOIN farms fa ON fa.id = f.farm_id
        WHERE fa.user_id = auth.uid()
    ));

-- Flag for indoor / greenhouse (no NDVI)
ALTER TABLE fields ADD COLUMN IF NOT EXISTS is_greenhouse BOOLEAN NOT NULL DEFAULT false;

-- ============================================================
-- 2. BATCHES
-- ============================================================

CREATE TABLE IF NOT EXISTS batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_id UUID REFERENCES fields(id) ON DELETE SET NULL,
    name TEXT,
    total_images INT NOT NULL DEFAULT 0,
    processed_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'queued', -- queued | processing | completed | failed
    summary JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_batches_user ON batches(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);

ALTER TABLE batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "batches_owner" ON batches;
CREATE POLICY "batches_owner" ON batches FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Link analyses to a batch
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES batches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_analyses_batch ON analyses(batch_id) WHERE batch_id IS NOT NULL;

-- Analysis status for async pipelines (batch + segmentation)
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS processing_status TEXT DEFAULT 'complete'; -- pending | processing | complete | failed

-- ============================================================
-- 3. JOB QUEUE (DB-backed, no Redis required)
-- ============================================================

CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'queued', -- queued | running | done | failed
    priority INT NOT NULL DEFAULT 0,
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 2,
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT now(),
    locked_by TEXT,
    locked_until TIMESTAMPTZ,
    result JSONB,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_jobs_dispatch ON jobs(status, scheduled_for) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_jobs_kind ON jobs(kind, status);

-- No RLS — jobs are internal infra; service role only (skip RLS or reserve for admin).
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "jobs_no_access" ON jobs;
CREATE POLICY "jobs_no_access" ON jobs FOR ALL USING (false) WITH CHECK (false);

-- ============================================================
-- 4. DISEASE FORECAST CACHE
-- ============================================================

CREATE TABLE IF NOT EXISTS disease_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    payload JSONB NOT NULL,
    UNIQUE(analysis_id)
);
CREATE INDEX IF NOT EXISTS idx_forecasts_generated ON disease_forecasts(generated_at DESC);

ALTER TABLE disease_forecasts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "forecasts_owner" ON disease_forecasts;
CREATE POLICY "forecasts_owner" ON disease_forecasts FOR ALL
    USING (analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid()))
    WITH CHECK (analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid()));

-- ============================================================
-- 5. SAM SEGMENTATION RESULTS (columns appended to analyses)
-- ============================================================

ALTER TABLE analyses ADD COLUMN IF NOT EXISTS leaf_count INT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS lesion_count INT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS severity_precise NUMERIC;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS segmentation_url TEXT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS segmentation_status TEXT DEFAULT 'none'; -- none | pending | ready | failed
