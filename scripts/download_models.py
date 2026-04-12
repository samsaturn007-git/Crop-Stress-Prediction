#!/usr/bin/env python3
"""Pre-download ML models so the first request doesn't have to wait."""

import sys


def main():
    print("Downloading CropGuard AI models...")

    print("\n[1/2] Downloading MobileNetV2 plant disease model (~14MB)...")
    from transformers import AutoModelForImageClassification, AutoImageProcessor

    model_name = "linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification"
    AutoModelForImageClassification.from_pretrained(model_name)
    print(f"  Model downloaded: {model_name}")

    # Try model's own processor, fall back to google's
    try:
        AutoImageProcessor.from_pretrained(model_name)
        print(f"  Image processor downloaded: {model_name}")
    except Exception:
        fallback = "google/mobilenet_v2_1.0_224"
        AutoImageProcessor.from_pretrained(fallback)
        print(f"  Image processor downloaded (fallback): {fallback}")

    if "--include-fallback" in sys.argv:
        print("\n[2/2] Downloading CLIP fallback model (~600MB)...")
        from transformers import CLIPModel, CLIPProcessor

        clip_name = "openai/clip-vit-base-patch32"
        CLIPModel.from_pretrained(clip_name)
        CLIPProcessor.from_pretrained(clip_name)
        print(f"  CLIP model downloaded: {clip_name}")
    else:
        print("\n[2/2] Skipping CLIP fallback (use --include-fallback to download)")

    print("\nAll models ready!")


if __name__ == "__main__":
    main()
