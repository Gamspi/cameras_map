import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button, EmptyState, Icon, Spinner } from "@shared/ui";
import { useCameraQuery } from "@entities/camera";
import { useVideosQuery, type VideoListItem } from "@entities/video";
import {
  EMPTY_ANALYSIS_FILTERS,
  type AnalysisFilterValues,
} from "@features/analysis-filter";
import { RunAnalysisModal } from "@features/analysis-run";
import {
  EMPTY_VIDEO_FILTERS,
  VideoFilterPanel,
  toVideoQueryParams,
  type VideoFilterValues,
} from "@features/video-filter";
import { ImportVideoModal } from "@features/video-upload";
import { AnalysesPanel } from "@widgets/analyses-panel";
import { SidebarNav } from "@widgets/sidebar-nav";
import { VideoDrawer } from "@widgets/video-drawer";
import { VideosTable } from "@widgets/videos-table";

type CameraTab = "videos" | "analyses";

const SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_LIMIT = 50;

function parseVideoIdParam(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

export function CameraPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: CameraTab =
    searchParams.get("tab") === "analyses" ? "analyses" : "videos";
  const videoIdParam = parseVideoIdParam(searchParams.get("video_id"));

  const [videoSearch, setVideoSearch] = useState("");
  const [debouncedVideoSearch, setDebouncedVideoSearch] = useState("");
  const [videoFilters, setVideoFilters] =
    useState<VideoFilterValues>(EMPTY_VIDEO_FILTERS);
  const [videoOffset, setVideoOffset] = useState(0);
  const [videoLimit, setVideoLimit] = useState(DEFAULT_LIMIT);
  const [videoSort, setVideoSort] = useState<"uploaded_at_desc" | "uploaded_at_asc">(
    "uploaded_at_desc",
  );
  const [selectedVideoId, setSelectedVideoId] = useState<number | null>(null);
  const [analysisVideo, setAnalysisVideo] = useState<VideoListItem | null>(null);

  const [analysisFilters, setAnalysisFilters] = useState<AnalysisFilterValues>(() => ({
    ...EMPTY_ANALYSIS_FILTERS,
    video_id: videoIdParam,
  }));
  const [analysisOffset, setAnalysisOffset] = useState(0);
  const [analysisLimit, setAnalysisLimit] = useState(DEFAULT_LIMIT);

  const prevCameraIdRef = useRef(id);
  useEffect(() => {
    if (prevCameraIdRef.current !== id) {
      prevCameraIdRef.current = id;
      setSelectedVideoId(null);
      setVideoSearch("");
      setDebouncedVideoSearch("");
      setVideoFilters(EMPTY_VIDEO_FILTERS);
      setVideoOffset(0);
      setAnalysisOffset(0);
    }
  }, [id]);

  const importParam = searchParams.get("import") === "1";
  const [importOpen, setImportOpen] = useState(importParam);

  useEffect(() => {
    if (importParam) {
      setImportOpen(true);
    }
  }, [importParam]);

  const handleCloseImport = useCallback(() => {
    setImportOpen(false);
    if (searchParams.has("import")) {
      const next = new URLSearchParams(searchParams);
      next.delete("import");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedVideoSearch(videoSearch.trim());
      setVideoOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [videoSearch]);

  useEffect(() => {
    setAnalysisFilters((prev) => {
      if (prev.video_id === videoIdParam) return prev;
      return { ...prev, video_id: videoIdParam };
    });
    setAnalysisOffset(0);
  }, [videoIdParam]);

  const {
    data: camera,
    isLoading: isCameraLoading,
    isError: isCameraError,
  } = useCameraQuery(id);

  const videoQueryParams = useMemo(
    () => ({
      camera_uuid: id,
      ...toVideoQueryParams(videoFilters),
      q: debouncedVideoSearch || undefined,
      sort: videoSort,
      offset: videoOffset,
      limit: videoLimit,
    }),
    [id, videoFilters, debouncedVideoSearch, videoSort, videoOffset, videoLimit],
  );

  const { data: videosData, isLoading: isVideosLoading } = useVideosQuery(
    videoQueryParams,
    Boolean(id) && activeTab === "videos",
  );

  const videos = videosData?.items ?? [];
  const videosTotal = videosData?.total ?? 0;

  const switchTab = useCallback(
    (tab: CameraTab, videoId?: number) => {
      const next = new URLSearchParams(searchParams);
      if (tab === "analyses") {
        next.set("tab", "analyses");
        if (videoId) {
          next.set("video_id", String(videoId));
        } else {
          next.delete("video_id");
        }
      } else {
        next.delete("tab");
        next.delete("video_id");
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleApplyVideoFilters = useCallback((next: VideoFilterValues) => {
    setVideoFilters(next);
    setVideoOffset(0);
  }, []);

  const handleResetVideoFilters = useCallback(() => {
    setVideoFilters(EMPTY_VIDEO_FILTERS);
    setVideoSearch("");
    setDebouncedVideoSearch("");
    setVideoOffset(0);
  }, []);

  const handleVideoLimitChange = useCallback((nextLimit: number) => {
    setVideoLimit(nextLimit);
    setVideoOffset(0);
  }, []);

  const handleVideoSortChange = useCallback(
    (nextSort: "uploaded_at_desc" | "uploaded_at_asc") => {
      setVideoSort(nextSort);
      setVideoOffset(0);
    },
    [],
  );

  const handleDeletedVideo = useCallback((deletedId: number) => {
    setSelectedVideoId((prev) => (prev === deletedId ? null : prev));
  }, []);

  const handleApplyAnalysisFilters = useCallback(
    (next: AnalysisFilterValues) => {
      setAnalysisFilters(next);
      setAnalysisOffset(0);

      const urlParams = new URLSearchParams(searchParams);
      urlParams.set("tab", "analyses");
      if (next.video_id) {
        urlParams.set("video_id", String(next.video_id));
      } else {
        urlParams.delete("video_id");
      }
      setSearchParams(urlParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleResetAnalysisFilters = useCallback(() => {
    setAnalysisFilters(EMPTY_ANALYSIS_FILTERS);
    setAnalysisOffset(0);
    const urlParams = new URLSearchParams(searchParams);
    urlParams.set("tab", "analyses");
    urlParams.delete("video_id");
    setSearchParams(urlParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleAnalysisLimitChange = useCallback((nextLimit: number) => {
    setAnalysisLimit(nextLimit);
    setAnalysisOffset(0);
  }, []);

  const handleOpenAnalysesForVideo = useCallback(
    (video: VideoListItem) => {
      setSelectedVideoId(null);
      switchTab("analyses", video.id);
    },
    [switchTab],
  );

  return (
    <div className="va-shell">
      <div className="va-left-panel">
        <div className="va-left-panel-body">
          <SidebarNav hideBrand />

          {activeTab === "videos" ? (
            <div className="va-workspace-aside">
              <VideoFilterPanel
                value={videoFilters}
                onApply={handleApplyVideoFilters}
                onReset={handleResetVideoFilters}
              />
            </div>
          ) : (
            <div className="va-workspace-aside">
              <aside className="va-passport-card" aria-label="Паспорт камеры">
                <div className="va-passport-header">
                  <span>Паспорт камеры</span>
                </div>
                {camera ? (
                  <dl className="va-passport-list">
                    <div className="va-passport-row">
                      <dt>ID камеры</dt>
                      <dd>#{camera.camera_id}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Название</dt>
                      <dd>{camera.camera_name}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Адрес</dt>
                      <dd>{camera.camera_place || "—"}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Координаты</dt>
                      <dd>
                        {camera.latitude.toFixed(6)}, {camera.longitude.toFixed(6)}
                      </dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Модель</dt>
                      <dd>{camera.model || "—"}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Серийный номер</dt>
                      <dd>{camera.serial_number || "—"}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Тип</dt>
                      <dd>{camera.camera_type || "—"}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Класс</dt>
                      <dd>{camera.camera_class || "—"}</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Азимут</dt>
                      <dd>{camera.azimuth}°</dd>
                    </div>
                    <div className="va-passport-row">
                      <dt>Видеозаписей</dt>
                      <dd>{camera.videos_count}</dd>
                    </div>
                  </dl>
                ) : (
                  <div className="va-passport-loading">
                    <Spinner size={18} />
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>

      <div className="va-workspace">
        <main className="va-workspace-content" style={{ gap: 16 }}>
          {isCameraLoading ? (
            <div className="va-page-center-loader">
              <Spinner size={28} />
            </div>
          ) : isCameraError || !camera ? (
            <EmptyState
              title="Камера не найдена"
              description="Проверьте ссылку или вернитесь на карту камер."
              action={
                <Link to="/">
                  <Button variant="primary" size="sm">
                    На карту
                  </Button>
                </Link>
              }
            />
          ) : (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <nav className="va-breadcrumbs" aria-label="Навигация">
                  <Link to="/">Главная</Link>
                  <Icon name="caretRightSm" size={12} />
                  <span className="va-breadcrumbs-item">
                    Камера #{camera?.camera_id ?? id}
                  </span>
                </nav>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <h1 className="va-page-title" style={{ lineHeight: "32px" }}>
                    {activeTab === "videos"
                      ? "Список видеозаписей"
                      : "Результаты анализов"}
                  </h1>

                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Icon name="upload" size={14} />}
                    onClick={() => setImportOpen(true)}
                  >
                    Импорт видео
                  </Button>
                </div>

                {activeTab === "videos" && (
                  <section
                    className="va-passport-card"
                    aria-label="Паспорт камеры"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "8px 24px",
                      padding: "10px 14px",
                    }}
                  >
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Название:
                      </span>
                      <span style={{ fontSize: 13 }}>{camera.camera_name}</span>
                    </div>
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Адрес:
                      </span>
                      <span style={{ fontSize: 13 }}>{camera.camera_place || "—"}</span>
                    </div>
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Модель:
                      </span>
                      <span style={{ fontSize: 13 }}>{camera.model || "—"}</span>
                    </div>
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Серийный номер:
                      </span>
                      <span style={{ fontSize: 13 }}>{camera.serial_number || "—"}</span>
                    </div>
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Координаты:
                      </span>
                      <span style={{ fontSize: 13 }}>
                        {camera.latitude.toFixed(6)}, {camera.longitude.toFixed(6)}
                      </span>
                    </div>
                    <div className="va-passport-row" style={{ flexDirection: "row", gap: 6 }}>
                      <span style={{ color: "var(--color-text-secondary)", fontSize: 12 }}>
                        Азимут:
                      </span>
                      <span style={{ fontSize: 13 }}>{camera.azimuth}°</span>
                    </div>
                  </section>
                )}
              </div>

              <div className="va-tabs" role="tablist" aria-label="Разделы камеры">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "videos"}
                  className={`va-tab${activeTab === "videos" ? " is-active" : ""}`}
                  onClick={() => switchTab("videos")}
                >
                  Видео
                  <span className="va-tab-count">{camera.videos_count}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "analyses"}
                  className={`va-tab${activeTab === "analyses" ? " is-active" : ""}`}
                  onClick={() => {
                    setSelectedVideoId(null);
                    switchTab("analyses", analysisFilters.video_id);
                  }}
                >
                  Анализы
                </button>
              </div>

              {activeTab === "videos" ? (
                <VideosTable
                  videos={videos}
                  total={videosTotal}
                  isLoading={isVideosLoading}
                  offset={videoOffset}
                  limit={videoLimit}
                  onPageChange={setVideoOffset}
                  onLimitChange={handleVideoLimitChange}
                  selectedVideoId={selectedVideoId}
                  onSelectVideo={(video) => setSelectedVideoId(video.id)}
                  onRunAnalysis={(video) => setAnalysisVideo(video)}
                  onOpenAnalyses={handleOpenAnalysesForVideo}
                  onDeleted={handleDeletedVideo}
                  sort={videoSort}
                  onSortChange={handleVideoSortChange}
                  search={videoSearch}
                  onSearchChange={setVideoSearch}
                  filters={videoFilters}
                  onRemoveFilter={handleApplyVideoFilters}
                  onResetFilters={handleResetVideoFilters}
                />
              ) : (
                <AnalysesPanel
                  cameraId={camera.id}
                  filters={analysisFilters}
                  onApplyFilters={handleApplyAnalysisFilters}
                  onResetFilters={handleResetAnalysisFilters}
                  offset={analysisOffset}
                  limit={analysisLimit}
                  onPageChange={setAnalysisOffset}
                  onLimitChange={handleAnalysisLimitChange}
                />
              )}
            </>
          )}
        </main>

        <VideoDrawer
          videoId={selectedVideoId}
          onClose={() => setSelectedVideoId(null)}
          onRunAnalysis={(video) => setAnalysisVideo(video)}
          onDeleted={() => setSelectedVideoId(null)}
          inline
        />
      </div>

      {camera && (
        <ImportVideoModal
          open={importOpen}
          onClose={handleCloseImport}
          cameraId={camera.id}
          cameraCode={camera.camera_id}
          cameraName={camera.camera_name}
        />
      )}

      <RunAnalysisModal
        open={Boolean(analysisVideo)}
        onClose={() => setAnalysisVideo(null)}
        video={analysisVideo}
      />
    </div>
  );
}
