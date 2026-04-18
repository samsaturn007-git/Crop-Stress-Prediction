"""
Weather data service using the Open-Meteo free API.
Fetches current conditions and 7-day forecast, then computes risk scores.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx

from models.schemas import WeatherCurrent, WeatherDaily, WeatherData
from config import settings

logger = logging.getLogger(__name__)

_TIMEOUT = 10.0  # seconds


class WeatherService:
    """Async weather data fetcher and risk scorer."""

    def __init__(self, base_url: str | None = None):
        self._base_url = base_url or settings.open_meteo_url

    async def fetch(
        self,
        lat: float,
        lon: float,
        captured_at: Optional[datetime] = None,
    ) -> WeatherData:
        """
        Fetch weather for a location.

        If ``captured_at`` is given and is more than 2 hours in the past, the
        Open-Meteo historical (archive) endpoint is used so the analysis
        reflects conditions at the time the photo was taken. Otherwise current
        conditions + 7-day forecast are fetched.
        """
        now = datetime.now(timezone.utc)
        use_historical = (
            captured_at is not None
            and (now - captured_at) > timedelta(hours=2)
        )

        if use_historical:
            return await self._fetch_historical(lat, lon, captured_at)  # type: ignore[arg-type]

        params = {
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,apparent_temperature",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,et0_fao_evapotranspiration",
            "timezone": "auto",
            "forecast_days": 7,
        }

        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                resp = await client.get(self._base_url, params=params)
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPStatusError as exc:
            logger.error("Open-Meteo HTTP error: %s", exc)
            raise RuntimeError(f"Weather API returned status {exc.response.status_code}") from exc
        except Exception as exc:
            logger.error("Weather fetch failed: %s", exc)
            raise RuntimeError(f"Failed to fetch weather data: {exc}") from exc

        # Parse current conditions
        cur = data.get("current", {})
        current = WeatherCurrent(
            temperature=cur.get("temperature_2m", 0.0),
            humidity=cur.get("relative_humidity_2m", 0.0),
            precipitation=cur.get("precipitation", 0.0),
            wind_speed=cur.get("wind_speed_10m", 0.0),
            apparent_temperature=cur.get("apparent_temperature"),
        )

        # Parse daily forecast
        daily_raw = data.get("daily", {})
        dates = daily_raw.get("time", [])
        daily_forecast: list[WeatherDaily] = []
        for i, date_str in enumerate(dates):
            daily_forecast.append(WeatherDaily(
                date=date_str,
                temp_max=daily_raw.get("temperature_2m_max", [0.0])[i],
                temp_min=daily_raw.get("temperature_2m_min", [0.0])[i],
                precipitation_sum=daily_raw.get("precipitation_sum", [0.0])[i],
                wind_speed_max=daily_raw.get("wind_speed_10m_max", [0.0])[i],
                et0=daily_raw.get("et0_fao_evapotranspiration", [None])[i],
            ))

        # Compute risk scores
        heat_risk = self._compute_heat_risk(current, daily_forecast)
        drought_risk = self._compute_drought_risk(current, daily_forecast)
        waterlogging_risk = self._compute_waterlogging_risk(daily_forecast)
        humidity_risk = self._compute_humidity_risk(current)

        severity_score = round(
            0.30 * heat_risk
            + 0.25 * drought_risk
            + 0.25 * waterlogging_risk
            + 0.20 * humidity_risk,
            1,
        )

        return WeatherData(
            current=current,
            daily_forecast=daily_forecast,
            severity_score=severity_score,
            heat_risk=round(heat_risk, 1),
            drought_risk=round(drought_risk, 1),
            waterlogging_risk=round(waterlogging_risk, 1),
            humidity_risk=round(humidity_risk, 1),
        )

    async def _fetch_historical(
        self,
        lat: float,
        lon: float,
        captured_at: datetime,
    ) -> WeatherData:
        """Fetch historical weather centered on the capture timestamp."""
        date = captured_at.date().isoformat()
        start = (captured_at.date() - timedelta(days=6)).isoformat()
        end = date
        hour_target = captured_at.hour

        params = {
            "latitude": lat,
            "longitude": lon,
            "start_date": start,
            "end_date": end,
            "hourly": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,apparent_temperature",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,et0_fao_evapotranspiration",
            "timezone": "auto",
        }

        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                resp = await client.get(
                    "https://archive-api.open-meteo.com/v1/archive",
                    params=params,
                )
                resp.raise_for_status()
                data = resp.json()
        except Exception as exc:
            logger.error("Open-Meteo archive fetch failed: %s", exc)
            # Fall back to current weather rather than failing the whole analysis.
            return await self.fetch(lat, lon, captured_at=None)

        hourly = data.get("hourly", {})
        times = hourly.get("time", [])
        idx = 0
        if times:
            target_prefix = f"{date}T{hour_target:02d}:00"
            for i, t in enumerate(times):
                if t.startswith(target_prefix):
                    idx = i
                    break
            else:
                idx = len(times) - 1

        def _at(key: str, default: float = 0.0) -> float:
            arr = hourly.get(key) or []
            if not arr:
                return default
            val = arr[min(idx, len(arr) - 1)]
            return float(val) if val is not None else default

        current = WeatherCurrent(
            temperature=_at("temperature_2m"),
            humidity=_at("relative_humidity_2m"),
            precipitation=_at("precipitation"),
            wind_speed=_at("wind_speed_10m"),
            apparent_temperature=_at("apparent_temperature", default=_at("temperature_2m")),
        )

        daily_raw = data.get("daily", {})
        dates = daily_raw.get("time", [])
        daily_forecast: list[WeatherDaily] = []
        for i, date_str in enumerate(dates):
            daily_forecast.append(WeatherDaily(
                date=date_str,
                temp_max=(daily_raw.get("temperature_2m_max") or [0.0])[i] or 0.0,
                temp_min=(daily_raw.get("temperature_2m_min") or [0.0])[i] or 0.0,
                precipitation_sum=(daily_raw.get("precipitation_sum") or [0.0])[i] or 0.0,
                wind_speed_max=(daily_raw.get("wind_speed_10m_max") or [0.0])[i] or 0.0,
                et0=(daily_raw.get("et0_fao_evapotranspiration") or [None])[i],
            ))

        heat_risk = self._compute_heat_risk(current, daily_forecast)
        drought_risk = self._compute_drought_risk(current, daily_forecast)
        waterlogging_risk = self._compute_waterlogging_risk(daily_forecast)
        humidity_risk = self._compute_humidity_risk(current)
        severity_score = round(
            0.30 * heat_risk + 0.25 * drought_risk + 0.25 * waterlogging_risk + 0.20 * humidity_risk,
            1,
        )

        return WeatherData(
            current=current,
            daily_forecast=daily_forecast,
            severity_score=severity_score,
            heat_risk=round(heat_risk, 1),
            drought_risk=round(drought_risk, 1),
            waterlogging_risk=round(waterlogging_risk, 1),
            humidity_risk=round(humidity_risk, 1),
        )

    # ------------------------------------------------------------------
    # Risk calculators
    # ------------------------------------------------------------------

    @staticmethod
    def _compute_heat_risk(
        current: WeatherCurrent,
        daily: list[WeatherDaily],
    ) -> float:
        score = 0.0
        temp = current.temperature
        if temp > 35:
            score += min(50, (temp - 35) * 10)
        elif temp < 5:
            score += min(50, (5 - temp) * 10)

        # Check forecast for sustained heat
        hot_days = sum(1 for d in daily if d.temp_max > 35)
        cold_days = sum(1 for d in daily if d.temp_min < 0)
        score += hot_days * 7
        score += cold_days * 7

        return min(100.0, score)

    @staticmethod
    def _compute_drought_risk(
        current: WeatherCurrent,
        daily: list[WeatherDaily],
    ) -> float:
        score = 0.0
        total_precip = sum(d.precipitation_sum for d in daily[:3])
        if total_precip < 2.0:
            score += 40
            if current.temperature > 30:
                score += 20
            if current.humidity < 40:
                score += 15

        # Very low recent precipitation
        week_precip = sum(d.precipitation_sum for d in daily)
        if week_precip < 5.0:
            score += 15

        return min(100.0, score)

    @staticmethod
    def _compute_waterlogging_risk(daily: list[WeatherDaily]) -> float:
        score = 0.0
        total_precip = sum(d.precipitation_sum for d in daily[:3])
        if total_precip > 50:
            score += 60
        elif total_precip > 30:
            score += 35
        elif total_precip > 20:
            score += 15

        # Any single extreme day
        max_day = max((d.precipitation_sum for d in daily), default=0)
        if max_day > 30:
            score += 25
        elif max_day > 20:
            score += 10

        return min(100.0, score)

    @staticmethod
    def _compute_humidity_risk(current: WeatherCurrent) -> float:
        score = 0.0
        h = current.humidity
        if h > 85:
            score += min(60, (h - 85) * 4)
        elif h < 20:
            score += min(40, (20 - h) * 4)

        # Moderate high humidity still poses fungal risk
        if 75 < h <= 85:
            score += 15

        return min(100.0, score)


# Singleton instance
weather_service = WeatherService()


# Cache wrapper applied after class definition so the underlying method stays
# unit-testable. Keyed by (lat, lon, captured_at hour) so historical calls
# don't collide with live forecasts.
from services.cache import cached  # noqa: E402


_original_fetch = weather_service.fetch


def _weather_key(lat: float, lon: float, captured_at: Optional[datetime] = None) -> str:
    if captured_at is not None:
        return f"weather:hist:{round(lat, 3)}:{round(lon, 3)}:{captured_at.strftime('%Y%m%d%H')}"
    return f"weather:live:{round(lat, 3)}:{round(lon, 3)}"


@cached(ttl=3600, key_fn=lambda lat, lon, captured_at=None: _weather_key(lat, lon, captured_at))
async def _cached_fetch(lat: float, lon: float, captured_at: Optional[datetime] = None):
    result = await _original_fetch(lat, lon, captured_at)
    return result.model_dump() if hasattr(result, "model_dump") else result


async def _fetch_with_cache(lat: float, lon: float, captured_at: Optional[datetime] = None) -> WeatherData:
    data = await _cached_fetch(lat, lon, captured_at)
    if isinstance(data, WeatherData):
        return data
    return WeatherData.model_validate(data)


weather_service.fetch = _fetch_with_cache  # type: ignore[assignment]
