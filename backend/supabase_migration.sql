-- ============================================================
-- CropGuard AI - Supabase Migration (Multi-Tenant)
-- Run this in the Supabase SQL Editor.
-- ============================================================

-- 1. Analyses table
CREATE TABLE IF NOT EXISTS analyses (
    id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    org_id UUID,
    field_id UUID,
    image_path TEXT,
    crop_name TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    top_prediction TEXT,
    confidence DOUBLE PRECISION,
    stress_category TEXT,
    all_predictions JSONB,
    weather_data JSONB,
    soil_data JSONB,
    risk_score DOUBLE PRECISION,
    risk_band TEXT,
    primary_cause TEXT,
    secondary_cause TEXT,
    recommendations JSONB,
    explanation TEXT,
    contributing_factors JSONB,
    analysis_mode TEXT DEFAULT 'full',
    severity_pct DOUBLE PRECISION,
    heatmap_path TEXT,
    growth_stage TEXT,
    ndvi_value DOUBLE PRECISION,
    treatment_plan JSONB,
    economic_loss_estimate JSONB,
    forecast_progression JSONB,
    is_public BOOLEAN DEFAULT false,
    shared_with UUID[] DEFAULT ARRAY[]::UUID[]
);

-- Add columns if upgrading from earlier schema
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS org_id UUID;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS field_id UUID;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS severity_pct DOUBLE PRECISION;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS heatmap_path TEXT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS growth_stage TEXT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS ndvi_value DOUBLE PRECISION;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS treatment_plan JSONB;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS economic_loss_estimate JSONB;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS forecast_progression JSONB;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT false;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS shared_with UUID[] DEFAULT ARRAY[]::UUID[];

CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON analyses (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analyses_user_id ON analyses (user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_org_id ON analyses (org_id);
CREATE INDEX IF NOT EXISTS idx_analyses_field_id ON analyses (field_id);

-- 2. Organizations (farms/workspaces)
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    name TEXT NOT NULL,
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    default_currency TEXT DEFAULT 'USD',
    locale TEXT DEFAULT 'en'
);

CREATE TABLE IF NOT EXISTS organization_members (
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer', 'agronomist', 'admin')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (org_id, user_id)
);

-- 3. Fields (polygon boundaries for farm fields)
CREATE TABLE IF NOT EXISTS fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    crop_name TEXT,
    planting_date DATE,
    expected_harvest_date DATE,
    area_hectares DOUBLE PRECISION,
    center_lat DOUBLE PRECISION,
    center_lon DOUBLE PRECISION,
    boundary_geojson JSONB,
    current_growth_stage TEXT,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_fields_org_id ON fields (org_id);

-- 4. Collaboration: comments on analyses
CREATE TABLE IF NOT EXISTS analysis_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    annotation_geojson JSONB
);

CREATE INDEX IF NOT EXISTS idx_analysis_comments_analysis ON analysis_comments (analysis_id);

-- 4b. Chat messages (LLM chat grounded on an analysis)
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_analysis ON chat_messages (analysis_id, created_at);
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "chat_messages_rw" ON chat_messages;
CREATE POLICY "chat_messages_rw" ON chat_messages FOR ALL USING (
    analysis_id IN (SELECT id FROM analyses)
) WITH CHECK (
    analysis_id IN (SELECT id FROM analyses)
);

-- 5. Alert subscriptions
CREATE TABLE IF NOT EXISTS alert_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    email TEXT,
    phone TEXT,
    channels TEXT[] DEFAULT ARRAY['email']::TEXT[],
    humidity_threshold DOUBLE PRECISION DEFAULT 90.0,
    risk_threshold DOUBLE PRECISION DEFAULT 70.0,
    enabled BOOLEAN DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_alerts_user ON alert_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_field ON alert_subscriptions (field_id);

-- 6. API keys for programmatic access
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    key_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    last_used_at TIMESTAMPTZ,
    rate_limit_per_min INT DEFAULT 60,
    revoked BOOLEAN DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys (user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys (key_hash);

-- 7. Batch jobs (for bulk/drone uploads)
CREATE TABLE IF NOT EXISTS batch_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_id UUID REFERENCES fields(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    total_images INT NOT NULL DEFAULT 0,
    processed_images INT NOT NULL DEFAULT 0,
    failed_images INT NOT NULL DEFAULT 0,
    aggregate_result JSONB,
    error TEXT
);

-- 8. RLS policies
ALTER TABLE analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_jobs ENABLE ROW LEVEL SECURITY;

-- Drop old public policies if they exist
DROP POLICY IF EXISTS "Allow public read" ON analyses;
DROP POLICY IF EXISTS "Allow public insert" ON analyses;
DROP POLICY IF EXISTS "Allow public delete" ON analyses;
DROP POLICY IF EXISTS "Allow public update" ON analyses;

-- Analyses: owner, shared users, org members, or legacy public (user_id IS NULL)
CREATE POLICY "analyses_select" ON analyses FOR SELECT USING (
    user_id IS NULL
    OR user_id = auth.uid()
    OR is_public = true
    OR auth.uid() = ANY(shared_with)
    OR (org_id IS NOT NULL AND org_id IN (
        SELECT org_id FROM organization_members WHERE user_id = auth.uid()
    ))
);
CREATE POLICY "analyses_insert" ON analyses FOR INSERT WITH CHECK (
    user_id = auth.uid() OR user_id IS NULL
);
CREATE POLICY "analyses_update" ON analyses FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "analyses_delete" ON analyses FOR DELETE USING (user_id = auth.uid());

-- Organizations: members can read, only owner writes
CREATE POLICY "orgs_select" ON organizations FOR SELECT USING (
    owner_id = auth.uid()
    OR id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid())
);
CREATE POLICY "orgs_insert" ON organizations FOR INSERT WITH CHECK (owner_id = auth.uid());
CREATE POLICY "orgs_update" ON organizations FOR UPDATE USING (owner_id = auth.uid());
CREATE POLICY "orgs_delete" ON organizations FOR DELETE USING (owner_id = auth.uid());

CREATE POLICY "org_members_select" ON organization_members FOR SELECT USING (
    user_id = auth.uid()
    OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
);
CREATE POLICY "org_members_insert" ON organization_members FOR INSERT WITH CHECK (
    org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
);
CREATE POLICY "org_members_delete" ON organization_members FOR DELETE USING (
    org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
);

-- Fields: org members
CREATE POLICY "fields_select" ON fields FOR SELECT USING (
    org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid())
    OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
);
CREATE POLICY "fields_all" ON fields FOR ALL USING (
    org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid() AND role IN ('admin', 'farmer'))
    OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
);

-- Comments: anyone who can see the parent analysis
CREATE POLICY "comments_select" ON analysis_comments FOR SELECT USING (
    analysis_id IN (SELECT id FROM analyses)
);
CREATE POLICY "comments_insert" ON analysis_comments FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "comments_delete" ON analysis_comments FOR DELETE USING (user_id = auth.uid());

-- Alerts, api_keys, batch_jobs: owner-only
CREATE POLICY "alerts_all" ON alert_subscriptions FOR ALL USING (user_id = auth.uid());
CREATE POLICY "api_keys_all" ON api_keys FOR ALL USING (user_id = auth.uid());
CREATE POLICY "batch_jobs_all" ON batch_jobs FOR ALL USING (user_id = auth.uid());

-- 9. Storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('crop-images', 'crop-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read crop images" ON storage.objects;
DROP POLICY IF EXISTS "Public upload crop images" ON storage.objects;
DROP POLICY IF EXISTS "Public delete crop images" ON storage.objects;

CREATE POLICY "crop_images_read" ON storage.objects FOR SELECT
    USING (bucket_id = 'crop-images');
CREATE POLICY "crop_images_insert" ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'crop-images' AND (auth.uid() IS NOT NULL OR true));
CREATE POLICY "crop_images_delete" ON storage.objects FOR DELETE
    USING (bucket_id = 'crop-images' AND auth.uid() IS NOT NULL);
