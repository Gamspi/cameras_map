import { useEffect, useState } from "react";
import {
  TimeOfDayBadge,
  useVideoQuery,
  type TracingStatus,
  type VideoListItem,
} from "@entities/video";
import {
  formatDateTime,
  formatDuration,
  formatResolution,
} from "@shared/lib";
import { Drawer, Icon, Spinner } from "@shared/ui";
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

                <dl className="va-video-drawer-dl">
                  <div className="va-video-drawer-field">
                    <dt>Название:</dt>
                    <dd>{video.name}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Загрузивший</dt>
                    <dd>{video.author?.email || video.author?.short_name || "--"}</dd>
                  </div>

                  <div className="va-video-drawer-field">
                    <dt>Дата инициализации</dt>
                    <dd>{formatDateTime(video.uploaded_at)}</dd>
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
