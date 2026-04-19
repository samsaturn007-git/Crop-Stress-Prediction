"""
Feature engineering for abiotic-stress forecasting.

Produces the derived indicators cited in Presentation II Slide 8 + ref [9]
(VPD as a pre-visual stress signal) and assembles the 72-hour input tensor
consumed by the BiLSTM in `stress_forecast_service`.

Two entry points:
  * `build_features(df)` — vectorised over a pandas DataFrame for training.
  * `FeatureService.build_sequence(lat, lon, end_time)` — async, live inference.

Both paths run through the same `FEATURE_COLUMNS` ordering + `StandardScaler`
artifact (`backend/data/training/scaler.pkl`) so train and serve stay aligned.
"""

from __future__ import annotations

import logging
import pickle
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd

from services.soil_service import soil_service
from services.weather_service import weather_service

logger = logging.getLogger(__name__)

SEQUENCE_LENGTH = 72           # hours of history fed to the model
LEAD_HOURS_DEFAULT = 48        # how far ahead the target probability is

SCALER_PATH = Path(__file__).resolve().parent.parent / "data" / "training" / "scaler.pkl"

FEATURE_COLUMNS: list[str] = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "wind_speed_10m",
    "shortwave_radiation",
    "et0_fao_evapotranspiration",
    "soil_moisture_0_to_7cm",
    "vpd",
    "gdd_cum",
    "spi_7",
    "spi_14",
    "spi_30",
    "diurnal_range",
    "soil_water_balance",
    "hour_sin",
    "hour_cos",
    "doy_sin",
    "doy_cos",
    "soil_sand",
    "soil_clay",
    "soil_ph",
]


# ---------------------------------------------------------------------------
# Derived indicators (vectorised — work on training frames and live frames alike)
# ---------------------------------------------------------------------------

def _saturation_vapour_pressure(temp_c: pd.Series) -> pd.Series:
    """Tetens formula, kPa."""
    return 0.6108 * np.exp((17.27 * temp_c) / (temp_c + 237.3))


def _vpd(temp_c: pd.Series, rh_pct: pd.Series) -> pd.Series:
    es = _saturation_vapour_pressure(temp_c)
    rh = rh_pct.clip(lower=0, upper=100) / 100.0
    return es * (1.0 - rh)


def _gdd_cumulative(temp_c: pd.Series, base_c: float = 10.0) -> pd.Series:
    """Cumulative growing-degree days, reset each calendar year."""
    hourly_gdd = (temp_c.clip(lower=base_c) - base_c) / 24.0
    return hourly_gdd.groupby(temp_c.index.year).cumsum()


def _rolling_spi(precip: pd.Series, window_days: int) -> pd.Series:
    """Rolling-sum z-score over the history at hand."""
    daily = precip.resample("1D").sum()
    roll = daily.rolling(window=window_days, min_periods=max(3, window_days // 2)).sum()
    mu, sigma = roll.mean(), roll.std()
    sigma = sigma if sigma and not np.isnan(sigma) and sigma > 0 else 1.0
    z = (roll - mu) / sigma
    return z.reindex(precip.index, method="ffill").fillna(0.0)


def _diurnal_range(temp_c: pd.Series) -> pd.Series:
    daily_max = temp_c.resample("1D").max()
    daily_min = temp_c.resample("1D").min()
    rng = (daily_max - daily_min).reindex(temp_c.index, method="ffill")
    return rng.fillna(0.0)


def _soil_water_balance(precip: pd.Series, et0: pd.Series, clay_pct: Optional[float]) -> pd.Series:
    """
    Very crude bucket model:
        balance_t = clip(balance_{t-1} + precip - et0, 0, field_capacity)
    Field capacity derived from SoilGrids clay % (Saxton-Rawls-ish).
    """
    if clay_pct is None or np.isnan(clay_pct):
        fc = 40.0  # mm within the rooting zone — neutral default
    else:
        fc = 20.0 + 2.0 * clay_pct  # heavier soils hold more water
    et0_hourly = et0.fillna(0.0) / 24.0  # daily-ish ET0 to hourly
    delta = precip.fillna(0.0) - et0_hourly
    balance = np.zeros(len(delta))
    prev = fc * 0.5
    for i, d in enumerate(delta.values):
        prev = float(np.clip(prev + d, 0.0, fc))
        balance[i] = prev
    return pd.Series(balance, index=precip.index)


def _time_encoding(index: pd.DatetimeIndex) -> dict[str, pd.Series]:
    hours = index.hour.to_numpy()
    doys = index.dayofyear.to_numpy()
    return {
        "hour_sin": pd.Series(np.sin(2 * np.pi * hours / 24.0), index=index),
        "hour_cos": pd.Series(np.cos(2 * np.pi * hours / 24.0), index=index),
        "doy_sin": pd.Series(np.sin(2 * np.pi * doys / 365.25), index=index),
        "doy_cos": pd.Series(np.cos(2 * np.pi * doys / 365.25), index=index),
    }


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Add derived-indicator columns to a per-location training frame.

    Expects the columns produced by `scripts/build_training_dataset.py`
    (hourly index, raw weather + static soil). Mutates a copy.
    """
    out = df.copy()
    if not isinstance(out.index, pd.DatetimeIndex):
        out.index = pd.to_datetime(out.index, utc=True)

    temp = out["temperature_2m"].astype(float)
    rh = out["relative_humidity_2m"].astype(float)
    precip = out["precipitation"].astype(float).fillna(0.0)
    et0 = out["et0_fao_evapotranspiration"].astype(float).fillna(0.0)

    out["vpd"] = _vpd(temp, rh)
    out["gdd_cum"] = _gdd_cumulative(temp)
    out["spi_7"] = _rolling_spi(precip, 7)
    out["spi_14"] = _rolling_spi(precip, 14)
    out["spi_30"] = _rolling_spi(precip, 30)
    out["diurnal_range"] = _diurnal_range(temp)

    clay = out["soil_clay"].iloc[0] if "soil_clay" in out.columns else None
    out["soil_water_balance"] = _soil_water_balance(precip, et0, float(clay) if clay is not None and not pd.isna(clay) else None)

    for name, series in _time_encoding(out.index).items():
        out[name] = series

    # Static soil columns already present from the dataset builder — just guard nulls.
    for col in ("soil_sand", "soil_clay", "soil_ph"):
        if col not in out.columns:
            out[col] = np.nan
        out[col] = out[col].astype(float).fillna(out[col].astype(float).median())

    return out


# ---------------------------------------------------------------------------
# Scaler (fit once at training, reused at inference)
# ---------------------------------------------------------------------------

class StandardScaler:
    """Minimal per-feature z-score scaler. Avoids a hard sklearn dependency."""

    def __init__(self) -> None:
        self.mean_: Optional[np.ndarray] = None
        self.std_: Optional[np.ndarray] = None
        self.feature_names_: Optional[list[str]] = None

    def fit(self, X: np.ndarray, feature_names: list[str]) -> "StandardScaler":
        self.mean_ = X.mean(axis=0)
        std = X.std(axis=0)
        std[std < 1e-6] = 1.0
        self.std_ = std
        self.feature_names_ = list(feature_names)
        return self

    def transform(self, X: np.ndarray) -> np.ndarray:
        if self.mean_ is None or self.std_ is None:
            raise RuntimeError("Scaler is not fitted.")
        return (X - self.mean_) / self.std_

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("wb") as f:
            pickle.dump(self, f)

    @classmethod
    def load(cls, path: Path) -> "StandardScaler":
        with path.open("rb") as f:
            obj = pickle.load(f)
        if not isinstance(obj, cls):
            raise TypeError(f"Expected {cls.__name__} at {path}, got {type(obj).__name__}")
        return obj


def frame_to_matrix(df: pd.DataFrame) -> np.ndarray:
    """Select FEATURE_COLUMNS in the canonical order and return a float32 matrix."""
    missing = [c for c in FEATURE_COLUMNS if c not in df.columns]
    if missing:
        raise KeyError(f"Frame missing required feature columns: {missing}")
    return df[FEATURE_COLUMNS].to_numpy(dtype=np.float32, copy=True)


# ---------------------------------------------------------------------------
# Live-inference path
# ---------------------------------------------------------------------------

class FeatureService:
    """
    Assemble a `[SEQUENCE_LENGTH, n_features]` tensor for a live (lat, lon).

    The training dataset builder reads directly from Open-Meteo archive;
    here we reuse the existing weather_service + soil_service singletons so
    caching and error handling match the rest of the backend.
    """

    def __init__(self, scaler_path: Path = SCALER_PATH) -> None:
        self._scaler_path = scaler_path
        self._scaler: Optional[StandardScaler] = None

    def _load_scaler(self) -> Optional[StandardScaler]:
        if self._scaler is not None:
            return self._scaler
        if not self._scaler_path.exists():
            return None
        self._scaler = StandardScaler.load(self._scaler_path)
        return self._scaler

    async def build_sequence(
        self,
        lat: float,
        lon: float,
        end_time: Optional[datetime] = None,
    ) -> np.ndarray:
        """
        Fetch the last ``SEQUENCE_LENGTH`` hours of weather + soil for (lat, lon)
        and return a scaled ``[72, n_features]`` array ready for the model.
        """
        end = end_time or datetime.now(timezone.utc)
        start = end - timedelta(hours=SEQUENCE_LENGTH - 1)

        hourly = await self._fetch_hourly_window(lat, lon, start, end)
        soil = await soil_service.fetch(lat, lon)

        hourly["soil_sand"] = soil.sand if soil.sand is not None else np.nan
        hourly["soil_clay"] = soil.clay if soil.clay is not None else np.nan
        hourly["soil_ph"] = soil.ph if soil.ph is not None else np.nan

        featured = build_features(hourly)
        if len(featured) < SEQUENCE_LENGTH:
            # Pad the head with the earliest observation so the model gets a
            # stable shape even when the archive is still warming up.
            pad_count = SEQUENCE_LENGTH - len(featured)
            first_row = featured.iloc[[0]]
            padding = pd.concat([first_row] * pad_count)
            featured = pd.concat([padding, featured])
        elif len(featured) > SEQUENCE_LENGTH:
            featured = featured.iloc[-SEQUENCE_LENGTH:]

        matrix = frame_to_matrix(featured)
        scaler = self._load_scaler()
        if scaler is not None:
            matrix = scaler.transform(matrix).astype(np.float32)
        return matrix

    @staticmethod
    async def _fetch_hourly_window(
        lat: float,
        lon: float,
        start: datetime,
        end: datetime,
    ) -> pd.DataFrame:
        """
        Pull `[start, end]` hourly weather into a DataFrame indexed by UTC time.

        weather_service returns a typed summary — for the sequence we go straight
        to Open-Meteo's forecast endpoint which includes the recent past via
        `past_hours`, avoiding a round-trip through the archive API.
        """
        import httpx

        hours_back = max(1, int((end - start).total_seconds() // 3600) + 2)
        params = {
            "latitude": lat,
            "longitude": lon,
            "hourly": ",".join(
                [
                    "temperature_2m",
                    "relative_humidity_2m",
                    "precipitation",
                    "wind_speed_10m",
                    "shortwave_radiation",
                    "et0_fao_evapotranspiration",
                    "soil_moisture_0_to_7cm",
                ]
            ),
            "past_hours": min(hours_back, 168),
            "forecast_hours": 1,
            "timezone": "UTC",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get("https://api.open-meteo.com/v1/forecast", params=params)
            resp.raise_for_status()
            payload = resp.json()

        hourly = payload.get("hourly", {})
        times = pd.to_datetime(hourly.get("time", []), utc=True)
        frame = {"timestamp": times}
        for var in (
            "temperature_2m",
            "relative_humidity_2m",
            "precipitation",
            "wind_speed_10m",
            "shortwave_radiation",
            "et0_fao_evapotranspiration",
            "soil_moisture_0_to_7cm",
        ):
            frame[var] = hourly.get(var, [np.nan] * len(times))
        df = pd.DataFrame(frame).set_index("timestamp").sort_index()
        return df.loc[:end]


feature_service = FeatureService()
