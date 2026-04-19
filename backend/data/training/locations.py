"""
Training-dataset location catalog.

Indian agri-zones chosen to give the abiotic-stress model climate diversity:
arid NW plains, semi-arid Deccan, humid east coast, wet west coast, etc.

Keyed by a short slug so dataset files partition as `{slug}.parquet`.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class TrainingLocation:
    slug: str
    name: str
    lat: float
    lon: float
    crop: str
    heat_threshold_c: float
    notes: str


LOCATIONS: list[TrainingLocation] = [
    TrainingLocation(
        slug="punjab_ludhiana",
        name="Ludhiana, Punjab",
        lat=30.9010,
        lon=75.8573,
        crop="wheat",
        heat_threshold_c=35.0,
        notes="Indo-Gangetic wheat belt. Heat-stress sensitive at grain fill.",
    ),
    TrainingLocation(
        slug="maharashtra_nagpur",
        name="Nagpur, Maharashtra",
        lat=21.1458,
        lon=79.0882,
        crop="cotton",
        heat_threshold_c=38.0,
        notes="Central India cotton belt. Summer extremes + monsoon waterlogging.",
    ),
    TrainingLocation(
        slug="maharashtra_aurangabad",
        name="Aurangabad (Marathwada), Maharashtra",
        lat=19.8762,
        lon=75.3433,
        crop="cotton",
        heat_threshold_c=38.0,
        notes="Marathwada drought-prone zone.",
    ),
    TrainingLocation(
        slug="karnataka_bangalore_rural",
        name="Bangalore Rural, Karnataka",
        lat=13.2257,
        lon=77.5750,
        crop="maize",
        heat_threshold_c=38.0,
        notes="South Deccan, bimodal rainfall.",
    ),
    TrainingLocation(
        slug="kerala_palakkad",
        name="Palakkad, Kerala",
        lat=10.7867,
        lon=76.6548,
        crop="rice",
        heat_threshold_c=36.0,
        notes="West-coast monsoon paddy. Waterlogging dominant.",
    ),
    TrainingLocation(
        slug="tamilnadu_thanjavur",
        name="Thanjavur, Tamil Nadu",
        lat=10.7870,
        lon=79.1378,
        crop="rice",
        heat_threshold_c=36.0,
        notes="Cauvery delta. NE monsoon flooding + pre-monsoon heat.",
    ),
    TrainingLocation(
        slug="gujarat_ahmedabad",
        name="Ahmedabad, Gujarat",
        lat=23.0225,
        lon=72.5714,
        crop="cotton",
        heat_threshold_c=40.0,
        notes="Arid NW, high temperature extremes.",
    ),
    TrainingLocation(
        slug="rajasthan_jodhpur",
        name="Jodhpur, Rajasthan",
        lat=26.2389,
        lon=73.0243,
        crop="pearl_millet",
        heat_threshold_c=42.0,
        notes="Thar desert fringe. Severe drought + heatwaves.",
    ),
    TrainingLocation(
        slug="uttarpradesh_varanasi",
        name="Varanasi, Uttar Pradesh",
        lat=25.3176,
        lon=82.9739,
        crop="rice",
        heat_threshold_c=36.0,
        notes="Eastern IGP, monsoon flooding + post-monsoon dry spells.",
    ),
    TrainingLocation(
        slug="westbengal_kolkata",
        name="Kolkata rural, West Bengal",
        lat=22.5726,
        lon=88.3639,
        crop="rice",
        heat_threshold_c=36.0,
        notes="Deltaic humid, cyclone-linked waterlogging.",
    ),
]


def by_slug(slug: str) -> TrainingLocation:
    for loc in LOCATIONS:
        if loc.slug == slug:
            return loc
    raise KeyError(slug)
