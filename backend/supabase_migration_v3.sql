-- ============================================================
-- CropGuard AI - Wave 3 Migration
-- Alerts, Treatment Plans, Collaboration
-- Run AFTER supabase_migration_v2.sql.
-- ============================================================

-- ============================================================
-- 1. ALERTS
-- ============================================================

CREATE TABLE IF NOT EXISTS alert_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
    rule_type TEXT NOT NULL,
    thresholds JSONB NOT NULL DEFAULT '{}'::jsonb,
    channels JSONB NOT NULL DEFAULT '["email"]'::jsonb,
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_alert_rules_user ON alert_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_alert_rules_field ON alert_rules(field_id);
CREATE INDEX IF NOT EXISTS idx_alert_rules_enabled ON alert_rules(enabled) WHERE enabled = true;

ALTER TABLE alert_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "alert_rules_owner" ON alert_rules;
CREATE POLICY "alert_rules_owner" ON alert_rules FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


CREATE TABLE IF NOT EXISTS alerts_fired (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID REFERENCES alert_rules(id) ON DELETE CASCADE,
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    rule_type TEXT,
    severity TEXT,
    message TEXT,
    trigger_date DATE,
    fired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_alerts_fired_user ON alerts_fired(user_id, fired_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_fired_field ON alerts_fired(field_id, fired_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_fired_unack ON alerts_fired(user_id) WHERE acknowledged_at IS NULL;

ALTER TABLE alerts_fired ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "alerts_fired_owner" ON alerts_fired;
CREATE POLICY "alerts_fired_owner" ON alerts_fired FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


CREATE TABLE IF NOT EXISTS push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth_key TEXT NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (endpoint)
);
CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions(user_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_subs_owner" ON push_subscriptions;
CREATE POLICY "push_subs_owner" ON push_subscriptions FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================
-- 2. TREATMENT APPLICATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS treatment_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    analysis_id TEXT REFERENCES analyses(id) ON DELETE SET NULL,
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    treatment_name TEXT NOT NULL,
    active_ingredient TEXT,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    dosage_applied TEXT,
    area_hectares NUMERIC,
    cost_usd NUMERIC,
    operator TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_treat_apps_field ON treatment_applications(field_id, applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_treat_apps_user ON treatment_applications(user_id, applied_at DESC);

ALTER TABLE treatment_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "treat_apps_owner" ON treatment_applications;
CREATE POLICY "treat_apps_owner" ON treatment_applications FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================
-- 3. COLLABORATION
-- ============================================================

CREATE TABLE IF NOT EXISTS farm_members (
    farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'agronomist', 'viewer')),
    invited_email TEXT,
    invited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ,
    PRIMARY KEY (farm_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_farm_members_user ON farm_members(user_id);

ALTER TABLE farm_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "farm_members_read" ON farm_members;
CREATE POLICY "farm_members_read" ON farm_members FOR SELECT USING (
    user_id = auth.uid()
    OR farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid())
);
DROP POLICY IF EXISTS "farm_members_owner_write" ON farm_members;
CREATE POLICY "farm_members_owner_write" ON farm_members FOR ALL USING (
    farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid())
) WITH CHECK (
    farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid())
);


CREATE TABLE IF NOT EXISTS comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    annotations JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_comments_analysis ON comments(analysis_id, created_at DESC);

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "comments_read" ON comments;
-- Readable by: analysis owner OR farm_members of the field's farm.
CREATE POLICY "comments_read" ON comments FOR SELECT USING (
    analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid())
    OR analysis_id IN (
        SELECT a.id FROM analyses a
        JOIN fields f ON f.id = a.field_id
        JOIN farm_members fm ON fm.farm_id = f.farm_id
        WHERE fm.user_id = auth.uid() AND fm.accepted_at IS NOT NULL
    )
);
DROP POLICY IF EXISTS "comments_write" ON comments;
CREATE POLICY "comments_write" ON comments FOR INSERT WITH CHECK (
    user_id = auth.uid() AND (
        analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid())
        OR analysis_id IN (
            SELECT a.id FROM analyses a
            JOIN fields f ON f.id = a.field_id
            JOIN farm_members fm ON fm.farm_id = f.farm_id
            WHERE fm.user_id = auth.uid() AND fm.accepted_at IS NOT NULL
        )
    )
);
DROP POLICY IF EXISTS "comments_delete_self" ON comments;
CREATE POLICY "comments_delete_self" ON comments FOR DELETE USING (user_id = auth.uid());


CREATE TABLE IF NOT EXISTS share_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ,
    view_count INT NOT NULL DEFAULT 0,
    revoked BOOLEAN NOT NULL DEFAULT false,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_share_links_token ON share_links(token);
CREATE INDEX IF NOT EXISTS idx_share_links_analysis ON share_links(analysis_id);

ALTER TABLE share_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "share_links_owner" ON share_links;
CREATE POLICY "share_links_owner" ON share_links FOR ALL USING (
    analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid())
) WITH CHECK (
    analysis_id IN (SELECT id FROM analyses WHERE user_id = auth.uid())
);


-- ============================================================
-- 4. Extend analyses visibility to farm members
-- ============================================================

DROP POLICY IF EXISTS "analyses_read" ON analyses;
CREATE POLICY "analyses_read" ON analyses FOR SELECT USING (
    user_id = auth.uid()
    OR user_id IS NULL
    OR (field_id IS NOT NULL AND field_id IN (
        SELECT f.id FROM fields f
        JOIN farm_members fm ON fm.farm_id = f.farm_id
        WHERE fm.user_id = auth.uid() AND fm.accepted_at IS NOT NULL
    ))
);
