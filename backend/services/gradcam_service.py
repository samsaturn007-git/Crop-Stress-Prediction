"""
Grad-CAM heatmap generator for the MobileNetV2 plant disease classifier.

Hooks onto the last convolutional block (`model.features[-1]`), computes a
class-activation map for the predicted class, resizes to the original image
dimensions, and blends a jet colormap overlay.
"""

from __future__ import annotations

import base64
import io
import logging
from pathlib import Path
from typing import Optional

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

_JET_LUT: Optional[np.ndarray] = None


def _jet_lut() -> np.ndarray:
    """Build a 256-entry jet-ish colormap lookup (R,G,B uint8)."""
    global _JET_LUT
    if _JET_LUT is not None:
        return _JET_LUT
    x = np.linspace(0, 1, 256, dtype=np.float32)

    def _channel(center, width):
        return np.clip(1.0 - np.abs(x - center) / width, 0, 1)

    r = _channel(0.85, 0.35)
    g = _channel(0.5, 0.35)
    b = _channel(0.15, 0.35)
    lut = np.stack([r, g, b], axis=-1)
    _JET_LUT = (lut * 255).astype(np.uint8)
    return _JET_LUT


def _pil_to_tensor(img: Image.Image):
    import torch
    arr = np.asarray(img.convert("RGB").resize((224, 224)), dtype=np.float32) / 255.0
    # MobileNetV2 mean/std for imagenet — sufficient for localization
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    arr = (arr - mean) / std
    tensor = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0).float()
    return tensor


def generate(image_path: Path, pipeline) -> Optional[str]:
    """
    Run Grad-CAM and return a base64-encoded JPEG overlay image (data URL).

    Returns ``None`` on any failure — caller should treat heatmap as optional.
    """
    if pipeline is None:
        return None
    try:
        import torch

        model = pipeline.model
        model.eval()

        # Locate the last conv block. HuggingFace wraps MobileNetV2 as
        # `model.mobilenet_v2.layer[-1]` OR exposes `.features[-1]` directly.
        target_layer = None
        for path in (
            ("mobilenet_v2", "layer"),
            ("features",),
        ):
            obj = model
            ok = True
            for attr in path:
                obj = getattr(obj, attr, None)
                if obj is None:
                    ok = False
                    break
            if ok:
                try:
                    target_layer = obj[-1]
                    break
                except Exception:
                    continue
        if target_layer is None:
            logger.warning("Grad-CAM: could not locate a target conv layer on model")
            return None

        activations: dict = {}
        gradients: dict = {}

        def fwd_hook(_m, _i, output):
            activations["v"] = output.detach()

        def bwd_hook(_m, _grad_in, grad_out):
            gradients["v"] = grad_out[0].detach()

        h1 = target_layer.register_forward_hook(fwd_hook)
        h2 = target_layer.register_full_backward_hook(bwd_hook)

        try:
            orig = Image.open(image_path).convert("RGB")
            x = _pil_to_tensor(orig)
            # Match model device (CPU / CUDA / MPS)
            try:
                device = next(model.parameters()).device
                x = x.to(device)
            except StopIteration:
                pass
            x.requires_grad_(True)

            out = model(x)
            logits = out.logits if hasattr(out, "logits") else out
            pred_idx = int(logits.argmax(dim=1).item())
            score = logits[0, pred_idx]
            model.zero_grad()
            score.backward()

            act = activations.get("v")
            grad = gradients.get("v")
            if act is None or grad is None:
                return None

            # Grad-CAM: channel-wise weights = global-average-pooled gradients
            weights = grad.mean(dim=(2, 3), keepdim=True)
            cam = (weights * act).sum(dim=1, keepdim=True)
            cam = torch.relu(cam)
            cam = cam[0, 0].cpu().numpy()
            if cam.max() <= 0:
                return None
            cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)

            # Resize cam to original image size, blend jet overlay.
            cam_img = Image.fromarray((cam * 255).astype(np.uint8)).resize(
                orig.size, Image.BILINEAR
            )
            cam_arr = np.asarray(cam_img)
            lut = _jet_lut()
            heat_rgb = lut[cam_arr]  # H,W,3 uint8

            orig_arr = np.asarray(orig, dtype=np.float32)
            alpha = 0.45
            blended = (1 - alpha) * orig_arr + alpha * heat_rgb.astype(np.float32)
            blended = np.clip(blended, 0, 255).astype(np.uint8)

            out_img = Image.fromarray(blended)
            buf = io.BytesIO()
            out_img.save(buf, format="JPEG", quality=82)
            encoded = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/jpeg;base64,{encoded}"
        finally:
            h1.remove()
            h2.remove()
    except Exception as exc:
        logger.warning("Grad-CAM failed: %s", exc)
        return None


def save_jpeg_bytes(data_url: str) -> Optional[bytes]:
    """Extract raw JPEG bytes from a data URL produced by ``generate``."""
    if not data_url or "," not in data_url:
        return None
    try:
        return base64.b64decode(data_url.split(",", 1)[1])
    except Exception:
        return None
