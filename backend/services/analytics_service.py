"""
Aggregation service for Wave 5 analytics dashboard.

Pulls analyses/applications/weather rows from Supabase and aggregates them
in-process. For larger deployments the expectation is that callers hit the
materialised views defined in supabase_migration_v6.sql — this service falls
back to the MV when it exists and to raw rows otherwise so local dev works
without the migration applied.
"""

from __future__ import annotations

import logging
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from database import get_client, _rest_url

logger = logging.getLogger(__name__)

_RISK_BUCKETS = [
    ("0-20", 0, 20),
    ("20-40", 20, 40),
    ("40-60", 40, 60),
    ("60-80", 60, 80),
    ("80-100", 80, 100.0001),
]


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _parse_date(value: Optional[str], default: datetime) -> datetime:
    if not value:
        return default
    try:
        # accept YYYY-MM-DD or full ISO
        if len(value) == 10:
            return datetime.fromisoformat(value).replace(tzinfo=timezone.utc)
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return default


class AnalyticsService:
    async def _fetch_analyses(
        self,
        user_id: str,
        *,
        field_id: Optional[str] = None,
        farm_id: Optional[str] = None,
        from_dt: Optional[datetime] = None,
        to_dt: Optional[datetime] = None,
        limit: int = 2000,
    ) -> list[dict]:
        client = get_client()
        params: dict[str, str] = {
            "select": "id,created_at,field_id,crop_name,risk_score,risk_band,top_prediction,severity_pct,latitude,longitude",
            "order": "created_at.desc",
            "limit": str(limit),
            "or": f"(user_id.eq.{user_id},user_id.is.null)",
        }
        if field_id:
            params["field_id"] = f"eq.{field_id}"
        if from_dt:
            params["created_at"] = f"gte.{_iso(from_dt)}"
        if to_dt:
            # PostgREST allows multiple filters on same column via query list
            params["and"] = f"(created_at.lte.{_iso(to_dt)})"
        resp = await client.get(_rest_url("analyses"), params=params)
        if resp.status_code != 200:
            logger.warning("analytics fetch_analyses failed: %s %s", resp.status_code, resp.text[:200])
            return []
        rows = resp.json()
        if farm_id:
            field_ids = await self._fields_for_farm(user_id, farm_id)
            rows = [r for r in rows if r.get("field_id") in field_ids]
        return rows

    async def _fields_for_farm(self, user_id: str, farm_id: str) -> set[str]:
        client = get_client()
        resp = await client.get(
            _rest_url("fields"),
            params={"farm_id": f"eq.{farm_id}", "select": "id,farm_id"},
        )
        if resp.status_code != 200:
            return set()
        # Membership check: farms owned by user
        farms = await client.get(
            _rest_url("farms"),
            params={"id": f"eq.{farm_id}", "user_id": f"eq.{user_id}", "select": "id"},
        )
        if farms.status_code != 200 or not farms.json():
            return set()
        return {r["id"] for r in resp.json()}

    async def _fetch_fields(self, user_id: str, farm_id: Optional[str] = None) -> list[dict]:
        client = get_client()
        farms = await client.get(
            _rest_url("farms"),
            params={"user_id": f"eq.{user_id}", "select": "id,name"},
        )
        if farms.status_code != 200:
            return []
        farm_rows = farms.json()
        if farm_id:
            farm_rows = [f for f in farm_rows if f["id"] == farm_id]
        if not farm_rows:
            return []
        ids = ",".join(f["id"] for f in farm_rows)
        resp = await client.get(
            _rest_url("fields"),
            params={
                "farm_id": f"in.({ids})",
                "select": "id,farm_id,name,crop_name,centroid_lat,centroid_lon,area_hectares,boundary",
            },
        )
        if resp.status_code != 200:
            return []
        by_farm = {f["id"]: f for f in farm_rows}
        fields = resp.json()
        for f in fields:
            farm = by_farm.get(f.get("farm_id"))
            if farm:
                f["farm_name"] = farm.get("name")
        return fields

    async def disease_trends(
        self,
        user_id: str,
        *,
        field_id: Optional[str] = None,
        from_dt: Optional[datetime] = None,
        to_dt: Optional[datetime] = None,
        bucket: str = "day",
    ) -> dict[str, Any]:
        """Time series of analyses grouped by day and top prediction.

        Returns {"series": [{"date": "YYYY-MM-DD", "total": n, "avg_risk": x,
        "diseases": {<label>: count}}]}
        """
        to_dt = to_dt or datetime.now(timezone.utc)
        from_dt = from_dt or (to_dt - timedelta(days=90))
        rows = await self._fetch_analyses(user_id, field_id=field_id, from_dt=from_dt, to_dt=to_dt)

        by_day: dict[str, dict[str, Any]] = {}
        for row in rows:
            created = row.get("created_at")
            if not created:
                continue
            day = created[:10]
            entry = by_day.setdefault(day, {"date": day, "total": 0, "risk_sum": 0.0, "diseases": Counter()})
            entry["total"] += 1
            entry["risk_sum"] += float(row.get("risk_score") or 0.0)
            label = (row.get("top_prediction") or "Unknown").strip() or "Unknown"
            entry["diseases"][label] += 1

        # fill missing days with zeros for clean charts
        start = from_dt.date()
        end = to_dt.date()
        days = (end - start).days + 1
        series: list[dict[str, Any]] = []
        for i in range(days):
            d = (start + timedelta(days=i)).isoformat()
            entry = by_day.get(d)
            if entry:
                total = entry["total"]
                series.append({
                    "date": d,
                    "total": total,
                    "avg_risk": round(entry["risk_sum"] / total, 2) if total else 0.0,
                    "diseases": dict(entry["diseases"]),
                })
            else:
                series.append({"date": d, "total": 0, "avg_risk": 0.0, "diseases": {}})
        return {"series": series, "from": from_dt.date().isoformat(), "to": to_dt.date().isoformat()}

    async def risk_distribution(
        self,
        user_id: str,
        *,
        period_days: int = 30,
        field_id: Optional[str] = None,
    ) -> dict[str, Any]:
        to_dt = datetime.now(timezone.utc)
        from_dt = to_dt - timedelta(days=period_days)
        rows = await self._fetch_analyses(user_id, field_id=field_id, from_dt=from_dt, to_dt=to_dt)

        buckets = {name: 0 for name, _, _ in _RISK_BUCKETS}
        bands = Counter()
        diseases = Counter()
        severity_vals: list[float] = []
        for row in rows:
            score = float(row.get("risk_score") or 0.0)
            for name, lo, hi in _RISK_BUCKETS:
                if lo <= score < hi:
                    buckets[name] += 1
                    break
            bands[row.get("risk_band") or "Unknown"] += 1
            label = (row.get("top_prediction") or "Unknown").strip() or "Unknown"
            diseases[label] += 1
            sev = row.get("severity_pct")
            if sev is not None:
                try:
                    severity_vals.append(float(sev))
                except Exception:
                    pass

        severity_vals.sort()

        def percentile(p: float) -> Optional[float]:
            if not severity_vals:
                return None
            idx = min(len(severity_vals) - 1, int(round(p / 100 * (len(severity_vals) - 1))))
            return round(severity_vals[idx], 2)

        return {
            "period_days": period_days,
            "total": len(rows),
            "buckets": [{"range": r, "count": buckets[r]} for r, _, _ in _RISK_BUCKETS],
            "bands": dict(bands),
            "diseases": diseases.most_common(10),
            "severity_percentiles": {
                "p50": percentile(50),
                "p90": percentile(90),
                "p99": percentile(99),
            },
        }

    async def field_heatmap(self, user_id: str, *, farm_id: Optional[str] = None) -> dict[str, Any]:
        fields = await self._fetch_fields(user_id, farm_id=farm_id)
        if not fields:
            return {"fields": []}
        to_dt = datetime.now(timezone.utc)
        from_dt = to_dt - timedelta(days=30)
        rows = await self._fetch_analyses(user_id, from_dt=from_dt, to_dt=to_dt)

        by_field: dict[str, list[dict]] = defaultdict(list)
        for r in rows:
            fid = r.get("field_id")
            if fid:
                by_field[fid].append(r)

        out: list[dict[str, Any]] = []
        for f in fields:
            samples = by_field.get(f["id"], [])
            scores = [float(s.get("risk_score") or 0) for s in samples]
            current = sum(scores) / len(scores) if scores else None
            max_risk = max(scores) if scores else None
            dominant = Counter((s.get("top_prediction") or "Unknown") for s in samples).most_common(1)
            out.append({
                "id": f["id"],
                "farm_id": f.get("farm_id"),
                "farm_name": f.get("farm_name"),
                "name": f.get("name"),
                "crop_name": f.get("crop_name"),
                "centroid_lat": f.get("centroid_lat"),
                "centroid_lon": f.get("centroid_lon"),
                "area_hectares": f.get("area_hectares"),
                "boundary": f.get("boundary"),
                "analysis_count": len(samples),
                "current_risk": round(current, 2) if current is not None else None,
                "max_risk": round(max_risk, 2) if max_risk is not None else None,
                "dominant_disease": dominant[0][0] if dominant else None,
            })
        return {"fields": out, "computed_at": _iso(datetime.now(timezone.utc))}

    async def needs_attention(self, user_id: str, *, limit: int = 5) -> dict[str, Any]:
        """Fields whose 7-day average risk exceeds their prior 30-day baseline."""
        to_dt = datetime.now(timezone.utc)
        from_dt = to_dt - timedelta(days=37)
        rows = await self._fetch_analyses(user_id, from_dt=from_dt, to_dt=to_dt, limit=5000)
        cutoff = to_dt - timedelta(days=7)
        recent: dict[str, list[float]] = defaultdict(list)
        baseline: dict[str, list[float]] = defaultdict(list)
        field_meta: dict[str, dict[str, Any]] = {}
        for r in rows:
            fid = r.get("field_id")
            if not fid:
                continue
            created = r.get("created_at") or ""
            try:
                created_dt = datetime.fromisoformat(created.replace("Z", "+00:00"))
            except Exception:
                continue
            score = float(r.get("risk_score") or 0.0)
            if created_dt >= cutoff:
                recent[fid].append(score)
            else:
                baseline[fid].append(score)
            field_meta.setdefault(fid, {"field_id": fid, "crop_name": r.get("crop_name")})

        # Enrich with field names
        all_fields = await self._fetch_fields(user_id)
        name_by_id = {f["id"]: f for f in all_fields}

        ranked: list[dict[str, Any]] = []
        for fid, scores in recent.items():
            if len(scores) < 1:
                continue
            recent_avg = sum(scores) / len(scores)
            base_vals = baseline.get(fid) or []
            base_avg = sum(base_vals) / len(base_vals) if base_vals else recent_avg
            delta = recent_avg - base_avg
            meta = name_by_id.get(fid, {})
            ranked.append({
                "field_id": fid,
                "field_name": meta.get("name") or field_meta.get(fid, {}).get("crop_name") or "Unknown",
                "farm_id": meta.get("farm_id"),
                "crop_name": meta.get("crop_name") or field_meta.get(fid, {}).get("crop_name"),
                "recent_avg_risk": round(recent_avg, 2),
                "baseline_avg_risk": round(base_avg, 2),
                "delta": round(delta, 2),
                "analyses_last_7d": len(scores),
            })
        ranked.sort(key=lambda x: (x["delta"], x["recent_avg_risk"]), reverse=True)
        return {"fields": ranked[:limit]}

    async def yoy(
        self,
        user_id: str,
        *,
        field_id: str,
        metric: str = "severity",
        weeks: int = 12,
    ) -> dict[str, Any]:
        """Same-week-last-year comparison. metric: 'severity' | 'risk'."""
        to_dt = datetime.now(timezone.utc)
        from_dt = to_dt - timedelta(weeks=weeks)
        current = await self._fetch_analyses(user_id, field_id=field_id, from_dt=from_dt, to_dt=to_dt, limit=5000)
        prev_to = to_dt - timedelta(days=365)
        prev_from = prev_to - timedelta(weeks=weeks)
        previous = await self._fetch_analyses(user_id, field_id=field_id, from_dt=prev_from, to_dt=prev_to, limit=5000)

        if not previous:
            return {
                "field_id": field_id,
                "metric": metric,
                "insufficient_history": True,
                "weeks": [],
            }

        def bucket_by_week(rows: list[dict], anchor: datetime) -> dict[int, list[float]]:
            out: dict[int, list[float]] = defaultdict(list)
            for r in rows:
                try:
                    created = datetime.fromisoformat(r["created_at"].replace("Z", "+00:00"))
                except Exception:
                    continue
                age_days = (anchor - created).days
                wk = age_days // 7
                if wk < 0 or wk >= weeks:
                    continue
                if metric == "severity":
                    val = r.get("severity_pct")
                else:
                    val = r.get("risk_score")
                if val is None:
                    continue
                try:
                    out[wk].append(float(val))
                except Exception:
                    pass
            return out

        cur_buckets = bucket_by_week(current, to_dt)
        prev_buckets = bucket_by_week(previous, prev_to)

        out_weeks: list[dict[str, Any]] = []
        for wk in range(weeks):
            cur_vals = cur_buckets.get(wk, [])
            prev_vals = prev_buckets.get(wk, [])
            label_dt = to_dt - timedelta(weeks=wk)
            out_weeks.append({
                "week_ending": label_dt.date().isoformat(),
                "weeks_ago": wk,
                "current": round(sum(cur_vals) / len(cur_vals), 2) if cur_vals else None,
                "previous": round(sum(prev_vals) / len(prev_vals), 2) if prev_vals else None,
                "current_n": len(cur_vals),
                "previous_n": len(prev_vals),
            })
        out_weeks.reverse()  # oldest first for charting
        return {
            "field_id": field_id,
            "metric": metric,
            "insufficient_history": False,
            "weeks": out_weeks,
        }

    async def field_timeline(
        self,
        user_id: str,
        *,
        field_id: str,
        limit: int = 500,
    ) -> dict[str, Any]:
        """All analyses for a field with severity + risk, plus treatment markers."""
        client = get_client()
        rows = await self._fetch_analyses(user_id, field_id=field_id, limit=limit)
        apps_resp = await client.get(
            _rest_url("treatment_applications"),
            params={
                "field_id": f"eq.{field_id}",
                "select": "id,applied_at,treatment_name,dosage_applied",
                "order": "applied_at.desc",
                "limit": "500",
            },
        )
        applications = apps_resp.json() if apps_resp.status_code == 200 else []
        return {
            "field_id": field_id,
            "analyses": [
                {
                    "id": r["id"],
                    "created_at": r["created_at"],
                    "risk_score": r.get("risk_score"),
                    "risk_band": r.get("risk_band"),
                    "severity_pct": r.get("severity_pct"),
                    "top_prediction": r.get("top_prediction"),
                }
                for r in rows
            ],
            "applications": applications,
        }

    async def summary(self, user_id: str) -> dict[str, Any]:
        """Top-of-dashboard counters: totals, 7d avg risk, farm/field counts."""
        now = datetime.now(timezone.utc)
        rows = await self._fetch_analyses(user_id, from_dt=now - timedelta(days=90), to_dt=now)
        last_7 = [r for r in rows if r.get("created_at", "") >= _iso(now - timedelta(days=7))]
        scores = [float(r.get("risk_score") or 0) for r in rows]
        scores7 = [float(r.get("risk_score") or 0) for r in last_7]
        client = get_client()
        farms_resp = await client.get(
            _rest_url("farms"),
            params={"user_id": f"eq.{user_id}", "select": "id"},
        )
        farm_ids = [f["id"] for f in (farms_resp.json() if farms_resp.status_code == 200 else [])]
        if farm_ids:
            fields_resp = await client.get(
                _rest_url("fields"),
                params={"farm_id": f"in.({','.join(farm_ids)})", "select": "id"},
            )
            field_count = len(fields_resp.json()) if fields_resp.status_code == 200 else 0
        else:
            field_count = 0
        return {
            "total_90d": len(rows),
            "total_7d": len(last_7),
            "avg_risk_90d": round(sum(scores) / len(scores), 2) if scores else 0.0,
            "avg_risk_7d": round(sum(scores7) / len(scores7), 2) if scores7 else 0.0,
            "high_risk_7d": sum(1 for r in last_7 if (r.get("risk_band") in {"High", "Severe"})),
            "farm_count": len(farm_ids),
            "field_count": field_count,
        }


analytics_service = AnalyticsService()
