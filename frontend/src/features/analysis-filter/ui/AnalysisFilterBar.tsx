import { useEffect, useState } from "react";
import { cn } from "@shared/lib";
import { Button, Icon } from "@shared/ui";
import type { AnalysisStatus, AnalysisType } from "@entities/analysis";
import {
  EMPTY_ANALYSIS_FILTERS,
  type AnalysisAuthorOption,
  type AnalysisFilterValues,
} from "../model/types";

export interface AnalysisFilterBarProps {
  value: AnalysisFilterValues;
  onApply: (next: AnalysisFilterValues) => void;
  onReset: () => void;
  authors?: AnalysisAuthorOption[];
  className?: string;
}

const TYPE_OPTIONS: Array<{ value: AnalysisType; label: string }> = [
  { value: "traffic", label: "Трафик" },
  { value: "speed", label: "Скорость" },
];

const STATUS_OPTIONS: Array<{ value: AnalysisStatus; label: string }> = [
  { value: "queued", label: "В очереди" },
  { value: "run", label: "В процессе" },
  { value: "done", label: "Готово" },
  { value: "error", label: "Ошибка" },
];

function toggleValue<T>(items: T[], target: T): T[] {
  return items.includes(target)
    ? items.filter((item) => item !== target)
    : [...items, target];
}

export function AnalysisFilterBar({
  value,
  onApply,
  onReset,
  authors,
  className,
}: AnalysisFilterBarProps) {
  const [draft, setDraft] = useState<AnalysisFilterValues>(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const dateRangeInvalid =
    Boolean(draft.date_from) &&
    Boolean(draft.date_to) &&
    (draft.date_from as string) > (draft.date_to as string);

  const handleApply = () => {
    if (dateRangeInvalid) return;
    onApply({
      type: draft.type,
      status: draft.status,
      date_from: draft.date_from || undefined,
      date_to: draft.date_to || undefined,
      author_id: draft.author_id,
      video_id: draft.video_id,
    });
  };

  const handleReset = () => {
    setDraft(EMPTY_ANALYSIS_FILTERS);
    onReset();
  };

  const handleClearVideo = () => {
    const next: AnalysisFilterValues = {
      ...draft,
      video_id: undefined,
    };
    setDraft(next);
    onApply(next);
  };

  const selectedAuthorId = draft.author_id[0] ?? "";

  return (
    <div
      className={cn(className)}
      role="region"
      aria-label="Фильтры анализов"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: "12px 14px",
        backgroundColor: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 14,
        }}
      >
        {/* Type filter pills */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span className="va-input-label">Тип анализа</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {TYPE_OPTIONS.map((option) => {
              const active = draft.type.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      type: toggleValue(prev.type, option.value),
                    }))
                  }
                  className={cn(
                    "va-badge",
                    active ? "va-badge--accent" : "va-badge--neutral",
                  )}
                  style={{ height: 30, padding: "0 11px", cursor: "pointer" }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status filter pills */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span className="va-input-label">Статус</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {STATUS_OPTIONS.map((option) => {
              const active = draft.status.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      status: toggleValue(prev.status, option.value),
                    }))
                  }
                  className={cn(
                    "va-badge",
                    active ? `va-badge--${option.value}` : "va-badge--neutral",
                  )}
                  style={{ height: 30, padding: "0 11px", cursor: "pointer" }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date range */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <label className="va-input-wrap" style={{ width: 146 }}>
            <span className="va-input-label">Дата от</span>
            <input
              type="date"
              className="va-input"
              style={{ height: 32 }}
              value={draft.date_from ?? ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  date_from: event.target.value || undefined,
                }))
              }
            />
          </label>
          <label className="va-input-wrap" style={{ width: 146 }}>
            <span className="va-input-label">Дата до</span>
            <input
              type="date"
              className="va-input"
              style={{ height: 32 }}
              value={draft.date_to ?? ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  date_to: event.target.value || undefined,
                }))
              }
            />
          </label>
        </div>

        {/* Author select (optional) */}
        {authors && authors.length > 0 && (
          <label className="va-input-wrap" style={{ minWidth: 180 }}>
            <span className="va-input-label">Автор</span>
            <select
              className="va-input"
              style={{ height: 32, cursor: "pointer" }}
              value={selectedAuthorId}
              onChange={(event) => {
                const nextAuthor = event.target.value;
                setDraft((prev) => ({
                  ...prev,
                  author_id: nextAuthor ? [nextAuthor] : [],
                }));
              }}
            >
              <option value="">Все авторы</option>
              {authors.map((author) => (
                <option key={author.id} value={author.id}>
                  {author.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Video badge (optional clearable) */}
        {draft.video_id !== undefined && (
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="va-input-label">Видео</span>
            <span
              className="va-badge va-badge--accent"
              style={{ height: 30, padding: "0 6px 0 10px", gap: 4 }}
            >
              <span>Видео #{draft.video_id}</span>
              <button
                type="button"
                aria-label="Сбросить фильтр по видео"
                onClick={handleClearVideo}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 18,
                  height: 18,
                  padding: 0,
                  border: "none",
                  borderRadius: "var(--radius-full)",
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                <Icon name="close" size={12} />
              </button>
            </span>
          </div>
        )}

        {/* Actions */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginLeft: "auto",
          }}
        >
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={dateRangeInvalid}
            leftIcon={<Icon name="check" size={14} />}
            onClick={handleApply}
          >
            Применить
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<Icon name="close" size={14} />}
            onClick={handleReset}
          >
            Сброс
          </Button>
        </div>
      </div>

      {dateRangeInvalid && (
        <div
          role="alert"
          style={{
            fontSize: 12,
            color: "var(--color-status-error-text)",
          }}
        >
          Дата «От» не может быть позже даты «До»
        </div>
      )}
    </div>
  );
}
