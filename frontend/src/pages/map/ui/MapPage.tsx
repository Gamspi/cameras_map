import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useCameraQuery,
  useCamerasGeoJSONQuery,
  useCamerasQuery,
  type CameraListItem,
} from "@entities/camera";
import {
  EMPTY_CAMERA_FILTERS,
  type CameraFilterValues,
} from "@features/camera-filter";
import { ImportVideoModal } from "@features/video-upload";
import { CameraMap } from "@widgets/camera-map";
import { CameraSidebar } from "@widgets/camera-sidebar";
import { SidebarNav } from "@widgets/sidebar-nav";

const SEARCH_DEBOUNCE_MS = 300;

export function MapPage() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filters, setFilters] = useState<CameraFilterValues>(EMPTY_CAMERA_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [hoveredCameraId, setHoveredCameraId] = useState<string | null>(null);
  const [hoveredPlaceCd, setHoveredPlaceCd] = useState<number | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lon: number;
    lat: number;
    key: string;
  } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const queryParams = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      videos_from: filters.videos_from,
      videos_to: filters.videos_to,
      model: filters.model.length > 0 ? filters.model : undefined,
      camera_type_cd:
        filters.camera_type_cd.length > 0 ? filters.camera_type_cd : undefined,
      camera_class_cd:
        filters.camera_class_cd.length > 0 ? filters.camera_class_cd : undefined,
      group_by_place: true,
      offset: 0,
      limit: 100,
    }),
    [debouncedSearch, filters],
  );

  const { data: geojsonData } = useCamerasGeoJSONQuery();
  const { data: camerasData, isLoading: isCamerasLoading } = useCamerasQuery(queryParams);

  const groups = camerasData?.groups ?? [];
  const loadedCount = camerasData?.items?.length ?? 0;
  const total = camerasData?.total ?? 0;

  const selectedFromList = useMemo<CameraListItem | null>(() => {
    if (!selectedCameraId) return null;
    const direct = camerasData?.items?.find((cam) => cam.id === selectedCameraId);
    if (direct) return direct;
    for (const group of groups) {
      const found = group.cameras.find((cam) => cam.id === selectedCameraId);
      if (found) return found;
    }
    return null;
  }, [selectedCameraId, camerasData?.items, groups]);

  const shouldFetchSelectedDetail =
    Boolean(selectedCameraId) && !selectedFromList && !isCamerasLoading;

  const { data: selectedDetail } = useCameraQuery(
    selectedCameraId ?? undefined,
    shouldFetchSelectedDetail,
  );

  const selectedCamera = selectedFromList ?? selectedDetail ?? null;

  const handleSelectCameraFromSidebar = useCallback((camera: CameraListItem | null) => {
    if (!camera) {
      setSelectedCameraId(null);
      setFocusTarget(null);
      return;
    }
    setSelectedCameraId(camera.id);
    setFocusTarget({
      lon: camera.longitude,
      lat: camera.latitude,
      key: `${camera.id}-${Date.now()}`,
    });
  }, []);

  const handleSelectCameraFromMap = useCallback((cameraId: string) => {
    setSelectedCameraId(cameraId);
    setFocusTarget(null);
  }, []);

  const handleOpenCamera = useCallback(
    (cameraId: string) => {
      navigate(`/cameras/${cameraId}`);
    },
    [navigate],
  );

  const handleApplyFilters = useCallback((next: CameraFilterValues) => {
    setFilters(next);
    setFiltersOpen(false);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(EMPTY_CAMERA_FILTERS);
  }, []);

  const handleImportClick = useCallback(() => {
    if (!selectedCamera) return;
    setImportOpen(true);
  }, [selectedCamera]);

  return (
    <div className="va-shell">
      <div className="va-left-panel">
        <div className="va-logo-bar">
          <div className="va-logo-bar-mark" aria-hidden="true">ВА</div>
          <span className="va-logo-bar-text">Видеоаналитика</span>
        </div>
        <div className="va-left-panel-body">
          <SidebarNav hideBrand />

          <div className="va-map-sidebar">
            <CameraSidebar
              search={search}
              onSearchChange={setSearch}
              filters={filters}
              filtersOpen={filtersOpen}
              onToggleFilters={() => setFiltersOpen((prev) => !prev)}
              onApplyFilters={handleApplyFilters}
              onResetFilters={handleResetFilters}
              groups={groups}
              total={total}
              loadedCount={loadedCount}
              isLoading={isCamerasLoading}
              selectedCamera={selectedCamera}
              onSelectCamera={handleSelectCameraFromSidebar}
              onOpenCamera={handleOpenCamera}
              onImportClick={handleImportClick}
              onHoverCamera={setHoveredCameraId}
              onHoverPlace={setHoveredPlaceCd}
            />
          </div>
        </div>
      </div>

      <div className="va-map-viewport">
        <CameraMap
          geojson={geojsonData}
          selectedCameraId={selectedCameraId}
          hoveredCameraId={hoveredCameraId}
          hoveredPlaceCd={hoveredPlaceCd}
          focusTarget={focusTarget}
          onSelectCamera={handleSelectCameraFromMap}
          onHoverCamera={setHoveredCameraId}
        />
      </div>

      {selectedCamera && (
        <ImportVideoModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          cameraId={selectedCamera.id}
          cameraCode={selectedCamera.camera_id}
          cameraName={selectedCamera.camera_name}
        />
      )}
    </div>
  );
}
