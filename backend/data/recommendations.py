"""
Contextual recommendations for crop stress management.
Maps stress categories and environmental conditions to actionable advice.
"""

RECOMMENDATIONS: dict[str, list[str]] = {
    "Healthy": [
        "Continue current management practices to maintain plant health.",
        "Monitor regularly for early signs of stress or disease.",
        "Ensure balanced nutrition with scheduled fertilization.",
        "Maintain proper irrigation schedules based on crop needs.",
        "Consider preventive fungicide application during high-humidity periods.",
    ],
    "Heat Stress": [
        "Apply mulch (5-10 cm) around plant bases to regulate soil temperature.",
        "Increase irrigation frequency but avoid waterlogging; prefer early morning watering.",
        "Use shade cloth (30-50% shade) during peak heat hours if possible.",
        "Avoid fertilizer application during extreme heat to prevent root burn.",
        "Harvest mature crops early to reduce heat exposure damage.",
        "Consider foliar application of potassium silicate to improve heat tolerance.",
    ],
    "Drought / Water Stress": [
        "Increase irrigation immediately; apply deep watering to reach root zone.",
        "Apply organic mulch to reduce soil moisture evaporation.",
        "Consider drip irrigation for efficient water delivery.",
        "Reduce plant density if water resources are limited.",
        "Apply anti-transpirant sprays to reduce water loss through leaves.",
        "Prioritize watering during early morning or late evening to minimize evaporation.",
    ],
    "Waterlogging": [
        "Improve field drainage immediately; create furrows to redirect excess water.",
        "Avoid additional irrigation until soil drains adequately.",
        "Apply raised bed cultivation for future plantings in flood-prone areas.",
        "Monitor for root rot symptoms which commonly follow waterlogging.",
        "Consider foliar nutrient application as waterlogged roots may not absorb well.",
        "Aerate soil once drainage improves to restore oxygen to the root zone.",
    ],
    "Fungal Disease": [
        "Apply appropriate fungicide treatment following label directions.",
        "Remove and destroy infected plant material to reduce spore spread.",
        "Improve air circulation by pruning dense canopy growth.",
        "Avoid overhead irrigation; use drip or furrow methods instead.",
        "Ensure proper plant spacing to reduce humidity around foliage.",
        "Rotate crops to break disease cycles; avoid planting same family in same location.",
        "Apply preventive copper-based fungicide to unaffected plants nearby.",
    ],
    "Bacterial Disease": [
        "Remove and destroy infected plants to prevent spread; do not compost.",
        "Apply copper-based bactericide as a protective measure on surrounding plants.",
        "Avoid working with plants when foliage is wet to reduce bacterial spread.",
        "Sanitize all tools and equipment after working with infected plants.",
        "Use certified disease-free seeds and transplants for future planting.",
        "Implement crop rotation with non-host crops for at least 2-3 seasons.",
    ],
    "Viral Disease": [
        "Remove and destroy infected plants immediately; viruses cannot be cured.",
        "Control insect vectors (aphids, whiteflies, thrips) with appropriate insecticides.",
        "Use reflective mulch to deter insect vectors from landing on plants.",
        "Plant virus-resistant varieties when available.",
        "Install insect-proof netting over valuable crops.",
        "Monitor surrounding areas for weed hosts that may harbor the virus.",
    ],
    "Pest Damage": [
        "Identify the specific pest and apply targeted control measures.",
        "Consider biological control agents (beneficial insects) before chemical options.",
        "Apply neem oil or insecticidal soap for minor infestations.",
        "Use pheromone traps to monitor and reduce pest populations.",
        "Remove heavily infested plant parts to reduce pest breeding sites.",
        "Implement integrated pest management (IPM) practices for long-term control.",
    ],
    "Nutrient Deficiency": [
        "Conduct a soil test to identify specific nutrient deficiencies.",
        "Apply balanced NPK fertilizer according to crop requirements.",
        "Consider foliar feeding for quick nutrient uptake in deficient plants.",
        "Adjust soil pH if outside optimal range (6.0-7.0 for most crops).",
        "Add organic compost to improve soil nutrient content and structure.",
        "Apply micronutrient supplements if deficiency symptoms suggest trace element shortage.",
    ],
    "Blight": [
        "Apply systemic fungicide immediately to slow disease progression.",
        "Remove and destroy all infected plant tissue; do not compost.",
        "Improve air circulation and reduce humidity around affected plants.",
        "Avoid overhead watering; irrigate at soil level only.",
        "Apply preventive fungicide to nearby unaffected plants.",
        "Plan crop rotation for next season; avoid planting same crop family.",
        "Monitor weather forecasts and apply protective treatments before rain events.",
    ],
    "Leaf Scorch": [
        "Ensure adequate and consistent watering, especially during hot periods.",
        "Apply mulch to maintain soil moisture and reduce temperature fluctuations.",
        "Protect plants from excessive wind exposure if possible.",
        "Check for salt buildup in soil; leach with clean water if needed.",
        "Prune severely scorched leaves to redirect plant energy to healthy growth.",
        "Consider shade protection during extreme heat events.",
    ],
    "Mixed Stress": [
        "Address the most severe stress factor first based on risk assessment.",
        "Ensure adequate irrigation while monitoring for waterlogging.",
        "Apply a balanced fertilizer to support plant recovery.",
        "Monitor plants daily for changes in condition.",
        "Consider consulting a local agricultural extension service for tailored advice.",
        "Implement preventive measures for secondary stress factors to prevent escalation.",
    ],
}


def _load_thresholds() -> dict:
    import json
    from pathlib import Path
    path = Path(__file__).parent / "severity_thresholds.json"
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return {"_default": {"monitor": 5, "spray": 15}}


_THRESHOLDS = _load_thresholds()


def _severity_action_message(severity_percent: float, disease_label: str | None) -> str | None:
    key_match = None
    if disease_label:
        label_norm = disease_label.replace("_", " ").lower()
        for key in _THRESHOLDS:
            if key.startswith("_"):
                continue
            if key.lower() in label_norm:
                key_match = key
                break
    cfg = _THRESHOLDS.get(key_match) if key_match else _THRESHOLDS.get("_default")
    if not cfg:
        return None
    spray = cfg.get("spray", 15)
    monitor = cfg.get("monitor", 5)
    pct = round(severity_percent, 1)
    if severity_percent >= spray:
        return (
            f"⚠️ Estimated {pct}% leaf area affected — above the {spray}% spray threshold"
            f"{(' for ' + key_match) if key_match else ''}. Treat immediately."
        )
    if severity_percent >= monitor:
        return (
            f"Estimated {pct}% leaf area affected — between monitor ({monitor}%) and spray "
            f"({spray}%) thresholds. Scout daily and prepare treatment."
        )
    return f"Estimated {pct}% leaf area affected — below the {monitor}% monitor threshold."


def get_recommendations(
    stress_category: str,
    weather_data=None,
    soil_data=None,
    severity_percent: float | None = None,
    disease_label: str | None = None,
) -> list[str]:
    """
    Return contextual recommendations based on the stress category and
    optional weather/soil data.

    Parameters
    ----------
    stress_category : str
        The primary stress category detected (e.g. "Fungal Disease").
    weather_data : WeatherData | None
        Parsed weather information, used to add weather-specific advice.
    soil_data : SoilData | None
        Parsed soil information, used to add soil-specific advice.

    Returns
    -------
    list[str]
        Ordered list of recommendation strings.
    """
    recs: list[str] = []

    # Primary recommendations from the detected category
    primary = RECOMMENDATIONS.get(stress_category, RECOMMENDATIONS.get("Mixed Stress", []))
    recs.extend(primary)

    # Severity-threshold message (prepended at the top so it's most visible)
    if severity_percent is not None and severity_percent > 0:
        msg = _severity_action_message(severity_percent, disease_label)
        if msg:
            recs.insert(0, msg)

    # Weather-driven additions
    if weather_data is not None:
        try:
            if weather_data.heat_risk > 50:
                recs.extend(RECOMMENDATIONS["Heat Stress"][:3])
            if weather_data.drought_risk > 50:
                recs.extend(RECOMMENDATIONS["Drought / Water Stress"][:3])
            if weather_data.waterlogging_risk > 50:
                recs.extend(RECOMMENDATIONS["Waterlogging"][:3])
            if weather_data.humidity_risk > 50 and stress_category != "Fungal Disease":
                recs.append(
                    "High humidity detected. Monitor closely for fungal disease development."
                )
        except (AttributeError, KeyError):
            pass

    # Soil-driven additions
    if soil_data is not None:
        try:
            if soil_data.ph is not None:
                if soil_data.ph < 5.5:
                    recs.append(
                        f"Soil pH is low ({soil_data.ph:.1f}). Consider liming to raise pH to 6.0-7.0 range."
                    )
                elif soil_data.ph > 7.5:
                    recs.append(
                        f"Soil pH is high ({soil_data.ph:.1f}). Consider sulfur amendment to lower pH."
                    )
            if soil_data.organic_carbon is not None and soil_data.organic_carbon < 10:
                recs.append(
                    "Low soil organic carbon detected. Add compost or organic matter to improve soil health."
                )
            if soil_data.nitrogen is not None and soil_data.nitrogen < 1.0:
                recs.append(
                    "Low soil nitrogen detected. Apply nitrogen-rich fertilizer or legume cover crops."
                )
            if soil_data.vulnerability_score > 60:
                recs.append(
                    "Soil conditions are suboptimal. Consider a comprehensive soil amendment program."
                )
        except (AttributeError, KeyError):
            pass

    # Deduplicate while preserving order
    seen: set[str] = set()
    unique_recs: list[str] = []
    for r in recs:
        if r not in seen:
            seen.add(r)
            unique_recs.append(r)

    return unique_recs
