"""
Label mapping for the PlantVillage 38-class plant disease model.
Maps model output labels to stress categories, severity, and display names.
"""

LABEL_MAP: dict[str, dict] = {
    # --- Apple ---
    "Apple___Apple_scab": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.55,
        "display_name": "Apple Scab",
    },
    "Apple___Black_rot": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.70,
        "display_name": "Apple Black Rot",
    },
    "Apple___Cedar_apple_rust": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.50,
        "display_name": "Cedar Apple Rust",
    },
    "Apple___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Apple",
    },
    # --- Blueberry ---
    "Blueberry___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Blueberry",
    },
    # --- Cherry ---
    "Cherry_(including_sour)___Powdery_mildew": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.50,
        "display_name": "Cherry Powdery Mildew",
    },
    "Cherry_(including_sour)___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Cherry",
    },
    # --- Corn (maize) ---
    "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.60,
        "display_name": "Corn Gray Leaf Spot",
    },
    "Corn_(maize)___Common_rust_": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.55,
        "display_name": "Corn Common Rust",
    },
    "Corn_(maize)___Northern_Leaf_Blight": {
        "stress_category": "Blight",
        "severity_base": 0.65,
        "display_name": "Corn Northern Leaf Blight",
    },
    "Corn_(maize)___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Corn",
    },
    # --- Grape ---
    "Grape___Black_rot": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.65,
        "display_name": "Grape Black Rot",
    },
    "Grape___Esca_(Black_Measles)": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.75,
        "display_name": "Grape Esca (Black Measles)",
    },
    "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)": {
        "stress_category": "Blight",
        "severity_base": 0.60,
        "display_name": "Grape Leaf Blight",
    },
    "Grape___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Grape",
    },
    # --- Orange ---
    "Orange___Haunglongbing_(Citrus_greening)": {
        "stress_category": "Bacterial Disease",
        "severity_base": 0.85,
        "display_name": "Citrus Greening (Huanglongbing)",
    },
    # --- Peach ---
    "Peach___Bacterial_spot": {
        "stress_category": "Bacterial Disease",
        "severity_base": 0.55,
        "display_name": "Peach Bacterial Spot",
    },
    "Peach___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Peach",
    },
    # --- Pepper, bell ---
    "Pepper,_bell___Bacterial_spot": {
        "stress_category": "Bacterial Disease",
        "severity_base": 0.55,
        "display_name": "Bell Pepper Bacterial Spot",
    },
    "Pepper,_bell___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Bell Pepper",
    },
    # --- Potato ---
    "Potato___Early_blight": {
        "stress_category": "Blight",
        "severity_base": 0.60,
        "display_name": "Potato Early Blight",
    },
    "Potato___Late_blight": {
        "stress_category": "Blight",
        "severity_base": 0.75,
        "display_name": "Potato Late Blight",
    },
    "Potato___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Potato",
    },
    # --- Raspberry ---
    "Raspberry___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Raspberry",
    },
    # --- Soybean ---
    "Soybean___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Soybean",
    },
    # --- Squash ---
    "Squash___Powdery_mildew": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.50,
        "display_name": "Squash Powdery Mildew",
    },
    # --- Strawberry ---
    "Strawberry___Leaf_scorch": {
        "stress_category": "Leaf Scorch",
        "severity_base": 0.55,
        "display_name": "Strawberry Leaf Scorch",
    },
    "Strawberry___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Strawberry",
    },
    # --- Tomato ---
    "Tomato___Bacterial_spot": {
        "stress_category": "Bacterial Disease",
        "severity_base": 0.55,
        "display_name": "Tomato Bacterial Spot",
    },
    "Tomato___Early_blight": {
        "stress_category": "Blight",
        "severity_base": 0.60,
        "display_name": "Tomato Early Blight",
    },
    "Tomato___Late_blight": {
        "stress_category": "Blight",
        "severity_base": 0.80,
        "display_name": "Tomato Late Blight",
    },
    "Tomato___Leaf_Mold": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.50,
        "display_name": "Tomato Leaf Mold",
    },
    "Tomato___Septoria_leaf_spot": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.60,
        "display_name": "Tomato Septoria Leaf Spot",
    },
    "Tomato___Spider_mites Two-spotted_spider_mite": {
        "stress_category": "Pest Damage",
        "severity_base": 0.55,
        "display_name": "Tomato Spider Mites",
    },
    "Tomato___Target_Spot": {
        "stress_category": "Fungal Disease",
        "severity_base": 0.55,
        "display_name": "Tomato Target Spot",
    },
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus": {
        "stress_category": "Viral Disease",
        "severity_base": 0.75,
        "display_name": "Tomato Yellow Leaf Curl Virus",
    },
    "Tomato___Tomato_mosaic_virus": {
        "stress_category": "Viral Disease",
        "severity_base": 0.70,
        "display_name": "Tomato Mosaic Virus",
    },
    "Tomato___healthy": {
        "stress_category": "Healthy",
        "severity_base": 0.0,
        "display_name": "Healthy Tomato",
    },
}


STRESS_CATEGORY_INFO: dict[str, dict] = {
    "Healthy": {
        "description": "No significant disease or stress detected. The plant appears to be in good condition.",
        "color": "#22c55e",  # green-500
    },
    "Fungal Disease": {
        "description": "Fungal infection detected. Common in warm, humid conditions. May spread to nearby plants if untreated.",
        "color": "#a855f7",  # purple-500
    },
    "Bacterial Disease": {
        "description": "Bacterial infection detected. Often enters through wounds or natural openings. Can be difficult to treat once established.",
        "color": "#ef4444",  # red-500
    },
    "Viral Disease": {
        "description": "Viral infection detected. Usually spread by insect vectors. Infected plants often cannot be cured and should be removed.",
        "color": "#f97316",  # orange-500
    },
    "Blight": {
        "description": "Blight condition detected. Rapid tissue death caused by fungal or oomycete pathogens. Requires immediate action.",
        "color": "#dc2626",  # red-600
    },
    "Pest Damage": {
        "description": "Pest damage detected. Insects or mites are feeding on the plant tissue, causing visible damage.",
        "color": "#eab308",  # yellow-500
    },
    "Nutrient/Abiotic Stress": {
        "description": "Non-biological stress detected. May be caused by nutrient deficiency, environmental extremes, or chemical damage.",
        "color": "#3b82f6",  # blue-500
    },
    "Leaf Scorch": {
        "description": "Leaf scorch detected. Browning of leaf margins caused by environmental stress, drought, or salt damage.",
        "color": "#f59e0b",  # amber-500
    },
}
