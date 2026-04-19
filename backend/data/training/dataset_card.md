# Training Dataset — Abiotic Stress (Weak Supervision)

**Purpose:** Train a time-series model that forecasts heat / water / waterlogging stress with a 24–48 h lead time, in line with Presentation II Slide 6 objectives.

**Status:** Weakly supervised — **no field-validated stress labels**. Read the limitations section below before drawing conclusions.

---

## Sources

| Signal | Provider | Resolution | License |
|--------|---------|------------|---------|
| Hourly weather (T, RH, precip, wind, radiation, ET0, topsoil moisture) | Open-Meteo Archive API (ERA5-backed) | 1 h, ~11 km | CC-BY 4.0 (Open-Meteo), ECMWF ERA5 terms |
| Soil properties (sand, silt, clay, pH, bulk density, SOC) @ 0–5 cm | ISRIC SoilGrids v2.0 | 250 m, static | CC-BY 4.0 |

No field sensors, farmer reports, or remote-sensing indices are used at this stage. Those upgrades belong to later roadmap waves (see `wave-4-ndvi-satellite.md`).

---

## Locations

10 Indian agri-zones chosen for climate diversity (NW arid → eastern humid, monsoon → rainfed). See `backend/data/training/locations.py` for coordinates, crops, and per-crop heat thresholds.

Each location yields ~87,600 hourly rows over a 10-year window.

---

## Label Generation (Weak Supervision)

Labels are derived from the features themselves — they are **rules, not observations**. Any model trained on them learns the rule plus correlations, not a validated ground truth.

### Heat stress (`label_heat`)
`1` on any hour that is part of a run of ≥ 3 consecutive hours with `temperature_2m > heat_threshold_c`, where the threshold is crop-specific (e.g., wheat 35 °C, cotton 38 °C, millet 42 °C). Otherwise `0`.

### Water stress / drought (`label_water`)
`1` where **both** hold:
- 14-day rolling SPI (z-score of 14-day precipitation totals against the location's history) < `-1.0`.
- Topsoil volumetric moisture (`soil_moisture_0_to_7cm`) below a Saxton-Rawls wilting-point proxy derived from SoilGrids sand + clay.

If the topsoil moisture series is missing, the label falls back to SPI-only.

### Waterlogging (`label_waterlog`)
`1` where rolling 72-hour precipitation > 50 mm **and** drainage is "poor" (clay fraction > 40 %). On well-drained soils the threshold rises to 80 mm.

---

## Known Limitations (read before citing)

1. **Labels are not measurements.** They are heuristic approximations of conditions under which published agronomic research reports stress. Any F1 > baseline indicates the model learned the rule; external validation against real stress events is still required.
2. **Thresholds are crop-generic.** Real stress onset varies with growth stage, cultivar, and management — none of which are in the feature set.
3. **Soil is static.** SoilGrids gives a single per-location value; temporal soil changes (tillage, irrigation, compaction) are invisible.
4. **Open-Meteo / ERA5 reanalysis has ~11 km resolution.** Sub-grid microclimates (valleys, urban heat islands) are averaged out.
5. **Class imbalance.** Stress hours are < 5 % of the corpus in most locations — evaluation uses F1 / PR-AUC, not accuracy.
6. **Geographic coverage.** Indian-only; models will not generalize zero-shot to other climates.
7. **No missing-data imputation.** Rows with NaN weather are dropped at feature-building time rather than filled.

---

## Regeneration

```bash
python scripts/build_training_dataset.py                 # all locations, 10 yr
python scripts/build_training_dataset.py --years 3       # shorter history
python scripts/build_training_dataset.py --only punjab_ludhiana
```

Output: `backend/data/training/{slug}.parquet`. Safe to delete + rebuild.
