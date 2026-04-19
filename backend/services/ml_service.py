"""
ML model inference service for plant disease classification.
Uses the MobileNetV2 model fine-tuned on PlantVillage dataset.
"""

from __future__ import annotations

import logging
from pathlib import Path

from models.schemas import ImageAnalysisResult, Prediction
from config import settings
from data.label_mapping import LABEL_MAP

logger = logging.getLogger(__name__)


class MobileNetProvider:
    """Lazy-loaded image classification pipeline using HuggingFace transformers."""

    def __init__(self, model_name: str | None = None):
        self._model_name = model_name or settings.primary_model
        self._pipeline = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def load(self) -> None:
        """Load the model pipeline. Called once at application startup."""
        if self._pipeline is not None:
            return
        try:
            from transformers import (
                pipeline as hf_pipeline,
                AutoModelForImageClassification,
                AutoImageProcessor,
            )

            logger.info("Loading ML model: %s", self._model_name)
            # Load model directly
            model = AutoModelForImageClassification.from_pretrained(self._model_name)
            # Use a compatible MobileNetV2 image processor
            try:
                processor = AutoImageProcessor.from_pretrained(self._model_name)
            except Exception:
                logger.info("Using fallback image processor for MobileNetV2")
                processor = AutoImageProcessor.from_pretrained(
                    "google/mobilenet_v2_1.0_224"
                )
            self._pipeline = hf_pipeline(
                "image-classification",
                model=model,
                image_processor=processor,
            )
            logger.info("ML model loaded successfully.")
        except Exception as exc:
            logger.error("Failed to load ML model: %s", exc)
            self._pipeline = None

    @property
    def is_loaded(self) -> bool:
        return self._pipeline is not None

    # ------------------------------------------------------------------
    # Inference
    # ------------------------------------------------------------------

    @staticmethod
    def _crop_key(crop_name: str) -> str:
        """Normalise crop_name to a lowercase token for label matching."""
        return crop_name.lower().strip()

    @staticmethod
    def _label_matches_crop(label: str, crop_key: str) -> bool:
        """Return True if the PlantVillage label belongs to the declared crop."""
        label_lower = label.lower()
        # Direct prefix match covers most cases (e.g. "tomato" in "Tomato___...")
        if label_lower.startswith(crop_key):
            return True
        # Handle common aliases used in PlantVillage labels
        aliases: dict[str, list[str]] = {
            "pepper": ["pepper,_bell", "bell pepper"],
            "bell pepper": ["pepper,_bell"],
            "maize": ["corn_(maize)"],
            "corn": ["corn_(maize)"],
            "cherry": ["cherry_(including_sour)"],
        }
        for alias in aliases.get(crop_key, []):
            if label_lower.startswith(alias):
                return True
        return False

    def classify(self, image_path: Path, crop_name: str | None = None) -> ImageAnalysisResult:
        """
        Run inference on a single image and return structured results.

        Parameters
        ----------
        image_path : Path
            Absolute path to the image file on disk.
        crop_name : str | None
            User-declared crop type. When provided, predictions are re-ranked
            so that labels matching this crop are preferred over visually
            similar labels from other crops (e.g. tomato vs bell pepper).

        Returns
        -------
        ImageAnalysisResult
            Structured analysis with predictions, scores, and explanation.
        """
        if not self.is_loaded:
            raise RuntimeError("ML model is not loaded. Call load() first.")

        try:
            raw_results = self._pipeline(str(image_path), top_k=38)
        except Exception as exc:
            logger.error("Inference failed for %s: %s", image_path, exc)
            raise RuntimeError(f"Image classification failed: {exc}") from exc

        crop_key = self._crop_key(crop_name) if crop_name else ""

        # Build full prediction list
        all_predictions: list[Prediction] = []
        for item in raw_results:
            label = item["label"]
            confidence = float(item["score"])
            mapping = LABEL_MAP.get(label, {
                "stress_category": "Unknown",
                "severity_base": 0.5,
                "display_name": label.replace("_", " "),
            })
            all_predictions.append(Prediction(
                label=label,
                confidence=round(confidence, 4),
                stress_category=mapping["stress_category"],
            ))

        # When crop_name is given, pick the highest-confidence label that matches
        # the declared crop as the effective top prediction, then fill remaining
        # top-5 slots from the overall ranking (excluding that winner).
        if crop_key:
            crop_match = next(
                (p for p in all_predictions if self._label_matches_crop(p.label, crop_key)),
                None,
            )
            if crop_match:
                others = [p for p in all_predictions if p.label != crop_match.label][:4]
                predictions = [crop_match] + others
            else:
                predictions = all_predictions[:5]
        else:
            predictions = all_predictions[:5]

        top = predictions[0]
        top_mapping = LABEL_MAP.get(top.label, {
            "stress_category": "Unknown",
            "severity_base": 0.5,
            "display_name": top.label.replace("_", " "),
        })

        # Compute scores
        severity_base = top_mapping["severity_base"]
        # visual_stress_score: weighted blend of severity_base and confidence
        visual_stress_score = round(
            min(100.0, severity_base * 100.0 * top.confidence + (1 - top.confidence) * 10), 1
        )
        health_score = round(100.0 - visual_stress_score, 1)

        # Disease flag: true if top prediction is not Healthy
        disease_flag = top_mapping["stress_category"] != "Healthy"

        # Explanation
        display_name = top_mapping["display_name"]
        category = top_mapping["stress_category"]
        if disease_flag:
            explanation = (
                f"Visual analysis detected {display_name} with "
                f"{top.confidence * 100:.1f}% confidence. "
                f"This is classified as {category}."
            )
        else:
            explanation = (
                f"The plant appears healthy ({display_name}) with "
                f"{top.confidence * 100:.1f}% confidence. "
                f"No significant disease or stress indicators found."
            )

        return ImageAnalysisResult(
            top_prediction=top.label,
            top_confidence=round(top.confidence, 4),
            top_5_predictions=predictions,
            stress_category=category,
            health_score=health_score,
            visual_stress_score=visual_stress_score,
            disease_flag=disease_flag,
            explanation=explanation,
        )


# Singleton instance
ml_service = MobileNetProvider()
