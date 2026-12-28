import { useMemo, useState } from "react";
import {
  AnalysisResultView,
  AnalysisStatusBadge,
  AnalysisTypeBadge,
  useCameraAnalysesQuery,
  type AnalysisItem,
  type AnalysisQueryParams,
} from "@entities/analysis";
import { useVideosQuery } from "@entities/video";
import {
  AnalysisFilterBar,
  type AnalysisAuthorOption,
  type AnalysisFilterValues,
} from "@features/analysis-filter";
import { RunAnalysisModal } from "@features/analysis-run";
import { cn, formatDateTime } from "@shared/lib";
import { Button, EmptyState, Icon, Pagination, Spinner } from "@shared/ui";
import "./analyses-panel.css";

export interface AnalysesPanelProps {
  cameraId: string;
  filters: AnalysisFilterValues;
  onApplyFilters: (v: AnalysisFilterValues) => void;
  onResetFilters: () => void;
  offset: number;
  limit: number;
  onPageChange: (offset: number) => void;
  onLimitChange: (limit: number) => void;
}

export function AnalysesPanel({
  cameraId,
  filters,
  onApplyFilters,
  onResetFilters,
  offset,
  limit,
  onPageChange,
  onLimitChange,
}: AnalysesPanelProps) {
  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const [runModalOpen, setRunModalOpen] = useState(false);

  const queryParams = useMemo<AnalysisQueryParams>(
    () => ({
      type: filters.type.length > 0 ? filters.type : undefined,
      status: filters.status.length > 0 ? filters.status : undefined,
      date_from: filters.date_from || undefined,
      date_to: filters.date_to || undefined,
      author_id: filters.author_id.length > 0 ? filters.author_id : undefined,
      video_id: filters.video_id,
      offset,
      limit,
    }),
    [filters, offset, limit],
  );

  const {
    data: analysesData,
    isLoading,
    isError,
    error,
  } = useCameraAnalysesQuery(cameraId, queryParams);

  const { data: videosData } = useVideosQuery({
    camera_uuid: cameraId,
    limit: 200,
  });

  const authorOptions = useMemo<AnalysisAuthorOption[]>(() => {
    const map = new Map<string, string>();
    for (const item of analysesData?.items ?? []) {
      map.set(item.author.id, item.author.short_name);
    }
    for (const video of videosData?.items ?? []) {
      map.set(video.author.id, video.author.short_name);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [analysesData?.items, videosData?.items]);

  const items = analysesData?.items ?? [];
  const total = analysesData?.total ?? 0;

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="va-analyses-panel">
      <div className="va-analyses-panel-toolbar">
        <div className="va-analyses-panel-heading">
          <h2 className="va-analyses-panel-title">Результаты анализов</h2>
          <span className="va-badge va-badge--neutral">{total}</span>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => setRunModalOpen(true)}
        >
          Запустить анализ
        </Button>
      </div>

      <AnalysisFilterBar
        value={filters}
        onApply={onApplyFilters}
        onReset={onResetFilters}
        authors={authorOptions}
      />

      <div className="va-analyses-panel-card">
        <div className="va-analyses-panel-card-header">
          <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
            Всего записей: <strong style={{ color: "var(--color-text)" }}>{total}</strong>
          </span>

          <Pagination
            total={total}
            offset={offset}
            limit={limit}
            onPageChange={onPageChange}
            onLimitChange={onLimitChange}
          />
        </div>

        {isLoading ? (
          <div className="va-analyses-panel-loading">
            <Spinner size={20} />
            <span>Загрузка анализов...</span>
          </div>
        ) : isError ? (
          <div style={{ padding: 16 }}>
            <div className="va-analyses-panel-error-box" role="alert">
              {error instanceof Error
                ? error.message
                : "Не удалось загрузить список анализов."}
            </div>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Анализы не найдены"
            description="Запустите новый анализ для готового видео или измените параметры фильтрации."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRunModalOpen(true)}
              >
                Запустить анализ
              </Button>
            }
          />
        ) : (
          <div className="va-analyses-panel-scroll">
            <table className="va-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Видео</th>
                  <th>Тип</th>
                  <th>Статус</th>
                  <th>Запустил</th>
                  <th>Дата запуска</th>
                  <th>Завершён</th>
                  <th>Результат</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isExpanded = expandedIds.includes(item.id);
                  const hasError = Boolean(item.error);
                  const canExpand =
                    hasError || item.result !== null || item.status === "done";

                  return (
                    <AnalysisTableRow
                      key={item.id}
                      item={item}
                      isExpanded={isExpanded}
                      canExpand={canExpand}
                      onToggle={() => toggleExpand(item.id)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && total > 0 && (
          <div className="va-analyses-panel-card-footer">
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

      <RunAnalysisModal
        open={runModalOpen}
        onClose={() => setRunModalOpen(false)}
        videos={videosData?.items ?? []}
      />
    </div>
  );
}

interface AnalysisTableRowProps {
  item: AnalysisItem;
  isExpanded: boolean;
  canExpand: boolean;
  onToggle: () => void;
}

function AnalysisTableRow({
  item,
  isExpanded,
  canExpand,
  onToggle,
}: AnalysisTableRowProps) {
  const isError = item.status === "error" || Boolean(item.error);

  return (
    <>
      <tr>
        <td className="va-analyses-panel-nowrap" style={{ fontWeight: 500 }}>
          #{item.id}
        </td>
        <td>
          <div
            className="va-analyses-panel-video-name"
            title={`#${item.video_id} ${item.video_name}`}
          >
            <span style={{ color: "var(--color-text-secondary)", marginRight: 6 }}>
              #{item.video_id}
            </span>
            {item.video_name}
          </div>
        </td>
        <td>
          <AnalysisTypeBadge type={item.type} />
        </td>
        <td>
          <AnalysisStatusBadge status={item.status} errorTitle={item.error} />
        </td>
        <td className="va-analyses-panel-nowrap" title={item.author.full_name}>
          {item.author.short_name}
        </td>
        <td className="va-analyses-panel-nowrap">
          {formatDateTime(item.created_at)}
        </td>
        <td className="va-analyses-panel-nowrap">
          {formatDateTime(item.finished_at)}
        </td>
        <td>
          {canExpand ? (
            <button
              type="button"
              className={cn(
                "va-analyses-panel-expand-btn",
                isError && "is-error",
              )}
              aria-expanded={isExpanded}
              onClick={onToggle}
            >
              <span>
                {isError
                  ? isExpanded
                    ? "Скрыть ошибку"
                    : "Ошибка"
                  : isExpanded
                    ? "Скрыть"
                    : "Показать"}
              </span>
              <Icon
                name={isExpanded ? "caretDown" : "caretRight"}
                size={12}
                style={{ opacity: 0.75 }}
              />
            </button>
          ) : (
            <span style={{ color: "var(--color-text-muted)" }}>—</span>
          )}
        </td>
      </tr>

      {isExpanded && (
        <tr className="va-analyses-panel-expanded-row">
          <td colSpan={8}>
            {item.error ? (
              <div className="va-analyses-panel-error-box" role="alert">
                {item.error}
              </div>
            ) : (
              <AnalysisResultView
                type={item.type}
                result={item.result}
                error={item.error}
              />
            )}
          </td>
        </tr>
      )}
    </>
  );
}
