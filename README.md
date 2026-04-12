# CropGuard AI

**Crop Stress Prediction and Analysis using Pretrained AI Models, Weather Data, and Soil Intelligence**

CropGuard AI is an AI-powered crop stress analysis platform that uses a pretrained plant disease classification model together with live weather and soil data to estimate crop stress risk, explain likely causes, and provide actionable recommendations through a polished web dashboard.

---

## Features

- **Image-Based Disease Detection** — Upload a leaf/crop image for instant classification using a pretrained MobileNetV2 model (38 disease classes, 14 crop species)
- **Live Weather Integration** — Real-time conditions and 7-day forecasts from Open-Meteo (free, no API key needed)
- **Soil Intelligence** — Location-based soil properties from SoilGrids v2.0 (pH, organic carbon, texture, nutrients)
- **Multi-Signal Fusion Engine** — Transparent weighted scoring combining visual, weather, forecast, and soil signals
- **Interactive Dashboard** — Risk gauge, prediction charts, weather cards, soil profile, and recommendations
- **PDF Report Export** — Download professional analysis reports
- **Demo Mode** — 3 pre-analyzed scenarios for reliable presentation demos
- **Analysis History** — Browse and revisit previous analyses
- **Dark/Light Mode** — Premium UI with responsive design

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

Three pre-analyzed scenarios are included for reliable presentation:

1. **Tomato Late Blight** (Severe) — Fungal disease in hot, humid conditions
2. **Corn Common Rust** (Moderate) — Fungal infection with warm weather
3. **Healthy Apple** (Low) — Healthy crop in mild conditions

Access via the Demo Gallery page — no model loading or API calls required.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check + model status |
| POST | `/api/analyze/image` | Image-only inference |
| POST | `/api/analyze/full` | Full analysis (image + weather + soil) |
| GET | `/api/environment?lat=&lon=` | Weather + soil data |
| GET | `/api/history` | List previous analyses |
| GET | `/api/history/{id}` | Get full analysis by ID |
| GET | `/api/report/{id}` | Download PDF report |
| GET | `/api/demo/scenarios` | List demo scenarios |

## Model Fallback Strategy

1. **Primary**: MobileNetV2 pretrained on PlantVillage (38 classes, ~14MB)
2. **Fallback**: Google MobileNetV2 image processor if model's processor config is missing
3. **Graceful degradation**: If model fails entirely, environmental analysis still runs

## Limitations

- Uses **pretrained models** and **public data** — no custom training
- Designed as an **educational prototype** for academic purposes
- Does **not replace** agronomist judgment or professional advice
- Image inference reflects disease/anomaly signals, not direct abiotic stress measurement
- Risk scores are derived from multi-signal fusion, not field-calibrated data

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
