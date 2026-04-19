# CropGuard AI

**Predictive Framework for Crop Stress Forecasting using Time-Series Weather, Soil Intelligence, and Pretrained Vision Models**

CropGuard AI is a **predictive**, not reactive, crop-stress platform. It forecasts the probability of abiotic stress — heat, water (drought), and waterlogging — over a 24–48h lead-time window so growers can act *before* visible damage, and augments that forecast with an image-based disease classifier for visual confirmation when a leaf is sampled.

---

## Features

- **48-hour Abiotic Stress Forecast** — BiLSTM + attention time-series model outputs calibrated heat / water / waterlog probabilities over a defined lead-time window, with integrated-gradients (XAI) driver attribution surfaced on the dashboard and in the PDF report.
- **Lead-Time Alert Framework** — Scheduled poller re-scores tracked locations every 3h; a probability above 0.6 fires a deduped in-app alert with suggested mitigation and top model drivers.
- **Visual Confirmation (Image Classifier)** — Upload a leaf/crop image for optional MobileNetV2 inference (38 disease classes) that complements the forecast when the grower has a sample in hand.
- **Weather + Soil Pipeline** — Historical and live ingestion from Open-Meteo / NASA POWER (weather) and SoilGrids v2.0 (soil) drives both the forecast features and the fusion-engine current-state risk score.
- **Predictive Dashboard** — "Current State" gauge (multi-signal fusion) side-by-side with the "Predicted Stress (next 48h)" chart and SHAP-style driver panel.
- **Alert Inbox** — Historical threshold-crossing forecasts with filters and click-through to full driver explanations.
- **PDF Report Export** — Includes the 48-hour stress forecast and model drivers sections alongside the visual analysis.
- **Demo Mode** — Three scripted end-to-end scenarios covering the three abiotic stress types.

## Tech Stack

### Frontend
- Next.js 16 (App Router)
- TypeScript
- Tailwind CSS v4
- shadcn/ui
- Framer Motion
- Recharts

### Backend
- FastAPI
- Python 3.10+
- Pydantic v2
- Transformers (HuggingFace)
- PyTorch
- httpx
- aiosqlite
- ReportLab

### AI / Data
- **Model**: `linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification` (MobileNetV2, PlantVillage dataset)
- **Weather**: Open-Meteo API (free, no key)
- **Soil**: SoilGrids v2.0 by ISRIC (free, no key)

## Architecture

```
┌─────────────────┐     ┌──────────────────────────────────────┐
│                  │     │              FastAPI Backend          │
│   Next.js        │     │                                      │
│   Frontend       │────▶│  ┌──────────┐  ┌─────────────────┐  │
│                  │     │  │ ML Service│  │ Weather Service  │  │
│  - Landing Page  │     │  │ (MobileNet│  │ (Open-Meteo)    │  │
│  - Analyze Page  │     │  │  V2)      │  └─────────────────┘  │
│  - Demo Gallery  │     │  └──────────┘  ┌─────────────────┐  │
│  - History       │     │                │ Soil Service     │  │
│  - About         │     │  ┌──────────┐  │ (SoilGrids)     │  │
│                  │     │  │ Fusion   │  └─────────────────┘  │
└─────────────────┘     │  │ Engine   │                        │
                        │  └──────────┘  ┌─────────────────┐  │
                        │                │ SQLite + Reports │  │
                        │                └─────────────────┘  │
                        └──────────────────────────────────────┘
```

## Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- npm

### Backend Setup

```bash
cd backend

# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Copy env file
cp .env.example .env

# Start the server (model downloads automatically on first run, ~14MB)
uvicorn main:app --reload --port 8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

### Access the App
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs

## Fusion Engine

The stress scoring uses a transparent weighted formula:

| Signal | Weight | Source |
|--------|--------|--------|
| Visual stress (image model) | 40% | MobileNetV2 inference |
| Current weather severity | 25% | Open-Meteo current conditions |
| Forecast severity | 20% | Open-Meteo 7-day forecast |
| Soil vulnerability | 15% | SoilGrids properties |

If a data source is unavailable, its weight is redistributed proportionally among available sources.

### Risk Bands
- **Low** (0-24): Normal conditions, continue monitoring
- **Moderate** (25-49): Some stress indicators detected
- **High** (50-74): Significant stress risk identified
- **Severe** (75-100): Critical conditions requiring immediate attention

## Demo Mode

Three scripted end-to-end scenarios demonstrate the predictive pipeline:

1. **Pre-heatwave Punjab wheat field** — `heat_prob` ramps from 0.12 → 0.78 over the 48h horizon; fusion "current state" still reads Moderate while the forecast already crosses the alert threshold (lead-time ≈ 36h).
2. **Monsoon waterlogging in Kerala paddy** — `waterlog_prob` of 0.71 at 48h driven by 72h rainfall + poor-drainage soil features; lead-time banner surfaces drainage-clearance mitigation.
3. **Drought onset in Marathwada cotton** — 14-day SPI and soil-water balance drive `water_prob` to 0.68; top drivers are SPI-14 and VPD per integrated-gradients.

Access via the Demo Gallery page — each scenario includes the full forecast payload (probabilities, top drivers, confidence, lead hours) so the dashboard renders the predictive experience end-to-end without a live model call.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check + model status |
| POST | `/api/analyze/image` | Image-only inference |
| POST | `/api/analyze/full` | Full analysis (image + weather + soil + stress forecast) |
| GET | `/api/analyze/forecast/stress?lat=&lon=&lead_hours=48` | **Predictive**: abiotic-stress probabilities + XAI drivers |
| GET | `/api/alerts/stress` | Historical lead-time stress alerts (threshold-crossings) |
| GET | `/api/environment?lat=&lon=` | Weather + soil data |
| GET | `/api/history` | List previous analyses |
| GET | `/api/history/{id}` | Get full analysis by ID |
| GET | `/api/report/{id}` | Download PDF report (includes forecast + XAI sections) |
| GET | `/api/demo/scenarios` | List demo scenarios |

## Model Fallback Strategy

1. **Primary**: MobileNetV2 pretrained on PlantVillage (38 classes, ~14MB)
2. **Fallback**: Google MobileNetV2 image processor if model's processor config is missing
3. **Graceful degradation**: If model fails entirely, environmental analysis still runs

## Limitations

- **Weak-supervision training labels** — the BiLSTM stress forecast is trained against threshold-derived labels (SPI < −1 for drought, T_air > crop-specific cutoff for heat, rainfall + poor-drainage rule for waterlogging). These are *proxies* for ground truth, not field-validated incident reports, and the `dataset_card.md` in `backend/data/training/` documents the exact rules and their known failure modes.
- **Not field-calibrated** — neither the forecast probabilities nor the fusion "current state" score has been tuned against in-field agronomist observations. Treat outputs as decision-support signals, not diagnoses.
- **Image classifier is pretrained, not retrained** — disease labels come from PlantVillage via MobileNetV2; field-captured phones under variable lighting will generalise imperfectly.
- **Regional coverage** — the forecast model is trained on a small set of Indian agri-zones. Out-of-distribution locations (different climate regimes) will produce lower-quality probabilities, and the `confidence` field is a calibration proxy, not a guarantee.
- **Educational prototype** — designed for academic submission alignment with the project PPT; does not replace agronomist judgment or professional advice.

## Project Structure

```
cropguard-ai/
├── backend/
│   ├── main.py              # FastAPI app with CORS and lifespan
│   ├── config.py             # Settings via pydantic-settings
│   ├── database.py           # SQLite init
│   ├── models/schemas.py     # Pydantic request/response models
│   ├── services/
│   │   ├── ml_service.py     # Model loading + inference
│   │   ├── weather_service.py # Open-Meteo client
│   │   ├── soil_service.py   # SoilGrids client
│   │   ├── fusion_engine.py  # Weighted risk scoring
│   │   ├── history_service.py # SQLite CRUD
│   │   └── report_service.py # PDF generation
│   ├── routers/              # API route handlers
│   ├── data/
│   │   ├── label_mapping.py  # 38 PlantVillage labels → stress categories
│   │   ├── recommendations.py # Contextual farming advice
│   │   └── demo_scenarios.json # Pre-computed demo data
│   └── demo_images/          # Sample crop images
├── frontend/
│   └── src/
│       ├── app/              # Next.js pages (landing, analyze, demo, history, about)
│       ├── components/       # React components (UI, layout, analysis, charts)
│       ├── lib/              # API client, constants, utilities
│       └── types/            # TypeScript type definitions
└── README.md
```

## Academic Title

**Crop Stress Prediction and Analysis using Pretrained AI Models, Weather Data, and Soil Intelligence**

---

*CropGuard AI — Educational Prototype — Not for production agricultural advice*
