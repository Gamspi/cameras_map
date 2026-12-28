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
  onRunAnalysis: (video: VideoListItem) => void;
  onDeleted?: () => void;
  onOpenCamera?: (cameraId: string) => void;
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
}: VideoDrawerProps) {
  const [infoOpen, setInfoOpen] = useState(true);
  const [imgError, setImgError] = useState(false);

  const { data: video, isLoading, isError, error } = useVideoQuery(videoId);

  useEffect(() => {
    setImgError(false);
  }, [videoId, video?.frame_url]);

  const canAnalyze = video?.tracing_status === "done";
  const showImage = Boolean(video?.frame_url) && !imgError;

  const footer = video ? (
    <>
      <DownloadVideoButton
        videoId={video.id}
        filename={video.original_filename}
        variant="secondary"
        size="sm"
      />
      <Button
        type="button"
        variant="primary"
        size="sm"
        disabled={!canAnalyze}
        title={
          !canAnalyze
            ? "Доступно после завершения обработки трасс"
            : undefined
        }
        onClick={() => onRunAnalysis(video)}
      >
        Запустить анализ
      </Button>
      <DeleteVideoButton
        video={video}
        variant="danger"
        size="sm"
        onDeleted={() => onDeleted?.()}
      />
    </>
  ) : undefined;

  return (
    <Drawer
      open={videoId !== null}
      onClose={onClose}
      title={videoId !== null ? `#${videoId}` : ""}
      footer={footer}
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
                style={{ opacity: 0.9 }}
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
                        {formatResolution(video.width, video.height)}
                      </span>
                    )}
                    {video.duration_sec !== null && (
                      <span className="va-video-drawer-pill">
                        {formatDuration(video.duration_sec)}
                      </span>
                    )}
                  </div>
                </div>

                <dl className="va-video-drawer-dl">
                  <div className="va-video-drawer-field">
                    <dt>Название:</dt>
                    <dd>{video.name}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Загрузивший</dt>
                    <dd>
                      <span>{video.author.email || video.author.short_name}</span>
                    </dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Дата инициализации</dt>
                    <dd>{formatDateTime(video.uploaded_at)}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Камера</dt>
                    <dd>
                      {onOpenCamera ? (
                        <button
                          type="button"
                          className="va-video-drawer-camera-link"
                          onClick={() => onOpenCamera(video.camera.id)}
                        >
                          {video.camera.camera_name} (#{video.camera.camera_id})
                        </button>
                      ) : (
                        <span>
                          {video.camera.camera_name} (#{video.camera.camera_id})
                        </span>
                      )}
                    </dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Статус</dt>
                    <dd>
                      <TracingStatusBadge
                        status={video.tracing_status}
                        queuePosition={video.queue_position}
                        queueTotal={video.queue_total}
                        errorTitle={video.tracing_error}
                      />
                    </dd>
                  </div>

                  {video.tracing_error && (
                    <div className="va-video-drawer-field">
                      <dt>Ошибка</dt>
                      <dd>
                        <div className="va-video-drawer-error" role="alert">
                          {video.tracing_error}
                        </div>
                      </dd>
                    </div>
                  )}

                  <div className="va-video-drawer-field">
                    <dt>FPS</dt>
                    <dd>{formatFps(video.fps)}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Размер файла</dt>
                    <dd>{formatBytes(video.size_bytes)}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Кол-во расчётов</dt>
                    <dd>{video.counter}</dd>
                  </div>
                </dl>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
