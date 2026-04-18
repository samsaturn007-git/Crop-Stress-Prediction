-- ============================================================
-- CropGuard AI - Wave 2 Migration: Farms, Fields, Crop Cycles
-- Run this AFTER supabase_migration.sql.
-- ============================================================

-- 1. Farms (user-scoped; distinct from the org-scoped "organizations" table).
CREATE TABLE IF NOT EXISTS farms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_farms_user ON farms(user_id);

ALTER TABLE farms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "farms_owner" ON farms;
CREATE POLICY "farms_owner" ON farms FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 2. Fields — reuse existing table, but widen schema for Wave 2.
-- The original schema requires org_id; drop that constraint so user-owned farms can hold fields.
ALTER TABLE fields ALTER COLUMN org_id DROP NOT NULL;
ALTER TABLE fields ADD COLUMN IF NOT EXISTS farm_id UUID REFERENCES farms(id) ON DELETE CASCADE;
ALTER TABLE fields ADD CONSTRAINT fields_has_owner_path CHECK (
    farm_id IS NOT NULL OR org_id IS NOT NULL
) NOT VALID;
ALTER TABLE fields ADD COLUMN IF NOT EXISTS centroid_lat DOUBLE PRECISION;
ALTER TABLE fields ADD COLUMN IF NOT EXISTS centroid_lon DOUBLE PRECISION;
ALTER TABLE fields ADD COLUMN IF NOT EXISTS planted_at DATE;
ALTER TABLE fields ADD COLUMN IF NOT EXISTS boundary JSONB;

-- Backfill: mirror boundary_geojson → boundary, center_lat → centroid_lat, etc.
UPDATE fields SET boundary = boundary_geojson
    WHERE boundary IS NULL AND boundary_geojson IS NOT NULL;
UPDATE fields SET centroid_lat = center_lat
    WHERE centroid_lat IS NULL AND center_lat IS NOT NULL;
UPDATE fields SET centroid_lon = center_lon
    WHERE centroid_lon IS NULL AND center_lon IS NOT NULL;
UPDATE fields SET planted_at = planting_date
    WHERE planted_at IS NULL AND planting_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fields_farm ON fields(farm_id);

-- Reset policies to support farm_id ownership path alongside legacy org_id.
DROP POLICY IF EXISTS "fields_select" ON fields;
DROP POLICY IF EXISTS "fields_all" ON fields;
CREATE POLICY "fields_select" ON fields FOR SELECT USING (
    (farm_id IS NOT NULL AND farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid()))
    OR (org_id IS NOT NULL AND (
        org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid())
        OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
    ))
);
CREATE POLICY "fields_write" ON fields FOR ALL USING (
    (farm_id IS NOT NULL AND farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid()))
    OR (org_id IS NOT NULL AND (
        org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid() AND role IN ('admin', 'farmer'))
        OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
    ))
) WITH CHECK (
    (farm_id IS NOT NULL AND farm_id IN (SELECT id FROM farms WHERE user_id = auth.uid()))
    OR (org_id IS NOT NULL AND (
        org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid() AND role IN ('admin', 'farmer'))
        OR org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
    ))
);

-- 3. Crop cycles — Wave 2 feature 3.
CREATE TABLE IF NOT EXISTS crop_cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    variety TEXT,
    planted_at DATE NOT NULL,
    expected_harvest_at DATE,
    actual_harvest_at DATE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'harvested', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cycles_field ON crop_cycles(field_id);
CREATE INDEX IF NOT EXISTS idx_cycles_active ON crop_cycles(field_id) WHERE status = 'active';

ALTER TABLE crop_cycles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cycles_owner" ON crop_cycles;
CREATE POLICY "cycles_owner" ON crop_cycles FOR ALL USING (
    field_id IN (
        SELECT f.id FROM fields f
        LEFT JOIN farms fm ON fm.id = f.farm_id
        LEFT JOIN organizations o ON o.id = f.org_id
        LEFT JOIN organization_members om ON om.org_id = f.org_id
        WHERE fm.user_id = auth.uid() OR o.owner_id = auth.uid() OR om.user_id = auth.uid()
    )
) WITH CHECK (
    field_id IN (
        SELECT f.id FROM fields f
        LEFT JOIN farms fm ON fm.id = f.farm_id
        LEFT JOIN organizations o ON o.id = f.org_id
        LEFT JOIN organization_members om ON om.org_id = f.org_id
        WHERE fm.user_id = auth.uid() OR o.owner_id = auth.uid() OR om.user_id = auth.uid()
    )
);

-- 4. Add crop_cycle_id + growth_stage_bbch to analyses.
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS crop_cycle_id UUID REFERENCES crop_cycles(id) ON DELETE SET NULL;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS growth_stage_bbch INTEGER;
CREATE INDEX IF NOT EXISTS idx_analyses_cycle ON analyses(crop_cycle_id);
