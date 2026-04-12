import aiosqlite
import json
from pathlib import Path
from config import settings

DB_PATH = settings.database_path


async def get_db():
    db = await aiosqlite.connect(str(DB_PATH))
    db.row_factory = aiosqlite.Row
    try:
        yield db
    finally:
        await db.close()


async def init_db():
    async with aiosqlite.connect(str(DB_PATH)) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS analyses (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                image_path TEXT,
                crop_name TEXT,
                latitude REAL,
                longitude REAL,
                top_prediction TEXT,
                confidence REAL,
                stress_category TEXT,
                all_predictions TEXT,
                weather_data TEXT,
                soil_data TEXT,
                risk_score REAL,
                risk_band TEXT,
                primary_cause TEXT,
                secondary_cause TEXT,
                recommendations TEXT,
                explanation TEXT,
                contributing_factors TEXT,
                analysis_mode TEXT DEFAULT 'full'
            )
        """)
        await db.commit()
