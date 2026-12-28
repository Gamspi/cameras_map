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
        gap: 12,
        padding: 16,
        backgroundColor: "var(--color-bg)",
        border: "none",
        borderRadius: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 16,
        }}
      >
        {/* Type filter chips */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span
            style={{
              fontSize: 12,
              lineHeight: "14px",
              fontWeight: 700,
              color: "var(--color-text-secondary)",
            }}
          >
            Тип анализа
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, height: 40, alignItems: "center" }}>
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
                  style={{
                    height: 32,
                    padding: "0 12px",
                    border: active ? "none" : "1px solid var(--color-border)",
                    borderRadius: 6,
                    backgroundColor: active
                      ? "var(--color-accent-soft-strong)"
                      : "var(--color-surface)",
                    color: active ? "var(--color-accent)" : "var(--color-text)",
                    fontSize: 12,
                    lineHeight: "14px",
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease",
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status filter chips */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span
            style={{
              fontSize: 12,
              lineHeight: "14px",
              fontWeight: 700,
              color: "var(--color-text-secondary)",
            }}
          >
            Статус
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, height: 40, alignItems: "center" }}>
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
                  style={{
                    height: 32,
                    padding: "0 12px",
                    borderRadius: 6,
                    fontSize: 12,
                    lineHeight: "14px",
                    fontWeight: 700,
                    backgroundColor: active ? undefined : "var(--color-surface)",
                    cursor: "pointer",
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date range */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <label className="va-input-wrap" style={{ width: 154, gap: 6 }}>
            <span
              style={{
                fontSize: 12,
                lineHeight: "14px",
                fontWeight: 700,
                color: "var(--color-text-secondary)",
              }}
            >
              Дата от
            </span>
            <input
              type="date"
              className="va-input"
              style={{
                height: 40,
                padding: "0 10px",
                borderRadius: 10,
                fontSize: 14,
                lineHeight: "18px",
              }}
              value={draft.date_from ?? ""}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  date_from: event.target.value || undefined,
                }))
              }
            />
          </label>
          <label className="va-input-wrap" style={{ width: 154, gap: 6 }}>
            <span
              style={{
                fontSize: 12,
                lineHeight: "14px",
                fontWeight: 700,
                color: "var(--color-text-secondary)",
              }}
            >
              Дата до
            </span>
            <input
              type="date"
              className="va-input"
              style={{
                height: 40,
                padding: "0 10px",
                borderRadius: 10,
                fontSize: 14,
                lineHeight: "18px",
              }}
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
          <label className="va-input-wrap" style={{ minWidth: 190, gap: 6 }}>
            <span
              style={{
                fontSize: 12,
                lineHeight: "14px",
                fontWeight: 700,
                color: "var(--color-text-secondary)",
              }}
            >
              Автор
            </span>
            <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <select
                className="va-input"
                style={{
                  height: 40,
                  padding: "0 30px 0 10px",
                  borderRadius: 10,
                  fontSize: 14,
                  lineHeight: "18px",
                  color: selectedAuthorId
                    ? "var(--color-text)"
                    : "var(--color-text-secondary)",
                  appearance: "none",
                  WebkitAppearance: "none",
                  MozAppearance: "none",
                  cursor: "pointer",
                }}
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
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  right: 10,
                  pointerEvents: "none",
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                <Icon name="caretDown" size={12} />
              </span>
            </div>
          </label>
        )}

        {/* Video badge (optional clearable) */}
        {draft.video_id !== undefined && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span
              style={{
                fontSize: 12,
                lineHeight: "14px",
                fontWeight: 700,
                color: "var(--color-text-secondary)",
              }}
            >
              Видео
            </span>
            <div style={{ height: 40, display: "flex", alignItems: "center" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  height: 24,
                  padding: "4px 6px 4px 8px",
                  borderRadius: 4,
                  backgroundColor: "var(--color-accent-soft-strong)",
                  color: "var(--color-text)",
                  fontSize: 12,
                  lineHeight: "14px",
                  fontWeight: 700,
                }}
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
                    width: 12,
                    height: 12,
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                >
                  <Icon name="xCircle" size={12} />
                </button>
              </span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginLeft: "auto",
            height: 40,
          }}
        >
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={dateRangeInvalid}
            rightIcon={<Icon name="check" size={18} />}
            onClick={handleApply}
            style={{
              height: 40,
              padding: "8px 12px 8px 16px",
              borderRadius: 10,
            }}
          >
            Применить
          </Button>
          <Button
            type="button"
            variant="link-neutral"
            rightIcon={<Icon name="close" size={18} />}
            onClick={handleReset}
            style={{ padding: "0 4px", height: 40 }}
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
