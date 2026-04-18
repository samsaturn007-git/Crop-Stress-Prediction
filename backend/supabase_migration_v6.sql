-- Wave 5 migration: analytics materialised views, exports/webhooks plumbing.
-- Safe to re-run: all DDL uses IF NOT EXISTS / OR REPLACE where supported.

-- ---------------- Analytics: daily_field_stats ----------------
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_field_stats AS
SELECT
  field_id,
  date_trunc('day', created_at) AS day,
  COUNT(*)                    AS analysis_count,
  AVG(risk_score)              AS avg_risk,
  MAX(risk_score)              AS max_risk,
  MIN(risk_score)              AS min_risk,
  AVG(severity_pct)            AS avg_severity,
  MODE() WITHIN GROUP (ORDER BY top_prediction) AS dominant_disease
FROM analyses
WHERE field_id IS NOT NULL
GROUP BY field_id, date_trunc('day', created_at);

CREATE INDEX IF NOT EXISTS idx_daily_field_stats_field_day
  ON daily_field_stats(field_id, day DESC);

-- Refresh helper — schedule via Supabase cron or pg_cron:
--   select cron.schedule('daily_field_stats_refresh', '15 3 * * *',
--     $$REFRESH MATERIALIZED VIEW CONCURRENTLY daily_field_stats$$);
--
-- CONCURRENTLY requires a unique index:
CREATE UNIQUE INDEX IF NOT EXISTS ux_daily_field_stats
  ON daily_field_stats(field_id, day);

-- ---------------- Webhooks ----------------
CREATE TABLE IF NOT EXISTS webhooks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url           text NOT NULL,
  event_types   text[] NOT NULL DEFAULT ARRAY['analysis.created']::text[],
  secret        text NOT NULL,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_delivery_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_webhooks_user ON webhooks(user_id);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id    uuid NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event_type    text NOT NULL,
  payload       jsonb NOT NULL,
  status_code   integer,
  attempts      integer NOT NULL DEFAULT 0,
  last_error    text,
  delivered_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_webhook
  ON webhook_deliveries(webhook_id, created_at DESC);

ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS webhooks_owner ON webhooks;
CREATE POLICY webhooks_owner ON webhooks
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS webhook_deliveries_owner ON webhook_deliveries;
CREATE POLICY webhook_deliveries_owner ON webhook_deliveries
  USING (EXISTS (
    SELECT 1 FROM webhooks w WHERE w.id = webhook_id AND w.user_id = auth.uid()
  ));

-- ---------------- Export jobs (optional, for scheduled email exports) ----------------
CREATE TABLE IF NOT EXISTS export_jobs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  format      text NOT NULL CHECK (format IN ('csv','geojson','pdf')),
  scope       jsonb NOT NULL,         -- {field_id, from, to, ...}
  schedule    text,                   -- cron or 'weekly', 'daily', null = one-off
  next_run_at timestamptz,
  last_run_at timestamptz,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_export_jobs_user ON export_jobs(user_id);

ALTER TABLE export_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS export_jobs_owner ON export_jobs;
CREATE POLICY export_jobs_owner ON export_jobs
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ---------------- Integrations ----------------
CREATE TABLE IF NOT EXISTS integrations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider     text NOT NULL,        -- 'farmos','zapier','johndeere', ...
  config       jsonb NOT NULL DEFAULT '{}'::jsonb,
  credentials  jsonb,                -- encrypted client-side; server validates shape only
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_sync_at timestamptz,
  active       boolean NOT NULL DEFAULT true,
  UNIQUE(user_id, provider)
);

ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integrations_owner ON integrations;
CREATE POLICY integrations_owner ON integrations
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
