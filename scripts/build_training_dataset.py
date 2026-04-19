"""
Build the historical training dataset for the abiotic-stress forecast model.

For each location in `backend/data/training/locations.py`:
  1. Pull hourly weather archive from Open-Meteo (10 yr default).
  2. Pull static soil properties from SoilGrids v2.0.
  3. Apply weak-supervision stress labels (heat / water / waterlog).
  4. Write a per-location Parquet file under `backend/data/training/`.

Weak-supervision rules (documented in `dataset_card.md`):
  - Heat: 3 consecutive hours with T_air > crop-specific threshold.
  - Water (drought): 14-day rolling SPI < -1.0 AND soil-moisture proxy below
    a wilting-point proxy derived from SoilGrids clay/sand %.
  - Waterlogging: cumulative 72h rainfall > 50mm AND drainage class = poor
    (approximated via clay fraction > 40%).

Usage:
  python scripts/build_training_dataset.py                     # all locations, 10 yr
  python scripts/build_training_dataset.py --years 3           # shorter run
  python scripts/build_training_dataset.py --only punjab_ludhiana
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import httpx
import numpy as np
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND))

from data.training.locations import LOCATIONS, TrainingLocation  # noqa: E402

logger = logging.getLogger("build_training_dataset")

OUT_DIR = BACKEND / "data" / "training"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
SOILGRIDS_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"

HOURLY_VARS = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "wind_speed_10m",
    "shortwave_radiation",
    "et0_fao_evapotranspiration",
    "soil_moisture_0_to_7cm",
]


def _get_with_retry(
    url: str,
    params: dict,
    *,
    timeout: float,
    max_attempts: int = 5,
    base_backoff: float = 5.0,
) -> httpx.Response:
    """
    GET with exponential backoff on 429/5xx. Honours a ``Retry-After`` header
    when the server supplies one. Raises on the last attempt.
    """
    last_exc: Optional[Exception] = None
    for attempt in range(1, max_attempts + 1):
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.get(url, params=params)
            if resp.status_code < 400:
                return resp
            retryable = resp.status_code == 429 or 500 <= resp.status_code < 600
            if not retryable or attempt == max_attempts:
                resp.raise_for_status()
                return resp
            retry_after = resp.headers.get("retry-after")
            try:
                wait = float(retry_after) if retry_after else base_backoff * (2 ** (attempt - 1))
            except ValueError:
                wait = base_backoff * (2 ** (attempt - 1))
            logger.warning(
                "HTTP %s from %s (attempt %d/%d) — sleeping %.1fs",
                resp.status_code, url, attempt, max_attempts, wait,
            )
            time.sleep(wait)
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt == max_attempts:
                raise
            wait = base_backoff * (2 ** (attempt - 1))
            logger.warning(
                "Network error on %s (attempt %d/%d): %s — sleeping %.1fs",
                url, attempt, max_attempts, exc, wait,
            )
            time.sleep(wait)
    if last_exc:
        raise last_exc
    raise RuntimeError(f"Exhausted retries for {url}")


def _fetch_weather(lat: float, lon: float, start: date, end: date) -> pd.DataFrame:
    """Fetch hourly archive weather as a DataFrame indexed by UTC timestamp."""
    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "hourly": ",".join(HOURLY_VARS),
        "timezone": "UTC",
    }
    resp = _get_with_retry(ARCHIVE_URL, params, timeout=60.0)
    data = resp.json()

    hourly = data.get("hourly", {})
    times = hourly.get("time", [])
    if not times:
        raise RuntimeError(f"No hourly data returned for ({lat}, {lon})")

    frame = {"timestamp": pd.to_datetime(times, utc=True)}
    for var in HOURLY_VARS:
        values = hourly.get(var, [])
        frame[var] = values if values else [np.nan] * len(times)
    df = pd.DataFrame(frame).set_index("timestamp").sort_index()
    return df


def _fetch_soil(lat: float, lon: float) -> dict[str, Optional[float]]:
    """Fetch static soil properties (0-5 cm) from SoilGrids v2.0."""
    params = {
        "lat": lat,
        "lon": lon,
        "property": ["sand", "silt", "clay", "phh2o", "bdod", "soc"],
        "depth": "0-5cm",
        "value": "mean",
    }
    divisors = {"sand": 10.0, "silt": 10.0, "clay": 10.0, "phh2o": 10.0, "bdod": 100.0, "soc": 10.0}
    resp = _get_with_retry(SOILGRIDS_URL, params, timeout=30.0)
    payload = resp.json()

    out: dict[str, Optional[float]] = {}
    for layer in payload.get("properties", {}).get("layers", []):
        name = layer.get("name")
        depths = layer.get("depths", [])
        if not depths:
            continue
        raw = depths[0].get("values", {}).get("mean")
        if raw is not None and name in divisors:
            out[name] = raw / divisors[name]
        else:
            out[name] = None
    return out


def _estimate_wilting_point(clay_pct: Optional[float], sand_pct: Optional[float]) -> float:
    """
    Saxton-Rawls-style wilting-point proxy (volumetric water content).
    Returns a unitless fraction. Falls back to 0.12 when soil data missing.
    """
    if clay_pct is None or sand_pct is None:
        return 0.12
    clay = clay_pct / 100.0
    sand = sand_pct / 100.0
    wp = -0.024 * sand + 0.487 * clay + 0.006 + 0.005 * (sand * clay)
    return float(np.clip(wp, 0.03, 0.45))


def _poor_drainage(clay_pct: Optional[float]) -> bool:
    """Very simple proxy: heavy-clay soils drain poorly."""
    return clay_pct is not None and clay_pct > 40.0


def _label_heat(df: pd.DataFrame, threshold_c: float) -> pd.Series:
    """1 where the hour is part of a >=3 h run above threshold."""
    hot = df["temperature_2m"] > threshold_c
    run_len = hot.groupby((~hot).cumsum()).cumcount() + 1
    run_max = run_len.where(hot).groupby((~hot).cumsum()).transform("max")
    return (hot & (run_max >= 3)).fillna(False).astype(int)


def _rolling_spi(precip_hourly: pd.Series, window_days: int) -> pd.Series:
    """Crude SPI proxy: rolling-sum z-score of daily precipitation."""
    daily = precip_hourly.resample("1D").sum()
    roll = daily.rolling(window=window_days, min_periods=max(3, window_days // 2)).sum()
    mu, sigma = roll.mean(), roll.std()
    z = (roll - mu) / (sigma if sigma and not np.isnan(sigma) else 1.0)
    hourly_spi = z.reindex(precip_hourly.index, method="ffill")
    return hourly_spi.fillna(0.0)


def _label_water(df: pd.DataFrame, wilting_point: float) -> pd.Series:
    """Drought: SPI-14 < -1 AND topsoil moisture below wilting-point proxy."""
    spi14 = _rolling_spi(df["precipitation"].fillna(0.0), window_days=14)
    soil_moist = df["soil_moisture_0_to_7cm"]
    moisture_low = soil_moist < wilting_point
    # If soil_moisture column is entirely NaN, fall back to SPI-only definition.
    if soil_moist.notna().sum() < 10:
        return (spi14 < -1.0).astype(int)
    return ((spi14 < -1.0) & moisture_low.fillna(False)).astype(int)


def _label_waterlog(df: pd.DataFrame, poor_drainage: bool) -> pd.Series:
    """Waterlogging: rolling-72h precip > 50 mm on poor-drainage soil."""
    rain72 = df["precipitation"].fillna(0.0).rolling(window=72, min_periods=24).sum()
    heavy = rain72 > 50.0
    if not poor_drainage:
        heavy = heavy & (rain72 > 80.0)  # stricter threshold on well-drained soil
    return heavy.fillna(False).astype(int)


def build_location(
    loc: TrainingLocation,
    years: int,
    out_dir: Path,
) -> Path:
    """Build and persist the per-location Parquet file."""
    end = date.today() - timedelta(days=7)  # archive lags a few days
    start = date(end.year - years, end.month, end.day)

    logger.info("[%s] fetching weather %s → %s", loc.slug, start, end)
    weather = _fetch_weather(loc.lat, loc.lon, start, end)

    logger.info("[%s] fetching soil properties", loc.slug)
    try:
        soil = _fetch_soil(loc.lat, loc.lon)
    except Exception as exc:
        logger.warning("[%s] SoilGrids fetch failed (%s) — using neutral defaults", loc.slug, exc)
        soil = {"sand": None, "silt": None, "clay": None, "phh2o": None, "bdod": None, "soc": None}

    wp = _estimate_wilting_point(soil.get("clay"), soil.get("sand"))
    poor_drain = _poor_drainage(soil.get("clay"))

    df = weather.copy()
    df["location_slug"] = loc.slug
    df["lat"] = loc.lat
    df["lon"] = loc.lon
    df["crop"] = loc.crop
    df["soil_sand"] = soil.get("sand")
    df["soil_silt"] = soil.get("silt")
    df["soil_clay"] = soil.get("clay")
    df["soil_ph"] = soil.get("phh2o")
    df["soil_bulk_density"] = soil.get("bdod")
    df["soil_organic_carbon"] = soil.get("soc")
    df["wilting_point_proxy"] = wp
    df["drainage_poor"] = poor_drain

    df["label_heat"] = _label_heat(df, loc.heat_threshold_c)
    df["label_water"] = _label_water(df, wp)
    df["label_waterlog"] = _label_waterlog(df, poor_drain)

    out_path = out_dir / f"{loc.slug}.parquet"
    df.reset_index().to_parquet(out_path, index=False)
    pos_rates = {k: round(float(df[k].mean()), 4) for k in ("label_heat", "label_water", "label_waterlog")}
    logger.info("[%s] wrote %s rows → %s  positive rates=%s", loc.slug, len(df), out_path.name, pos_rates)
    return out_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Build training dataset for abiotic-stress forecasting.")
    parser.add_argument("--years", type=int, default=10, help="History window in years (default 10).")
    parser.add_argument("--only", type=str, default=None, help="Restrict to a single location slug.")
    parser.add_argument("--sleep", type=float, default=3.0, help="Seconds between location fetches (rate-limit friendly).")
    parser.add_argument("--out", type=Path, default=OUT_DIR, help="Output directory.")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s | %(message)s")

    args.out.mkdir(parents=True, exist_ok=True)
    targets = [loc for loc in LOCATIONS if args.only is None or loc.slug == args.only]
    if not targets:
        logger.error("No locations matched --only=%s", args.only)
        return 1

    failures: list[str] = []
    for loc in targets:
        try:
            build_location(loc, args.years, args.out)
        except Exception as exc:
            logger.exception("[%s] failed: %s", loc.slug, exc)
            failures.append(loc.slug)
        time.sleep(args.sleep)

    if failures:
        logger.warning("Completed with %d failures: %s", len(failures), ", ".join(failures))
        return 2
    logger.info("All %d location(s) built successfully.", len(targets))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
