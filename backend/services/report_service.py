"""
PDF report generation service using ReportLab.
Generates a professional crop stress analysis report as a BytesIO PDF buffer.
"""

from __future__ import annotations

import logging
from io import BytesIO
from pathlib import Path

from models.schemas import AnalysisResult

logger = logging.getLogger(__name__)

# Color map for risk bands
_BAND_COLORS: dict[str, tuple[float, float, float]] = {
    "Low": (0.13, 0.77, 0.37),       # green
    "Moderate": (0.92, 0.86, 0.08),   # yellow
    "High": (0.97, 0.60, 0.09),       # orange
    "Severe": (0.93, 0.27, 0.27),     # red
}


class ReportService:
    """Generate PDF reports from analysis results."""

    def generate(self, analysis: AnalysisResult) -> BytesIO:
        """
        Render a complete PDF report and return it as a BytesIO buffer.

        Parameters
        ----------
        analysis : AnalysisResult
            The full analysis result to render.

        Returns
        -------
        BytesIO
            PDF content ready for streaming or saving.
        """
        try:
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import A4
            from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
            from reportlab.lib.units import cm, mm
            from reportlab.platypus import (
                Image as RLImage,
                Paragraph,
                SimpleDocTemplate,
                Spacer,
                Table,
                TableStyle,
            )
        except ImportError as exc:
            raise RuntimeError(
                "reportlab is required for PDF generation. Install with: pip install reportlab"
            ) from exc

        buffer = BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            leftMargin=2 * cm,
            rightMargin=2 * cm,
            topMargin=2 * cm,
            bottomMargin=2 * cm,
        )

        styles = getSampleStyleSheet()
        story: list = []

        # Custom styles
        title_style = ParagraphStyle(
            "ReportTitle",
            parent=styles["Title"],
            fontSize=20,
            spaceAfter=12,
        )
        heading_style = ParagraphStyle(
            "ReportHeading",
            parent=styles["Heading2"],
            fontSize=14,
            spaceBefore=16,
            spaceAfter=8,
        )
        body_style = styles["BodyText"]
        small_style = ParagraphStyle(
            "SmallText",
            parent=styles["BodyText"],
            fontSize=8,
            textColor=colors.grey,
        )

        # ---- 1. Title ----
        story.append(Paragraph("CropGuard AI - Crop Stress Analysis Report", title_style))
        story.append(Spacer(1, 6 * mm))

        # ---- 2. Analysis Metadata ----
        story.append(Paragraph("Analysis Details", heading_style))
        meta_data = [
            ["Analysis ID:", analysis.id],
            ["Date:", analysis.created_at],
            ["Crop:", analysis.crop_name],
            ["Location:", f"{analysis.latitude:.4f}, {analysis.longitude:.4f}"],
        ]
        meta_table = Table(meta_data, colWidths=[4 * cm, 12 * cm])
        meta_table.setStyle(TableStyle([
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 10),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(meta_table)
        story.append(Spacer(1, 4 * mm))

        # ---- 3. Risk Score ----
        story.append(Paragraph("Risk Assessment", heading_style))
        band_color = _BAND_COLORS.get(analysis.risk_band, (0.5, 0.5, 0.5))
        hex_color = "#{:02x}{:02x}{:02x}".format(
            int(band_color[0] * 255),
            int(band_color[1] * 255),
            int(band_color[2] * 255),
        )
        risk_text = (
            f'Risk Score: <font color="{hex_color}"><b>{analysis.risk_score:.0f}/100</b></font> '
            f'&nbsp; Band: <font color="{hex_color}"><b>{analysis.risk_band}</b></font>'
        )
        story.append(Paragraph(risk_text, body_style))
        story.append(Paragraph(f"Primary Cause: {analysis.primary_cause}", body_style))
        if analysis.secondary_cause:
            story.append(Paragraph(f"Secondary Cause: {analysis.secondary_cause}", body_style))
        story.append(Spacer(1, 2 * mm))
        story.append(Paragraph(analysis.explanation, body_style))
        story.append(Spacer(1, 4 * mm))

        # ---- 4. Image Analysis ----
        if analysis.visual is not None:
            story.append(Paragraph("Image Analysis", heading_style))

            # Try to include the uploaded image (local path or Supabase URL)
            image_path_str = analysis.image_path or ""
            try:
                if image_path_str.startswith("http"):
                    # Download from Supabase Storage
                    import httpx
                    resp = httpx.get(image_path_str, timeout=15.0)
                    if resp.status_code == 200:
                        img_buf = BytesIO(resp.content)
                        img = RLImage(img_buf, width=8 * cm, height=6 * cm)
                        img.hAlign = "LEFT"
                        story.append(img)
                        story.append(Spacer(1, 3 * mm))
                else:
                    image_path = Path(image_path_str)
                    if image_path.exists() and image_path.suffix.lower() in (".jpg", ".jpeg", ".png", ".bmp"):
                        img = RLImage(str(image_path), width=8 * cm, height=6 * cm)
                        img.hAlign = "LEFT"
                        story.append(img)
                        story.append(Spacer(1, 3 * mm))
            except Exception:
                pass

            vis = analysis.visual
            vis_data = [
                ["Top Prediction:", vis.top_prediction.replace("_", " ")],
                ["Confidence:", f"{vis.top_confidence * 100:.1f}%"],
                ["Stress Category:", vis.stress_category],
                ["Health Score:", f"{vis.health_score:.0f}/100"],
                ["Visual Stress Score:", f"{vis.visual_stress_score:.0f}/100"],
                ["Disease Detected:", "Yes" if vis.disease_flag else "No"],
            ]
            severity_pct = analysis.severity_percent
            if severity_pct is None and vis.severity_percent is not None:
                severity_pct = vis.severity_percent
            if severity_pct is not None:
                vis_data.append(["Severity (estimated):", f"{severity_pct:.1f}% leaf area"])
            vis_table = Table(vis_data, colWidths=[5 * cm, 11 * cm])
            vis_table.setStyle(TableStyle([
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]))
            story.append(vis_table)
            story.append(Spacer(1, 4 * mm))

            # Grad-CAM heatmap (if stored)
            heatmap_src = analysis.heatmap_url or ""
            if heatmap_src:
                try:
                    from config import settings as _settings
                    if heatmap_src.startswith("http"):
                        import httpx
                        resp = httpx.get(heatmap_src, timeout=15.0)
                        if resp.status_code == 200:
                            img_buf = BytesIO(resp.content)
                            story.append(Paragraph("Model Attention (Grad-CAM)", heading_style))
                            story.append(RLImage(img_buf, width=8 * cm, height=6 * cm))
                            story.append(Spacer(1, 4 * mm))
                    elif heatmap_src.startswith("/heatmaps/"):
                        local_hm = _settings.heatmaps_dir / Path(heatmap_src).name
                        if local_hm.exists():
                            story.append(Paragraph("Model Attention (Grad-CAM)", heading_style))
                            story.append(RLImage(str(local_hm), width=8 * cm, height=6 * cm))
                            story.append(Spacer(1, 4 * mm))
                except Exception:
                    pass

        # ---- 5. Weather Summary ----
        if analysis.weather is not None:
            story.append(Paragraph("Weather Summary", heading_style))
            w = analysis.weather
            weather_data = [
                ["Metric", "Value"],
                ["Temperature", f"{w.current.temperature:.1f} \u00b0C"],
                ["Humidity", f"{w.current.humidity:.0f}%"],
                ["Precipitation", f"{w.current.precipitation:.1f} mm"],
                ["Wind Speed", f"{w.current.wind_speed:.1f} km/h"],
                ["Heat Risk", f"{w.heat_risk:.0f}/100"],
                ["Drought Risk", f"{w.drought_risk:.0f}/100"],
                ["Waterlogging Risk", f"{w.waterlogging_risk:.0f}/100"],
                ["Severity Score", f"{w.severity_score:.0f}/100"],
            ]
            w_table = Table(weather_data, colWidths=[5 * cm, 11 * cm])
            w_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d1d5db")),
            ]))
            story.append(w_table)
            story.append(Spacer(1, 4 * mm))

        # ---- 5b. 48-hour Stress Forecast (Phase 3) ----
        if analysis.stress_forecast is not None:
            sf = analysis.stress_forecast
            story.append(Paragraph(f"{sf.lead_hours}-hour Stress Forecast", heading_style))
            probs_rows = [
                ["Stress type", "Probability", "Status"],
                [
                    "Heat stress",
                    f"{sf.heat_prob * 100:.0f}%",
                    "ALERT" if sf.heat_prob >= 0.6 else "ok",
                ],
                [
                    "Water stress (drought)",
                    f"{sf.water_prob * 100:.0f}%",
                    "ALERT" if sf.water_prob >= 0.6 else "ok",
                ],
                [
                    "Waterlogging",
                    f"{sf.waterlog_prob * 100:.0f}%",
                    "ALERT" if sf.waterlog_prob >= 0.6 else "ok",
                ],
            ]
            probs_table = Table(probs_rows, colWidths=[7 * cm, 4 * cm, 5 * cm])
            probs_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d1d5db")),
            ]))
            story.append(probs_table)
            story.append(Spacer(1, 2 * mm))
            story.append(Paragraph(
                f"Model: {sf.model_version} &middot; confidence "
                f"{sf.confidence * 100:.0f}% &middot; generated "
                f"{sf.generated_at.isoformat()}",
                small_style,
            ))
            story.append(Spacer(1, 4 * mm))

            # ---- 5c. Model Drivers (XAI) ----
            if sf.top_drivers:
                story.append(Paragraph("Model Drivers (XAI)", heading_style))
                story.append(Paragraph(
                    "Integrated-gradients attribution for the dominant stress class. "
                    "Positive values push the probability up, negative values pull it down.",
                    body_style,
                ))
                driver_rows = [["Feature", "Contribution", "Direction"]]
                for d in sf.top_drivers[:5]:
                    arrow = "up" if d.contribution >= 0 else "down"
                    driver_rows.append([
                        d.feature.replace("_", " "),
                        f"{d.contribution:+.4f}",
                        arrow,
                    ])
                d_table = Table(driver_rows, colWidths=[8 * cm, 4 * cm, 4 * cm])
                d_table.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d1d5db")),
                ]))
                story.append(d_table)
                story.append(Spacer(1, 4 * mm))

        # ---- 6. Soil Summary ----
        if analysis.soil is not None:
            story.append(Paragraph("Soil Summary", heading_style))
            s = analysis.soil
            soil_rows = [["Property", "Value", "Unit", "Rating"]]
            for prop in s.properties:
                soil_rows.append([prop.name, f"{prop.value:.2f}", prop.unit, prop.rating])
            soil_rows.append(["Texture Class", s.texture_class, "", ""])
            soil_rows.append(["Vulnerability Score", f"{s.vulnerability_score:.0f}/100", "", ""])

            s_table = Table(soil_rows, colWidths=[4.5 * cm, 3 * cm, 3 * cm, 5.5 * cm])
            s_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e5e7eb")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d1d5db")),
            ]))
            story.append(s_table)
            story.append(Spacer(1, 4 * mm))

        # ---- 7. Recommendations ----
        story.append(Paragraph("Recommendations", heading_style))
        for i, rec in enumerate(analysis.recommendations, 1):
            story.append(Paragraph(f"{i}. {rec}", body_style))
        story.append(Spacer(1, 6 * mm))

        # ---- 8. Disclaimer ----
        disclaimer = (
            "Disclaimer: This report is generated by an AI-based system for informational "
            "purposes only. The analysis is based on image classification models and publicly "
            "available weather and soil data. Results should be verified by qualified "
            "agricultural professionals before making management decisions. CropGuard AI "
            "does not guarantee the accuracy of predictions."
        )
        story.append(Paragraph(disclaimer, small_style))

        # Build PDF
        try:
            doc.build(story)
        except Exception as exc:
            logger.error("Failed to build PDF report: %s", exc)
            raise RuntimeError(f"PDF generation failed: {exc}") from exc

        buffer.seek(0)
        return buffer


# Singleton instance
report_service = ReportService()
