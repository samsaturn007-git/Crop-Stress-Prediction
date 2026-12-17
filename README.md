# CropGuard AI

**How much warning can a grower get before weather conditions become stressful for a crop?** CropGuard estimates heat, drought and waterlogging risk over the next 48 hours. A separate vision model can analyze a leaf image alongside the weather and soil inputs.

![Wheat demo with a lead-time alert, 48-hour heat forecast and feature contributions](docs/screenshots/wheat-forecast.png)

*The Punjab wheat scenario, rendered locally from the [bundled examples](backend/data/demo_scenarios.json). The 38/100 current score and the 78% forecast describe different quantities. One summarizes present stress, the other estimates future heat risk.*

[Run locally](#quick-start) · [Explore three scenarios](#demo-scenarios) · [Training data](backend/data/training/dataset_card.md) · [Limitations](#limitations)

This is a research prototype. The training labels come from weather and soil rules. The estimates have yet to be validated against observed crop damage in the field.

## Highlights

- **48h abiotic stress forecast** — BiLSTM + attention model estimates heat, drought and waterlogging probabilities, with integrated-gradients driver attribution.
- **Lead-time alerts** — A poller re-scores tracked locations every 3h; probabilities above 0.6 fire deduped in-app alerts with mitigation tips.
- **Leaf image classification** — Optional MobileNetV2 inference over 38 PlantVillage disease classes.
- **Weather + soil pipeline** — Open-Meteo and NASA POWER for weather; SoilGrids v2.0 for soil.
- **Dashboard** — "Current State" fusion gauge alongside the "Predicted Stress (next 48h)" chart and driver panel.
- **Alert inbox** — Historical threshold crossings with filters and drill-through.
- **PDF reports** — Forecast, drivers, and visual analysis in a single export.
- **Demo mode** — Three scripted scenarios covering each abiotic stress type.

## Tech Stack

**Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Framer Motion, Recharts.
**Backend:** FastAPI, Python 3.10+, Pydantic v2, PyTorch, Transformers, httpx, aiosqlite, ReportLab.
**Model:** `linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification`.
**Data:** Open-Meteo (weather, no key), SoilGrids v2.0 by ISRIC (soil, no key).

## Architecture

```
┌────────────────┐     ┌─────────────────────────────────────┐
│  Next.js       │     │           FastAPI Backend           │
│  Frontend      │────▶│  ┌──────────┐  ┌────────────────┐   │
│                │     │  │ ML       │  │ Weather        │   │
│  - Landing     │     │  │ Service  │  │ (Open-Meteo)   │   │
│  - Analyze     │     │  └──────────┘  └────────────────┘   │
│  - Demo        │     │  ┌──────────┐  ┌────────────────┐   │
│  - History     │     │  │ Fusion   │  │ Soil           │   │
│  - About       │     │  │ Engine   │  │ (SoilGrids)    │   │
└────────────────┘     │  └──────────┘  └────────────────┘   │
                       │                ┌────────────────┐   │
                       │                │ SQLite + PDFs  │   │
                       │                └────────────────┘   │
                       └─────────────────────────────────────┘
```

## Quick Start

### Prerequisites
- Python 3.10+
- A Node.js release compatible with the [frontend dependencies](frontend/package.json)
- npm

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000
```

The model (~14MB) downloads on first run.

### Frontend

In a separate terminal, start at the repository root. Create `frontend/.env.local` with `NEXT_PUBLIC_API_URL` pointing to the backend and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for development sign-in. Keep service credentials on the backend.

```bash
cd frontend
npm install
npm run dev
```

### URLs
- Frontend: http://localhost:3000
- API: http://localhost:8000
- API docs: http://localhost:8000/docs

### Docker

```bash
docker-compose up --build
```

## Fusion Engine

Transparent weighted scoring for the "current state" gauge:

| Signal | Weight | Source |
|--------|--------|--------|
| Visual stress | 40% | MobileNetV2 inference |
| Current weather severity | 25% | Open-Meteo current conditions |
| Forecast severity | 20% | Open-Meteo 7-day forecast |
| Soil vulnerability | 15% | SoilGrids properties |

Missing sources are proportionally redistributed.

**Risk bands:** Low (0–24), Moderate (25–49), High (50–74), Severe (75–100).

## API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health + model status |
| POST | `/api/analyze/image` | Image-only inference |
| POST | `/api/analyze/full` | Full analysis (image + weather + soil + forecast) |
| GET | `/api/analyze/forecast/stress` | Abiotic-stress probabilities + XAI drivers |
| GET | `/api/alerts/stress` | Historical threshold-crossing alerts |
| GET | `/api/environment` | Weather + soil snapshot |
| GET | `/api/history` | List previous analyses |
| GET | `/api/history/{id}` | Full analysis by ID |
| GET | `/api/report/{id}` | Download PDF report |
| GET | `/api/demo/scenarios` | Demo scenarios |

## Demo Scenarios

1. **Pre-heatwave Punjab wheat** — `heat_prob` ramps 0.12 → 0.78 over 48h; lead-time ≈ 36h before fusion flips.
2. **Monsoon waterlogging in Kerala paddy** — `waterlog_prob` 0.71 from 72h rainfall + poor-drainage soil; drainage-clearance mitigation surfaced.
3. **Drought onset in Marathwada cotton** — `water_prob` 0.68 driven by SPI-14 and VPD per integrated-gradients.

Each scenario ships pre-computed payloads so the dashboard renders end-to-end without a live model call.

## Limitations

- **Weak-supervision labels** — stress forecasts train against threshold-derived proxies (SPI, temperature cutoffs, rainfall + drainage rules), not field-validated incidents. See `backend/data/training/dataset_card.md`.
- **Not field-calibrated** — forecast probabilities and fusion scores have not been tuned against agronomist observations.
- **Image classifier is pretrained** — PlantVillage weights generalise imperfectly to field-captured phone images.
- **Regional coverage** — training data covers a small set of Indian agri-zones; out-of-distribution locations will degrade.
- **Educational prototype** — does not replace professional agronomist advice.

## Project Structure

```
cropguard-ai/
├── backend/
│   ├── main.py                 # FastAPI app + lifespan + CORS
│   ├── config.py               # pydantic-settings
│   ├── database.py             # SQLite init
│   ├── models/schemas.py       # Pydantic request/response models
│   ├── services/               # ml, weather, soil, fusion, history, report
│   ├── routers/                # API handlers
│   ├── data/                   # Labels, recommendations, demo payloads
│   └── demo_images/            # Sample crop images
├── frontend/
│   └── src/
│       ├── app/                # Next.js pages
│       ├── components/         # UI, layout, analysis, charts
│       ├── lib/                # API client, constants, utilities
│       └── types/              # TypeScript definitions
├── docker-compose.yml
└── scripts/                    # Dataset build + model download helpers
```

## Academic Title

**Crop Stress Prediction and Analysis using Pretrained AI Models, Weather Data, and Soil Intelligence.**

---

*CropGuard AI — Educational prototype. Not for production agricultural advice.*
