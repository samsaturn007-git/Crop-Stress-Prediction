-- ============================================================
-- Phase 2 — Stress Forecast API & Alert Framework
-- ============================================================
-- Adds persistence for lead-time abiotic-stress (heat / water / waterlog)
-- forecasts and the alerts fired from them. Both tables are append-only —
-- they exist for backtesting against actuals and for the in-app alert feed.

-- ------------------------------------------------------------
-- Stress forecast history (every call persists one row for later eval).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stress_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    lead_hours INT NOT NULL,
    heat_prob NUMERIC NOT NULL,
    water_prob NUMERIC NOT NULL,
    waterlog_prob NUMERIC NOT NULL,
    confidence NUMERIC,
    top_drivers JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_version TEXT,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stress_forecasts_generated
    ON stress_forecasts(generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_stress_forecasts_loc
    ON stress_forecasts(latitude, longitude);

ALTER TABLE stress_forecasts ENABLE ROW LEVEL SECURITY;
-- Server-only writes (service role bypasses RLS). Readers access via the API.
DROP POLICY IF EXISTS "stress_forecasts_no_access" ON stress_forecasts;
CREATE POLICY "stress_forecasts_no_access" ON stress_forecasts FOR ALL
    USING (false) WITH CHECK (false);

-- ------------------------------------------------------------
-- Fired stress alerts (dedup key: location_key + fired_at window).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stress_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_key TEXT NOT NULL,        -- "{lat3}:{lon3}" canonical key
    user_id UUID,
    field_id UUID,
    stress_type TEXT NOT NULL,         -- heat | water | waterlog
    probability NUMERIC NOT NULL,
    lead_hours INT NOT NULL,
    payload JSONB NOT NULL,
    acknowledged_at TIMESTAMPTZ,
    fired_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stress_alerts_loc_fired
    ON stress_alerts(location_key, fired_at DESC);
CREATE INDEX IF NOT EXISTS idx_stress_alerts_user_fired
    ON stress_alerts(user_id, fired_at DESC);

ALTER TABLE stress_alerts ENABLE ROW LEVEL SECURITY;
-- Owners can read their own alerts; anon rows (user_id IS NULL) are readable
-- by anyone authenticated (poller fallback when no user is attached).
DROP POLICY IF EXISTS "stress_alerts_owner_read" ON stress_alerts;
CREATE POLICY "stress_alerts_owner_read" ON stress_alerts FOR SELECT
    USING (user_id = auth.uid() OR user_id IS NULL);

DROP POLICY IF EXISTS "stress_alerts_owner_ack" ON stress_alerts;
CREATE POLICY "stress_alerts_owner_ack" ON stress_alerts FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
