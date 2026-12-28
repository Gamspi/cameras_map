import { TimeOfDayBadge, TracingStatusBadge, type VideoListItem } from "@entities/video";
import { VideoRowMenu } from "@features/video-actions";
import { ActiveFilterChips, type VideoFilterValues } from "@features/video-filter";
import {
  cn,
  formatDate,
  formatDuration,
  formatFps,
  formatResolution,
} from "@shared/lib";
import { EmptyState, Icon, Input, Pagination, Spinner } from "@shared/ui";
import "./videos-table.css";

export interface VideosTableProps {
  videos: VideoListItem[];
  total: number;
  isLoading: boolean;
  offset: number;
  limit: number;
  onPageChange: (offset: number) => void;
  onLimitChange: (limit: number) => void;
  selectedVideoId: number | null;
  onSelectVideo: (video: VideoListItem) => void;
  onRunAnalysis: (video: VideoListItem) => void;
  onOpenAnalyses?: (video: VideoListItem) => void;
  search?: string;
  onSearchChange?: (v: string) => void;
  filters?: VideoFilterValues;
  onRemoveFilter?: (next: VideoFilterValues) => void;
  onResetFilters?: () => void;
}

export function VideosTable({
  videos,
  total,
  isLoading,
  offset,
  limit,
  onPageChange,
  onLimitChange,
  selectedVideoId,
  onSelectVideo,
  onRunAnalysis,
  onOpenAnalyses,
  search,
  onSearchChange,
  filters,
  onRemoveFilter,
  onResetFilters,
}: VideosTableProps) {
  return (
    <div className="va-videos-table-root">
      {onSearchChange && (
        <div className="va-videos-table-search-row">
          <div className="va-videos-table-search-input">
            <Input
              placeholder="Поиск по названию видео"
              aria-label="Поиск видео"
              value={search ?? ""}
              onChange={(event) => onSearchChange(event.target.value)}
              leftIcon={<Icon name="magnifyingGlassSmall" size={16} />}
              rightIcon={
                search ? (
                  <button
                    type="button"
                    aria-label="Очистить поиск"
                    onClick={() => onSearchChange("")}
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 2,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                  >
                    <Icon name="close" size={12} />
                  </button>
                ) : undefined
              }
            />
          </div>
        </div>
      )}

      {filters && onRemoveFilter && (
        <ActiveFilterChips
          value={filters}
          onChange={onRemoveFilter}
          onReset={onResetFilters}
        />
      )}

      <div className="va-videos-table-card">
        <div className="va-videos-table-header">
          <div className="va-videos-table-title-wrap">
            <h2 className="va-videos-table-title">Данные таблицы</h2>
            <span className="va-badge va-badge--neutral">{total}</span>
          </div>

          <Pagination
            total={total}
            offset={offset}
            limit={limit}
            onPageChange={onPageChange}
            onLimitChange={onLimitChange}
          />
        </div>

        {isLoading ? (
          <div className="va-videos-table-loading">
            <Spinner size={20} />
            <span>Загрузка видео...</span>
          </div>
        ) : videos.length === 0 ? (
          <EmptyState
            title="Видео не найдены"
            description="Попробуйте изменить фильтры или загрузите новое видео на выбранную камеру."
          />
        ) : (
          <div className="va-videos-table-scroll">
            <table className="va-table">
              <thead>
                <tr>
                  <th>id</th>
                  <th>Название</th>
                  <th>Обработка</th>
                  <th>Расчеты</th>
                  <th>Время суток</th>
                  <th>Длительность</th>
                  <th>Разрешение</th>
                  <th>FPS</th>
                  <th>Загрузивший</th>
                  <th>Дата загрузки</th>
                  <th className="va-videos-table-action-cell">Действие</th>
                </tr>
              </thead>
              <tbody>
                {videos.map((video) => {
                  const isSelected = video.id === selectedVideoId;
                  const isError = video.tracing_status === "error";

                  return (
                    <tr
                      key={video.id}
                      className={cn(
                        "va-videos-table-row",
                        isSelected && "is-selected",
                        isError && "is-error",
                      )}
                      aria-selected={isSelected}
                      onClick={() => onSelectVideo(video)}
                    >
                      <td className="va-videos-table-id cell-error-highlight">
                        #{video.id}
                      </td>
                      <td className="cell-error-highlight">
                        <div className="va-videos-table-name" title={video.name}>
                          {video.name}
                        </div>
                      </td>
                      <td>
                        <TracingStatusBadge
                          status={video.tracing_status}
                          queuePosition={video.queue_position}
                          queueTotal={video.queue_total}
                          errorTitle={video.tracing_error}
                        />
                      </td>
                      <td className="va-videos-table-nowrap">
                        {video.counter > 0 ? (
                          onOpenAnalyses ? (
                            <button
                              type="button"
                              className="va-videos-table-calc-btn"
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenAnalyses(video);
                              }}
                            >
                              {video.counter} ›
                            </button>
                          ) : (
                            <span>{video.counter}</span>
                          )
                        ) : (
                          <span style={{ color: "var(--color-text-muted)" }}>—</span>
                        )}
                      </td>
                      <td>
                        <TimeOfDayBadge timeOfDay={video.time_of_day} />
                      </td>
                      <td className="va-videos-table-nowrap">
                        {formatDuration(video.duration_sec)}
                      </td>
                      <td className="va-videos-table-nowrap">
                        {formatResolution(video.width, video.height)}
                      </td>
                      <td className="va-videos-table-nowrap">
                        {formatFps(video.fps)}
                      </td>
                      <td
                        className="va-videos-table-nowrap"
                        title={video.author.full_name}
                      >
                        {video.author.short_name}
                      </td>
                      <td className="va-videos-table-nowrap">
                        {formatDate(video.uploaded_at)}
                      </td>
                      <td
                        className="va-videos-table-action-cell"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <VideoRowMenu
                          video={video}
                          onDetails={onSelectVideo}
                          onRunAnalysis={onRunAnalysis}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && total > 0 && (
          <div className="va-videos-table-footer">
            <Pagination
              total={total}
              offset={offset}
              limit={limit}
              onPageChange={onPageChange}
              onLimitChange={onLimitChange}
            />
          </div>
        )}
      </div>
    </div>
  );
}
