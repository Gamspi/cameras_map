import { useEffect, useState } from "react";
import {
  TimeOfDayBadge,
  TracingStatusBadge,
  useVideoQuery,
  type TracingStatus,
  type VideoListItem,
} from "@entities/video";
import { DeleteVideoButton, DownloadVideoButton } from "@features/video-actions";
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  formatFps,
  formatResolution,
} from "@shared/lib";
import { Button, Drawer, Icon, Spinner } from "@shared/ui";
import "./video-drawer.css";

export interface VideoDrawerProps {
  videoId: number | null;
  onClose: () => void;
  onRunAnalysis?: (video: VideoListItem) => void;
  onDeleted?: () => void;
  onOpenCamera?: (cameraId: string) => void;
  inline?: boolean;
}

const PREVIEW_FALLBACK_TEXT: Record<TracingStatus, string> = {
  queued: "Превью появится после начала обработки трасс",
  run: "Идёт обработка видео — превью формируется",
  done: "Превью кадра недоступно",
  error: "Не удалось сформировать превью из-за ошибки обработки",
};

export function VideoDrawer({
  videoId,
  onClose,
  onRunAnalysis,
  onDeleted,
  onOpenCamera,
  inline,
}: VideoDrawerProps) {
  const [infoOpen, setInfoOpen] = useState(true);
  const [imgError, setImgError] = useState(false);

  const { data: video, isLoading, isError, error } = useVideoQuery(videoId);

  useEffect(() => {
    setImgError(false);
  }, [videoId, video?.frame_url]);

  const showImage = Boolean(video?.frame_url) && !imgError;

  return (
    <Drawer
      open={videoId !== null}
      onClose={onClose}
      title={videoId !== null ? `#${videoId}` : ""}
      inline={inline}
    >
      {isLoading ? (
        <div className="va-video-drawer-loading">
          <Spinner size={22} />
          <span>Загрузка данных видео...</span>
        </div>
      ) : isError ? (
        <div className="va-video-drawer-error" role="alert">
          {error instanceof Error
            ? error.message
            : "Не удалось загрузить информацию о видео."}
        </div>
      ) : video ? (
        <div className="va-video-drawer-content">
          <section className="va-video-drawer-section">
            <button
              type="button"
              className="va-video-drawer-section-toggle"
              aria-expanded={infoOpen}
              onClick={() => setInfoOpen((prev) => !prev)}
            >
              <span>Общая информация</span>
              <Icon
                name={infoOpen ? "caretDown" : "caretRight"}
                size={16}
              />
            </button>

            {infoOpen && (
              <div className="va-video-drawer-section-body">
                <div className="va-video-drawer-preview">
                  {showImage ? (
                    <img
                      className="va-video-drawer-preview-img"
                      src={video.frame_url!}
                      alt={`Превью видео ${video.name}`}
                      onError={() => setImgError(true)}
                    />
                  ) : (
                    <div className="va-video-drawer-preview-placeholder">
                      <Icon name="videoCard" size={32} style={{ opacity: 0.45 }} />
                      <span>{PREVIEW_FALLBACK_TEXT[video.tracing_status]}</span>
                    </div>
                  )}

                  <div className="va-video-drawer-preview-overlays">
                    {video.time_of_day && (
                      <TimeOfDayBadge timeOfDay={video.time_of_day} overlay />
                    )}
                    {video.width && video.height && (
                      <span className="va-video-drawer-pill">
                        <Icon name="highDefinition" size={14} />
                        <span>{formatResolution(video.width, video.height)}</span>
                      </span>
                    )}
                    {video.duration_sec !== null && (
                      <span className="va-video-drawer-pill">
                        <Icon name="clockCountdown" size={14} />
                        <span>{formatDuration(video.duration_sec)}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <TracingStatusBadge
                    status={video.tracing_status}
                    queuePosition={video.queue_position}
                    queueTotal={video.queue_total}
                    errorTitle={video.tracing_error}
                  />
                </div>

                {video.tracing_status === "error" && video.tracing_error && (
                  <div className="va-video-drawer-error" role="alert">
                    {video.tracing_error}
                  </div>
                )}

                <dl className="va-video-drawer-dl">
                  <div className="va-video-drawer-field">
                    <dt>Название:</dt>
                    <dd>{video.name}</dd>
                  </div>

                  {onOpenCamera && (
                    <div className="va-video-drawer-field">
                      <dt>Камера</dt>
                      <dd>
                        <button
                          type="button"
                          className="va-video-drawer-camera-link"
                          onClick={() => onOpenCamera(video.camera.id)}
                        >
                          #{video.camera.camera_id} — {video.camera.camera_name}
                        </button>
                      </dd>
                    </div>
                  )}

                  <div className="va-video-drawer-field">
                    <dt>Загрузивший</dt>
                    <dd title={video.author?.full_name}>
                      {video.author?.short_name || video.author?.email || "--"}
                    </dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Дата инициализации</dt>
                    <dd>{formatDateTime(video.uploaded_at)}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>FPS</dt>
                    <dd>{video.fps !== null && video.fps !== undefined ? formatFps(video.fps) : "--"}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Размер файла</dt>
                    <dd>{formatBytes(video.size_bytes)}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Расчётов</dt>
                    <dd>{video.counter}</dd>
                  </div>
                </dl>

                <div
                  className="va-video-drawer-actions"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    paddingTop: 8,
                    borderTop: "1px solid var(--color-divider)",
                  }}
                >
                  <DownloadVideoButton
                    videoId={video.id}
                    filename={video.original_filename}
                    variant="secondary"
                    size="sm"
                    fullWidth
                  />

                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    disabled={video.tracing_status !== "done"}
                    title={
                      video.tracing_status !== "done"
                        ? "Доступно после завершения обработки трасс"
                        : undefined
                    }
                    onClick={() => onRunAnalysis?.(video)}
                  >
                    Запустить анализ
                  </Button>

                  {video.can_delete && (
                    <DeleteVideoButton
                      video={video}
                      fullWidth
                      onDeleted={() => onDeleted?.()}
                    />
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
