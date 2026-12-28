import { useEffect, useRef } from "react";
import maplibregl, {
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONFeatureCollection } from "@entities/camera";
import { MAP_STYLE_URL } from "@shared/config/env";
import "./camera-map.css";

export interface CameraMapFocusTarget {
  lon: number;
  lat: number;
  key: string;
}

export interface CameraMapProps {
  geojson: GeoJSONFeatureCollection | undefined;
  selectedCameraId: string | null;
  hoveredCameraId: string | null;
  hoveredPlaceCd: number | null;
  focusTarget?: CameraMapFocusTarget | null;
  onSelectCamera: (cameraId: string) => void;
  onHoverCamera?: (cameraId: string | null) => void;
}

const MOSCOW_CENTER: [number, number] = [37.6173, 55.7558];
const INITIAL_ZOOM = 10.2;
const SOURCE_ID = "cameras";
const CLUSTERS_LAYER = "clusters";
const CLUSTER_COUNT_LAYER = "cluster-count";
const NO_VIDEO_LAYER = "unclustered-no-video";
const WITH_VIDEO_LAYER = "unclustered-with-video";
const HIGHLIGHT_SOURCE_ID = "cameras-highlight";
const HIGHLIGHT_RING_LAYER = "cameras-highlight-ring";
const HIGHLIGHT_LAYER = "cameras-highlight-point";

const EMPTY_COLLECTION: GeoJSONFeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function buildHighlightCollection(
  geojson: GeoJSONFeatureCollection | undefined,
  selectedCameraId: string | null,
  hoveredCameraId: string | null,
  hoveredPlaceCd: number | null,
): GeoJSON.FeatureCollection {
  if (!geojson || (!selectedCameraId && !hoveredCameraId && hoveredPlaceCd === null)) {
    return EMPTY_COLLECTION as GeoJSON.FeatureCollection;
  }

  const hasSpecificHover = hoveredCameraId !== null;
  const features = geojson.features.filter((feature) => {
    const props = feature.properties;
    if (selectedCameraId && props.id === selectedCameraId) {
      return true;
    }
    if (hasSpecificHover) {
      return props.id === hoveredCameraId;
    }
    if (hoveredPlaceCd !== null) {
      return Number(props.camera_place_cd) === hoveredPlaceCd;
    }
    return false;
  });

  return {
    type: "FeatureCollection",
    features,
  } as GeoJSON.FeatureCollection;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildHighlightCondition(
  selectedCameraId: string | null,
  hoveredCameraId: string | null,
  hoveredPlaceCd: number | null,
): ExpressionSpecification | null {
  const checks: ExpressionSpecification[] = [];
  if (selectedCameraId) {
    checks.push(["==", ["get", "id"], selectedCameraId]);
  }
  if (hoveredCameraId) {
    checks.push(["==", ["get", "id"], hoveredCameraId]);
  }
  if (hoveredPlaceCd !== null) {
    checks.push(["==", ["get", "camera_place_cd"], hoveredPlaceCd]);
  }
  if (checks.length === 0) return null;
  if (checks.length === 1) return checks[0];
  return ["any", ...checks] as ExpressionSpecification;
}

function applyVisualState(
  map: maplibregl.Map,
  geojson: GeoJSONFeatureCollection | undefined,
  selectedCameraId: string | null,
  hoveredCameraId: string | null,
  hoveredPlaceCd: number | null,
) {
  if (!map.getLayer(CLUSTERS_LAYER)) return;

  const hasHover = hoveredCameraId !== null || hoveredPlaceCd !== null;
  const highlight = buildHighlightCondition(
    selectedCameraId,
    hoveredCameraId,
    hoveredPlaceCd,
  );

  // Always update top highlight overlay so hovered/selected cameras remain
  // visible even when they are grouped inside a MapLibre cluster.
  const highlightSource = map.getSource(HIGHLIGHT_SOURCE_ID) as GeoJSONSource | undefined;
  if (highlightSource) {
    highlightSource.setData(
      buildHighlightCollection(geojson, selectedCameraId, hoveredCameraId, hoveredPlaceCd),
    );
  }

  // Clusters dim when hovering a specific camera or complex
  map.setPaintProperty(CLUSTERS_LAYER, "circle-opacity", hasHover ? 0.35 : 0.95);
  map.setPaintProperty(CLUSTERS_LAYER, "circle-stroke-opacity", hasHover ? 0.2 : 0.65);
  if (map.getLayer(CLUSTER_COUNT_LAYER)) {
    map.setPaintProperty(CLUSTER_COUNT_LAYER, "text-opacity", hasHover ? 0.45 : 1);
  }

  // Cameras without video
  if (map.getLayer(NO_VIDEO_LAYER)) {
    if (highlight) {
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-color", [
        "case",
        highlight,
        "#7C3AED",
        hasHover ? "#9CA3AF" : "#1F2937",
      ]);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-radius", [
        "case",
        highlight,
        8,
        hasHover ? 5 : 5.5,
      ]);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-stroke-width", [
        "case",
        highlight,
        3.5,
        1.5,
      ]);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-stroke-color", [
        "case",
        highlight,
        "#DDD6FE",
        "#FFFFFF",
      ]);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-opacity", [
        "case",
        highlight,
        1,
        hasHover ? 0.45 : 0.95,
      ]);
    } else {
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-color", "#1F2937");
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-radius", 5.5);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-stroke-width", 1.5);
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-stroke-color", "#FFFFFF");
      map.setPaintProperty(NO_VIDEO_LAYER, "circle-opacity", 0.95);
    }
  }

  // Cameras with video
  if (map.getLayer(WITH_VIDEO_LAYER)) {
    if (highlight) {
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-color", [
        "case",
        highlight,
        "#6D28D9",
        hasHover ? "#9CA3AF" : "#7C3AED",
      ]);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-radius", [
        "case",
        highlight,
        12,
        hasHover ? 7.5 : 9,
      ]);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-stroke-width", [
        "case",
        highlight,
        5,
        hasHover ? 2 : 3,
      ]);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-stroke-color", [
        "case",
        highlight,
        "#C4B5FD",
        hasHover ? "rgba(221, 214, 254, 0.45)" : "#DDD6FE",
      ]);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-opacity", [
        "case",
        highlight,
        1,
        hasHover ? 0.45 : 0.96,
      ]);
    } else {
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-color", "#7C3AED");
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-radius", 9);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-stroke-width", 3);
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-stroke-color", "#DDD6FE");
      map.setPaintProperty(WITH_VIDEO_LAYER, "circle-opacity", 0.96);
    }
  }
}

export function CameraMap({
  geojson,
  selectedCameraId,
  hoveredCameraId,
  hoveredPlaceCd,
  focusTarget,
  onSelectCamera,
  onHoverCamera,
}: CameraMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const loadedRef = useRef(false);
  const lastFocusKeyRef = useRef<string | null>(null);

  const geojsonRef = useRef(geojson);
  geojsonRef.current = geojson;

  const stateRef = useRef({ selectedCameraId, hoveredCameraId, hoveredPlaceCd });
  stateRef.current = { selectedCameraId, hoveredCameraId, hoveredPlaceCd };

  const onSelectRef = useRef(onSelectCamera);
  onSelectRef.current = onSelectCamera;

  const onHoverRef = useRef(onHoverCamera);
  onHoverRef.current = onHoverCamera;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      center: MOSCOW_CENTER,
      zoom: INITIAL_ZOOM,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    loadedRef.current = false;

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      className: "va-camera-map-popup",
    });
    popupRef.current = popup;

    map.on("load", () => {
      loadedRef.current = true;

      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: (geojsonRef.current ?? EMPTY_COLLECTION) as GeoJSON.FeatureCollection,
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 48,
      });

      map.addLayer({
        id: CLUSTERS_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#7C3AED",
          "circle-radius": [
            "step",
            ["get", "point_count"],
            18,
            10,
            22,
            50,
            28,
            200,
            34,
          ],
          "circle-stroke-width": 5,
          "circle-stroke-color": "#C4B5FD",
          "circle-stroke-opacity": 0.65,
          "circle-opacity": 0.95,
        },
      });

      map.addLayer({
        id: CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 12,
          "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#FFFFFF",
          "text-opacity": 1,
        },
      });

      map.addLayer({
        id: NO_VIDEO_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: [
          "all",
          ["!", ["has", "point_count"]],
          ["==", ["get", "has_video"], false],
        ],
        paint: {
          "circle-color": "#1F2937",
          "circle-radius": 5.5,
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#FFFFFF",
          "circle-opacity": 0.95,
        },
      });

      map.addLayer({
        id: WITH_VIDEO_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: [
          "all",
          ["!", ["has", "point_count"]],
          ["==", ["get", "has_video"], true],
        ],
        paint: {
          "circle-color": "#7C3AED",
          "circle-radius": 9,
          "circle-stroke-width": 3,
          "circle-stroke-color": "#DDD6FE",
          "circle-opacity": 0.96,
        },
      });

      map.addSource(HIGHLIGHT_SOURCE_ID, {
        type: "geojson",
        data: EMPTY_COLLECTION as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: HIGHLIGHT_RING_LAYER,
        type: "circle",
        source: HIGHLIGHT_SOURCE_ID,
        paint: {
          "circle-color": "rgba(124, 40, 227, 0.22)",
          "circle-radius": 18,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#7C28E3",
          "circle-stroke-opacity": 0.7,
        },
      });

      map.addLayer({
        id: HIGHLIGHT_LAYER,
        type: "circle",
        source: HIGHLIGHT_SOURCE_ID,
        paint: {
          "circle-color": "#7C28E3",
          "circle-radius": 8.5,
          "circle-stroke-width": 3,
          "circle-stroke-color": "#FFFFFF",
          "circle-opacity": 1,
        },
      });

      const currentState = stateRef.current;
      applyVisualState(
        map,
        geojsonRef.current,
        currentState.selectedCameraId,
        currentState.hoveredCameraId,
        currentState.hoveredPlaceCd,
      );

      const handleClusterClick = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const clusterId = feature.properties?.cluster_id as number | undefined;
        if (clusterId === undefined) return;
        const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
        if (!source) return;
        const geometry = feature.geometry;
        if (geometry.type !== "Point") return;
        const coordinates = geometry.coordinates as [number, number];

        void source
          .getClusterExpansionZoom(clusterId)
          .then((zoom) => {
            map.easeTo({
              center: coordinates,
              zoom,
              duration: 500,
            });
          })
          .catch(() => {
            // Map may have been unmounted before expansion resolved.
          });
      };

      const handleCameraClick = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const cameraId = feature?.properties?.id;
        if (typeof cameraId === "string" && cameraId) {
          onSelectRef.current(cameraId);
        }
      };

      const handleCameraEnter = (event: MapLayerMouseEvent) => {
        map.getCanvas().style.cursor = "pointer";
        const feature = event.features?.[0];
        if (!feature || feature.geometry.type !== "Point") return;

        const props = feature.properties ?? {};
        const id = typeof props.id === "string" ? props.id : null;
        const cameraId = typeof props.camera_id === "string" ? props.camera_id : "";
        const cameraName =
          typeof props.camera_name === "string" ? props.camera_name : "Камера";
        const videosCount = Number(props.videos_count ?? 0);

        const coords = feature.geometry.coordinates.slice() as [number, number];
        const videosLabel = videosCount > 0 ? `${videosCount} видео` : "Нет видео";
        const videosClass =
          videosCount > 0
            ? "va-camera-map-popup-videos"
            : "va-camera-map-popup-videos is-empty";

        popup
          .setLngLat(coords)
          .setHTML(
            `<div class="va-camera-map-popup-title">${escapeHtml(cameraName)}</div>` +
              `<div class="va-camera-map-popup-meta">` +
              `<span class="va-camera-map-popup-id">#${escapeHtml(cameraId)}</span>` +
              `<span class="${videosClass}">${escapeHtml(videosLabel)}</span>` +
              `</div>`,
          )
          .addTo(map);

        if (id) {
          onHoverRef.current?.(id);
        }
      };

      const handleCameraLeave = () => {
        map.getCanvas().style.cursor = "";
        popup.remove();
        onHoverRef.current?.(null);
      };

      map.on("click", CLUSTERS_LAYER, handleClusterClick);
      map.on("mouseenter", CLUSTERS_LAYER, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", CLUSTERS_LAYER, () => {
        map.getCanvas().style.cursor = "";
      });

      for (const layerId of [NO_VIDEO_LAYER, WITH_VIDEO_LAYER]) {
        map.on("click", layerId, handleCameraClick);
        map.on("mouseenter", layerId, handleCameraEnter);
        map.on("mouseleave", layerId, handleCameraLeave);
      }
    });

    return () => {
      loadedRef.current = false;
      popup.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update GeoJSON data whenever prop changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!source) return;
    source.setData((geojson ?? EMPTY_COLLECTION) as GeoJSON.FeatureCollection);
  }, [geojson]);

  // Update hover/selection paint properties and highlight overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    applyVisualState(map, geojson, selectedCameraId, hoveredCameraId, hoveredPlaceCd);
  }, [geojson, selectedCameraId, hoveredCameraId, hoveredPlaceCd]);

  // Smooth flyTo when focusTarget.key changes
  useEffect(() => {
    if (!focusTarget) return;
    if (lastFocusKeyRef.current === focusTarget.key) return;
    const map = mapRef.current;
    if (!map) return;

    lastFocusKeyRef.current = focusTarget.key;
    map.flyTo({
      center: [focusTarget.lon, focusTarget.lat],
      zoom: Math.max(map.getZoom(), 14),
      duration: 750,
    });
  }, [focusTarget]);

  return (
    <div className="va-camera-map-root">
      <div ref={containerRef} className="va-camera-map-canvas" />
      <div className="va-camera-map-legend" aria-label="Обозначения на карте">
        <span className="va-camera-map-legend-item">
          <span className="va-camera-map-dot va-camera-map-dot--video" />
          <span>С видео</span>
        </span>
        <span className="va-camera-map-legend-item">
          <span className="va-camera-map-dot va-camera-map-dot--empty" />
          <span>Без видео</span>
        </span>
        <span className="va-camera-map-legend-item">
          <span className="va-camera-map-dot va-camera-map-dot--cluster" />
          <span>Кластер</span>
        </span>
      </div>
    </div>
  );
}
