import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useVideosQuery,
  type VideoListItem,
} from "@entities/video";
import {
  EMPTY_VIDEO_FILTERS,
  VideoFilterPanel,
  toVideoQueryParams,
  type VideoFilterValues,
} from "@features/video-filter";
import { RunAnalysisModal } from "@features/analysis-run";
import { SidebarNav } from "@widgets/sidebar-nav";
import { VideoDrawer } from "@widgets/video-drawer";
import { VideosTable } from "@widgets/videos-table";

const SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_LIMIT = 50;

export function VideosPage() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filters, setFilters] = useState<VideoFilterValues>(EMPTY_VIDEO_FILTERS);
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [sort, setSort] = useState<"uploaded_at_desc" | "uploaded_at_asc">("uploaded_at_desc");
  const [selectedVideoId, setSelectedVideoId] = useState<number | null>(null);
  const [analysisVideo, setAnalysisVideo] = useState<VideoListItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  const queryParams = useMemo(
    () => ({
      ...toVideoQueryParams(filters),
      q: debouncedSearch || undefined,
      sort,
      offset,
      limit,
    }),
    [filters, debouncedSearch, sort, offset, limit],
  );

  const { data, isLoading } = useVideosQuery(queryParams);
  const videos = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleApplyFilters = useCallback((next: VideoFilterValues) => {
    setFilters(next);
    setOffset(0);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(EMPTY_VIDEO_FILTERS);
    setSearch("");
    setDebouncedSearch("");
    setOffset(0);
  }, []);

  const handleLimitChange = useCallback((nextLimit: number) => {
    setLimit(nextLimit);
    setOffset(0);
  }, []);

  const handleSortChange = useCallback((nextSort: "uploaded_at_desc" | "uploaded_at_asc") => {
    setSort(nextSort);
    setOffset(0);
  }, []);

  const handleDeletedVideo = useCallback((deletedId: number) => {
    setSelectedVideoId((prev) => (prev === deletedId ? null : prev));
  }, []);

  const handleRunAnalysis = useCallback((video: VideoListItem) => {
    setAnalysisVideo(video);
  }, []);

  const handleOpenAnalyses = useCallback(
    (video: VideoListItem) => {
      navigate(`/cameras/${video.camera.id}?tab=analyses&video_id=${video.id}`);
    },
    [navigate],
  );

  const handleOpenCamera = useCallback(
    (cameraId: string) => {
      navigate(`/cameras/${cameraId}`);
    },
    [navigate],
  );

  return (
    <div className="va-shell">
      <div className="va-left-panel">
        <div className="va-left-panel-body">
          <SidebarNav hideBrand />

          <div className="va-workspace-aside">
            <VideoFilterPanel
              value={filters}
              onApply={handleApplyFilters}
              onReset={handleResetFilters}
            />
          </div>
        </div>
      </div>

      <div className="va-workspace">
        <main className="va-workspace-content" style={{ gap: 16 }}>
          <header className="va-page-header">
            <h1 className="va-page-title" style={{ lineHeight: "32px" }}>
              Список видеозаписей
            </h1>
          </header>

          <VideosTable
            videos={videos}
            total={total}
            isLoading={isLoading}
            offset={offset}
            limit={limit}
            onPageChange={setOffset}
            onLimitChange={handleLimitChange}
            selectedVideoId={selectedVideoId}
            onSelectVideo={(video) => setSelectedVideoId(video.id)}
            onRunAnalysis={handleRunAnalysis}
            onOpenAnalyses={handleOpenAnalyses}
            onDeleted={handleDeletedVideo}
            sort={sort}
            onSortChange={handleSortChange}
            search={search}
            onSearchChange={setSearch}
            filters={filters}
            onRemoveFilter={handleApplyFilters}
            onResetFilters={handleResetFilters}
          />
        </main>

        <VideoDrawer
          videoId={selectedVideoId}
          onClose={() => setSelectedVideoId(null)}
          onRunAnalysis={handleRunAnalysis}
          onDeleted={() => setSelectedVideoId(null)}
          onOpenCamera={handleOpenCamera}
        />
      </div>

      <RunAnalysisModal
        open={Boolean(analysisVideo)}
        onClose={() => setAnalysisVideo(null)}
        video={analysisVideo}
      />
    </div>
  );
}
