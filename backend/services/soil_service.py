"""
Soil data service using the ISRIC SoilGrids v2.0 REST API.
Fetches soil properties for a location and computes a vulnerability score.
"""

from __future__ import annotations

import logging

import httpx

from models.schemas import SoilData, SoilProperty
from config import settings

logger = logging.getLogger(__name__)

_TIMEOUT = 15.0  # SoilGrids can be slow

# Divisor factors to convert SoilGrids integer values to real units
_D_FACTORS: dict[str, float] = {
    "phh2o": 10.0,       # pH (unitless)
    "soc": 10.0,         # g/kg
    "sand": 10.0,        # %
    "silt": 10.0,        # %
    "clay": 10.0,        # %
    "bdod": 100.0,       # kg/dm3
    "cec": 10.0,         # cmol/kg
    "nitrogen": 100.0,   # g/kg
}

_UNITS: dict[str, str] = {
    "phh2o": "pH",
    "soc": "g/kg",
    "sand": "%",
    "silt": "%",
    "clay": "%",
    "bdod": "kg/dm\u00b3",
    "cec": "cmol/kg",
    "nitrogen": "g/kg",
}

_DISPLAY_NAMES: dict[str, str] = {
    "phh2o": "Soil pH",
    "soc": "Organic Carbon",
    "sand": "Sand Content",
    "silt": "Silt Content",
    "clay": "Clay Content",
    "bdod": "Bulk Density",
    "cec": "Cation Exchange Capacity",
    "nitrogen": "Nitrogen",
}


class SoilService:
    """Async soil data fetcher and vulnerability scorer."""

    def __init__(self, base_url: str | None = None):
        self._base_url = base_url or settings.soilgrids_url

    async def fetch(self, lat: float, lon: float) -> SoilData:
        """
        Fetch soil properties for a given coordinate from SoilGrids v2.0.

        Returns a populated SoilData schema with vulnerability_score and
        texture classification.
        """
        params = {
            "lat": lat,
            "lon": lon,
            "property": ["phh2o", "soc", "sand", "silt", "clay", "bdod", "cec", "nitrogen"],
            "depth": "0-5cm",
            "value": "mean",
        }

        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                resp = await client.get(self._base_url, params=params)
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPStatusError as exc:
            logger.error("SoilGrids HTTP error: %s", exc)
            raise RuntimeError(f"SoilGrids API returned status {exc.response.status_code}") from exc
        except Exception as exc:
            logger.error("Soil data fetch failed: %s", exc)
            raise RuntimeError(f"Failed to fetch soil data: {exc}") from exc

        # Parse properties from the response
        values: dict[str, float | None] = {}
        properties_list: list[SoilProperty] = []

        layers = data.get("properties", {}).get("layers", [])
        for layer in layers:
            prop_name = layer.get("name", "")
            depths = layer.get("depths", [])
            raw_value = None
            for depth_entry in depths:
                val_dict = depth_entry.get("values", {})
                raw_value = val_dict.get("mean")
                break  # first depth only (0-5cm)

            if raw_value is not None and prop_name in _D_FACTORS:
                converted = raw_value / _D_FACTORS[prop_name]
                values[prop_name] = round(converted, 2)

                rating = self._rate_property(prop_name, converted)
                properties_list.append(SoilProperty(
                    name=_DISPLAY_NAMES.get(prop_name, prop_name),
                    value=round(converted, 2),
                    unit=_UNITS.get(prop_name, ""),
                    rating=rating,
                ))
            else:
                values[prop_name] = None

        ph = values.get("phh2o")
        soc = values.get("soc")
        sand = values.get("sand")
        silt = values.get("silt")
        clay = values.get("clay")
        bdod = values.get("bdod")
        cec = values.get("cec")
        nitrogen = values.get("nitrogen")

        vulnerability = self._compute_vulnerability(ph, soc, sand, clay, cec, nitrogen)
        texture_class = self._determine_texture(sand, silt, clay)

        return SoilData(
            ph=ph,
            organic_carbon=soc,
            sand=sand,
            silt=silt,
            clay=clay,
            bulk_density=bdod,
            cec=cec,
            nitrogen=nitrogen,
            properties=properties_list,
            vulnerability_score=round(vulnerability, 1),
            texture_class=texture_class,
        )

    # ------------------------------------------------------------------
    # Rating helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _rate_property(name: str, value: float) -> str:
        """Return a qualitative rating for a soil property value."""
        if name == "phh2o":
            if value < 5.5:
                return "Low (Acidic)"
            elif value > 7.5:
                return "High (Alkaline)"
            return "Normal"
        elif name == "soc":
            if value < 10:
                return "Low"
            elif value > 30:
                return "High"
            return "Normal"
        elif name in ("sand", "silt", "clay"):
            if value > 60:
                return "High"
            elif value < 15:
                return "Low"
            return "Normal"
        elif name == "bdod":
            if value > 1.6:
                return "High (Compacted)"
            elif value < 1.0:
                return "Low"
            return "Normal"
        elif name == "cec":
            if value < 10:
                return "Low"
            elif value > 25:
                return "High"
            return "Normal"
        elif name == "nitrogen":
            if value < 1.0:
                return "Low"
            elif value > 3.0:
                return "High"
            return "Normal"
        return "Normal"

    @staticmethod
    def _compute_vulnerability(
        ph: float | None,
        soc: float | None,
        sand: float | None,
        clay: float | None,
        cec: float | None,
        nitrogen: float | None,
    ) -> float:
        """
        Compute soil vulnerability score (0-100).
        Higher score = more vulnerable / worse conditions.
        """
        score = 0.0
        factors = 0

        if ph is not None:
            factors += 1
            if ph < 6.0:
                score += min(20, (6.0 - ph) * 10)
            elif ph > 7.0:
                score += min(20, (ph - 7.0) * 10)

        if soc is not None:
            factors += 1
            if soc < 10:
                score += min(20, (10 - soc) * 2)

        if sand is not None:
            factors += 1
            if sand > 70:
                score += min(15, (sand - 70) * 1.5)

        if clay is not None:
            factors += 1
            if clay > 60:
                score += min(15, (clay - 60) * 1.5)

        if cec is not None:
            factors += 1
            if cec < 10:
                score += min(15, (10 - cec) * 1.5)

        if nitrogen is not None:
            factors += 1
            if nitrogen < 1.0:
                score += min(15, (1.0 - nitrogen) * 15)

        # If we got very few factors, scale up proportionally
        if factors > 0 and factors < 6:
            score = score * (6 / factors) * 0.7  # partial scaling

        return min(100.0, score)

    @staticmethod
    def _determine_texture(
        sand: float | None,
        silt: float | None,
        clay: float | None,
    ) -> str:
        """Simplified USDA texture classification."""
        if sand is None or silt is None or clay is None:
            return "Unknown"

        if sand > 70 and clay < 15:
            return "Sandy"
        elif sand > 50 and clay < 20:
            return "Sandy Loam"
        elif clay > 40:
            return "Clay"
        elif clay > 27 and sand < 20:
            return "Silty Clay"
        elif clay > 27:
            return "Clay Loam"
        elif silt > 50:
            return "Silt Loam"
        elif silt > 80:
            return "Silt"
        else:
            return "Loam"


# Singleton instance
soil_service = SoilService()


# Cache soil lookups for 30 days — soil rarely changes at the km scale.
from services.cache import cached  # noqa: E402


_original_soil_fetch = soil_service.fetch


@cached(ttl=60 * 60 * 24 * 30, key_fn=lambda lat, lon: f"soil:{round(lat, 2)}:{round(lon, 2)}")
async def _cached_soil_fetch(lat: float, lon: float):
    result = await _original_soil_fetch(lat, lon)
    return result.model_dump() if hasattr(result, "model_dump") else result


async def _soil_fetch_with_cache(lat: float, lon: float) -> SoilData:
    data = await _cached_soil_fetch(lat, lon)
    if isinstance(data, SoilData):
        return data
    return SoilData.model_validate(data)


soil_service.fetch = _soil_fetch_with_cache  # type: ignore[assignment]
