import { useState } from "react";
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
import { Checkbox, EmptyState, Icon, Input, Pagination, Spinner } from "@shared/ui";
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
  onDeleted?: (videoId: number) => void;
  sort?: "uploaded_at_desc" | "uploaded_at_asc";
  onSortChange?: (next: "uploaded_at_desc" | "uploaded_at_asc") => void;
  search?: string;
  onSearchChange?: (v: string) => void;
  filters?: VideoFilterValues;
  onRemoveFilter?: (next: VideoFilterValues) => void;
  onResetFilters?: () => void;
  showCalculationsColumn?: boolean;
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
  onDeleted,
  sort = "uploaded_at_desc",
  onSortChange,
  search,
  onSearchChange,
  filters,
  onRemoveFilter,
  onResetFilters,
  showCalculationsColumn = true,
}: VideosTableProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const allVisibleSelected =
    videos.length > 0 && videos.every((video) => selectedIds.has(String(video.id)));

  const handleToggleAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const video of videos) {
        const key = String(video.id);
        if (checked) {
          next.add(key);
        } else {
          next.delete(key);
        }
      }
      return next;
    });
  };

  const handleToggleRow = (videoId: number, checked: boolean) => {
    const key = String(videoId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  };

  const hasSelection = selectedVideoId !== null;

  return (
    <div className="va-videos-table-root">
      {onSearchChange && (
        <div className="va-videos-table-search-row">
          <div className="va-videos-table-search-input">
            <Input
              placeholder="Поиск"
              aria-label="Поиск видео"
              value={search ?? ""}
              onChange={(event) => onSearchChange(event.target.value)}
              leftIcon={<Icon name="magnifyingGlassSmall" size={20} />}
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
            <table
              className="va-table"
              style={{ minWidth: showCalculationsColumn ? 1458 : 1354 }}
            >
              <colgroup>
                <col style={{ width: 44 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 250 }} />
                <col style={{ width: 116 }} />
                {showCalculationsColumn && <col style={{ width: 104 }} />}
                <col style={{ width: 125 }} />
                <col style={{ width: 135 }} />
                <col style={{ width: 125 }} />
                <col style={{ width: 67 }} />
                <col style={{ width: 140 }} />
                <col style={{ width: 136 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th className="va-videos-table-checkbox-cell">
                    <Checkbox
                      className="va-videos-table-checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleAll}
                      ariaLabel="Выбрать все видео на странице"
                    />
                  </th>
                  <th>id</th>
                  <th>Название</th>
                  <th>Обработка</th>
                  {showCalculationsColumn && <th>Расчеты</th>}
                  <th>Время суток</th>
                  <th>Длительность</th>
                  <th>Разрешение</th>
                  <th>FPS</th>
                  <th>Загрузивший</th>
                  <th>
                    {onSortChange ? (
                      <button
                        type="button"
                        className="va-videos-table-sort-header"
                        onClick={() =>
                          onSortChange(
                            sort === "uploaded_at_desc"
                              ? "uploaded_at_asc"
                              : "uploaded_at_desc",
                          )
                        }
                        style={{
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          color: "inherit",
                          font: "inherit",
                          cursor: "pointer",
                        }}
                      >
                        <span>Дата загрузки</span>
                        <Icon
                          name={sort === "uploaded_at_asc" ? "caretUp" : "caretDown"}
                          size={12}
                        />
                      </button>
                    ) : (
                      <span className="va-videos-table-sort-header">
                        <span>Дата загрузки</span>
                        <Icon name="caretDown" size={12} />
                      </span>
                    )}
                  </th>
                  <th className="va-videos-table-action-cell">Действие</th>
                </tr>
              </thead>
              <tbody className={cn(hasSelection && "has-selection")}>
                {videos.map((video) => {
                  const isSelected = video.id === selectedVideoId;
                  const isError = video.tracing_status === "error";
                  const isChecked = selectedIds.has(String(video.id));
                  const hasResolution = Boolean(video.width && video.height);
                  const hasDuration =
                    video.duration_sec !== null && video.duration_sec !== undefined;
                  const hasFps = video.fps !== null && video.fps !== undefined;
                  const authorLabel = video.author.short_name || video.author.email;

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
                      <td
                        className="va-videos-table-checkbox-cell"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Checkbox
                          className="va-videos-table-checkbox"
                          checked={isChecked}
                          onChange={(checked) => handleToggleRow(video.id, checked)}
                          ariaLabel={`Выбрать видео #${video.id}`}
                        />
                      </td>
                      <td className="va-videos-table-id cell-error-highlight">
                        #{video.id}
                      </td>
                      <td className="cell-error-highlight">
                        <div className="va-videos-table-name" title={video.name}>
                          {video.name}
                        </div>
                      </td>
                      <td className="va-videos-table-status-cell">
                        <TracingStatusBadge
                          status={video.tracing_status}
                          queuePosition={video.queue_position}
                          queueTotal={video.queue_total}
                          errorTitle={video.tracing_error}
                        />
                      </td>
                      {showCalculationsColumn && (
                        <td className="va-videos-table-nowrap cell-error-highlight">
                          {!isError && video.counter > 0 ? (
                            onOpenAnalyses ? (
                              <button
                                type="button"
                                className="va-videos-table-calc-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onOpenAnalyses(video);
                                }}
                              >
                                <span>{video.counter}</span>
                                <Icon name="caretRight" size={16} />
                              </button>
                            ) : (
                              <span>{video.counter}</span>
                            )
                          ) : (
                            <span
                              style={
                                isError ? undefined : { color: "var(--color-text-muted)" }
                              }
                            >
                              --
                            </span>
                          )}
                        </td>
                      )}
                      <td className="cell-error-highlight">
                        {video.time_of_day ? (
                          <TimeOfDayBadge timeOfDay={video.time_of_day} />
                        ) : (
                          <span
                            style={
                              isError ? undefined : { color: "var(--color-text-muted)" }
                            }
                          >
                            --
                          </span>
                        )}
                      </td>
                      <td className="va-videos-table-nowrap cell-error-highlight">
                        {hasDuration ? formatDuration(video.duration_sec) : "--"}
                      </td>
                      <td className="va-videos-table-nowrap cell-error-highlight">
                        {hasResolution ? (
                          <span className="va-videos-table-res">
                            <Icon name="highDefinition" size={14} />
                            <span>{formatResolution(video.width, video.height)}</span>
                          </span>
                        ) : (
                          "--"
                        )}
                      </td>
                      <td className="va-videos-table-nowrap cell-error-highlight">
                        {hasFps ? formatFps(video.fps) : "--"}
                      </td>
                      <td
                        className="va-videos-table-nowrap"
                        title={video.author.full_name}
                      >
                        <span className="va-videos-table-author-pill">
                          <span className="va-videos-table-author-pill-text">
                            {authorLabel}
                          </span>
                        </span>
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
                          onDeleted={onDeleted}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
