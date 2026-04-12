import json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from config import settings

router = APIRouter()


@router.get("/demo/scenarios")
async def list_demo_scenarios():
    data_path = settings.base_dir / "data" / "demo_scenarios.json"
    if not data_path.exists():
        raise HTTPException(status_code=404, detail="Demo scenarios not found")

    with open(data_path) as f:
        scenarios = json.load(f)

    return {"scenarios": scenarios}


@router.get("/demo/scenarios/{scenario_id}")
async def get_demo_scenario(scenario_id: str):
    data_path = settings.base_dir / "data" / "demo_scenarios.json"
    if not data_path.exists():
        raise HTTPException(status_code=404, detail="Demo scenarios not found")

    with open(data_path) as f:
        scenarios = json.load(f)

    for scenario in scenarios:
        if scenario["id"] == scenario_id:
            return scenario

    raise HTTPException(status_code=404, detail="Scenario not found")
