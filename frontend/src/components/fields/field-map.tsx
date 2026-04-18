"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface FieldMapProps {
  boundary?: unknown;           // GeoJSON geometry (Polygon/MultiPolygon/FeatureCollection)
  boundaries?: Array<{ id: string; name: string; boundary: unknown; selected?: boolean }>;
  center?: [number, number];    // [lat, lon]
  zoom?: number;
  editable?: boolean;
  onBoundaryChange?: (geometry: unknown | null) => void;
  height?: number | string;
  onFeatureClick?: (id: string) => void;
}

const DEFAULT_CENTER: [number, number] = [20.0, 77.0];

export function FieldMap({
  boundary,
  boundaries,
  center = DEFAULT_CENTER,
  zoom = 5,
  editable = false,
  onBoundaryChange,
  height = 380,
  onFeatureClick,
}: FieldMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const drawingRef = useRef<L.Polyline | L.Polygon | null>(null);
  const pointsRef = useRef<L.LatLng[]>([]);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const boundaryLayerRef = useRef<L.GeoJSON | null>(null);
  const multiLayerRef = useRef<L.LayerGroup | null>(null);
  const [drawing, setDrawing] = useState(false);

  // Initialize
  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView(center, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    multiLayerRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    // Force invalidate size once layout settles (prevents grey tiles).
    setTimeout(() => map.invalidateSize(), 50);

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw read-only boundary
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;
    if (boundaryLayerRef.current) {
      boundaryLayerRef.current.remove();
      boundaryLayerRef.current = null;
    }
    if (!boundary) return;
    try {
      const feature = { type: "Feature", geometry: boundary, properties: {} } as unknown as GeoJSON.Feature;
      const layer = L.geoJSON(feature, {
        style: { color: "#003629", weight: 2, fillColor: "#10b981", fillOpacity: 0.25 },
      }).addTo(map);
      boundaryLayerRef.current = layer;
      const b = layer.getBounds();
      if (b.isValid()) map.fitBounds(b, { padding: [24, 24] });
    } catch {
      /* invalid geometry — ignore */
    }
  }, [boundary]);

  // Draw multiple boundaries (farm detail)
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !multiLayerRef.current) return;
    multiLayerRef.current.clearLayers();
    if (!boundaries || boundaries.length === 0) return;
    const allBounds: L.LatLngBounds[] = [];
    for (const b of boundaries) {
      if (!b.boundary) continue;
      try {
        const feat = { type: "Feature", geometry: b.boundary, properties: { id: b.id } } as unknown as GeoJSON.Feature;
        const color = b.selected ? "#003629" : "#2f855a";
        const layer = L.geoJSON(feat, {
          style: { color, weight: 2, fillColor: "#10b981", fillOpacity: b.selected ? 0.35 : 0.18 },
        });
        layer.bindTooltip(b.name, { sticky: true });
        if (onFeatureClick) {
          layer.on("click", () => onFeatureClick(b.id));
        }
        layer.addTo(multiLayerRef.current!);
        const lb = layer.getBounds();
        if (lb.isValid()) allBounds.push(lb);
      } catch { /* skip */ }
    }
    if (allBounds.length > 0) {
      const merged = allBounds.reduce((acc, b) => acc.extend(b), L.latLngBounds(allBounds[0].getSouthWest(), allBounds[0].getNorthEast()));
      map.fitBounds(merged, { padding: [24, 24] });
    }
  }, [boundaries, onFeatureClick]);

  // Drawing handlers
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !editable) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      if (!drawing) return;
      pointsRef.current.push(e.latlng);
      redrawDraft();
    };
    const onDoubleClick = () => {
      if (!drawing) return;
      finishDraw();
    };
    map.on("click", onClick);
    map.on("dblclick", onDoubleClick);
    map.doubleClickZoom.disable();
    return () => {
      map.off("click", onClick);
      map.off("dblclick", onDoubleClick);
      map.doubleClickZoom.enable();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing, editable]);

  function redrawDraft() {
    const map = leafletMapRef.current;
    if (!map) return;
    if (drawingRef.current) {
      drawingRef.current.remove();
      drawingRef.current = null;
    }
    markerLayerRef.current?.clearLayers();
    const pts = pointsRef.current;
    if (pts.length === 1) {
      L.circleMarker(pts[0], { radius: 4, color: "#003629", fillColor: "#fff", fillOpacity: 1 })
        .addTo(markerLayerRef.current!);
    } else if (pts.length === 2) {
      drawingRef.current = L.polyline(pts, { color: "#003629", weight: 2, dashArray: "4 4" }).addTo(map);
    } else if (pts.length >= 3) {
      drawingRef.current = L.polygon(pts, {
        color: "#003629",
        weight: 2,
        fillColor: "#10b981",
        fillOpacity: 0.2,
      }).addTo(map);
    }
  }

  function startDraw() {
    if (!editable) return;
    pointsRef.current = [];
    setDrawing(true);
    if (drawingRef.current) {
      drawingRef.current.remove();
      drawingRef.current = null;
    }
    if (boundaryLayerRef.current) {
      boundaryLayerRef.current.remove();
      boundaryLayerRef.current = null;
    }
    markerLayerRef.current?.clearLayers();
  }

  function finishDraw() {
    if (pointsRef.current.length < 3) return;
    setDrawing(false);
    const ring = pointsRef.current.map((p) => [p.lng, p.lat]);
    ring.push(ring[0]); // close
    const geom = { type: "Polygon", coordinates: [ring] };
    onBoundaryChange?.(geom);
  }

  function clearDraw() {
    pointsRef.current = [];
    setDrawing(false);
    if (drawingRef.current) {
      drawingRef.current.remove();
      drawingRef.current = null;
    }
    markerLayerRef.current?.clearLayers();
    if (boundaryLayerRef.current) {
      boundaryLayerRef.current.remove();
      boundaryLayerRef.current = null;
    }
    onBoundaryChange?.(null);
  }

  return (
    <div className="relative">
      <div
        ref={mapRef}
        style={{ height, width: "100%", borderRadius: "1rem", overflow: "hidden" }}
        className="shadow-[var(--shadow-ambient)] z-0"
      />
      {editable && (
        <div className="absolute top-3 right-3 z-[1000] flex gap-2">
          {!drawing ? (
            <button
              type="button"
              onClick={startDraw}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground shadow-sm hover:brightness-110"
            >
              Draw field
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={finishDraw}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground shadow-sm hover:brightness-110"
              >
                Finish ({pointsRef.current.length})
              </button>
              <button
                type="button"
                onClick={clearDraw}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white/90 text-foreground shadow-sm hover:bg-white"
              >
                Cancel
              </button>
            </>
          )}
          {!drawing && Boolean(boundary) && (
            <button
              type="button"
              onClick={clearDraw}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white/90 text-foreground shadow-sm hover:bg-white"
            >
              Clear
            </button>
          )}
        </div>
      )}
      {editable && drawing && (
        <div className="absolute bottom-3 left-3 z-[1000] rounded-lg bg-white/95 px-3 py-1.5 text-[11px] text-foreground shadow-sm">
          Click to add vertices. Double-click to finish.
        </div>
      )}
    </div>
  );
}
