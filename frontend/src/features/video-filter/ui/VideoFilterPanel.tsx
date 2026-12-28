import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cn, parseDurationInput } from "@shared/lib";
import { Button, Checkbox, Icon, Input, Spinner } from "@shared/ui";
import { useVideoFiltersQuery, type TimeOfDay, type TracingStatus } from "@entities/video";
import type { VideoDatePreset, VideoFilterValues } from "../model/types";

export interface VideoFilterPanelProps {
  value: VideoFilterValues;
  onApply: (next: VideoFilterValues) => void;
  onReset: () => void;
  className?: string;
  style?: CSSProperties;
}

type FilterSectionKey =
  | "date"
  | "duration"
  | "tracing"
  | "timeOfDay"
  | "author"
  | "resolution"
  | "fps";

const DATE_PRESET_OPTIONS: Array<{ value: VideoDatePreset; label: string }> = [
  { value: "all", label: "Все время" },
  { value: "today", label: "Сегодня" },
  { value: "7d", label: "7 дней" },
  { value: "30d", label: "30 дней" },
  { value: "custom", label: "Свой диапазон" },
];

const TRACING_STATUS_OPTIONS: Array<{
  value: TracingStatus;
  label: string;
  dotColor: string;
}> = [
  { value: "done", label: "Готово", dotColor: "var(--color-status-done-border)" },
  { value: "run", label: "В процессе", dotColor: "var(--color-status-run-border)" },
  { value: "queued", label: "В очереди", dotColor: "var(--color-status-queued-border)" },
  { value: "error", label: "Ошибка", dotColor: "var(--color-status-error-border)" },
];

const TIME_OF_DAY_OPTIONS: Array<{
  value: TimeOfDay;
  label: string;
}> = [
  { value: "morning", label: "Утро" },
  { value: "day", label: "День" },
  { value: "evening", label: "Вечер" },
  { value: "night", label: "Ночь" },
];

const RESOLUTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "hd", label: "HD (720x480)" },
  { value: "fullhd", label: "Full HD (1920x1080)" },
  { value: "4k", label: "4k (3840х2160)" },
];

const FPS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "15", label: "15 FPS" },
  { value: "24", label: "24 FPS" },
  { value: "25", label: "25 FPS" },
  { value: "30", label: "30 FPS" },
  { value: "60", label: "60 FPS" },
];

function toggleItem<T>(list: T[], item: T, checked: boolean): T[] {
  if (checked) {
    return list.includes(item) ? list : [...list, item];
  }
  return list.filter((entry) => entry !== item);
}

const sectionStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
};

const sectionHeaderButtonStyle: CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 16,
  height: 40,
  padding: "12px",
  margin: 0,
  border: "none",
  background: "transparent",
  cursor: "pointer",
  textAlign: "left",
};

const sectionTitleStyle: CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  lineHeight: "16px",
  color: "#000000",
  margin: 0,
};

const sectionBodyStyle: CSSProperties = {
  padding: "0 12px",
  display: "flex",
  flexDirection: "column",
  gap: 4,
};

const optionRowStyle: CSSProperties = {
  padding: "6px 8px",
  borderRadius: 6,
  minHeight: 30,
  display: "flex",
  alignItems: "center",
};

const optionTextStyle: CSSProperties = {
  fontSize: 14,
  lineHeight: "18px",
  color: "var(--color-text)",
};

const selectWrapperStyle: CSSProperties = {
  position: "relative",
  width: "100%",
};

const selectCaretStyle: CSSProperties = {
  position: "absolute",
  right: 10,
  top: "50%",
  transform: "translateY(-50%)",
  pointerEvents: "none",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export function VideoFilterPanel({
  value,
  onApply,
  onReset,
  className,
  style,
}: VideoFilterPanelProps) {
  const [draft, setDraft] = useState<VideoFilterValues>(value);
  const [authorSearch, setAuthorSearch] = useState("");
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [selectedResolutions, setSelectedResolutions] = useState<string[]>([]);
  const [selectedFps, setSelectedFps] = useState("");
  const [openSections, setOpenSections] = useState<Record<FilterSectionKey, boolean>>({
    date: true,
    duration: true,
    tracing: true,
    timeOfDay: true,
    author: true,
    resolution: true,
    fps: true,
  });

  const { data: filtersData, isLoading: isAuthorsLoading } = useVideoFiltersQuery();

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const toggleSection = (key: FilterSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const authors = filtersData?.authors ?? [];
  const filteredAuthors = useMemo(() => {
    const query = authorSearch.trim().toLowerCase();
    if (!query) return authors;
    return authors.filter(
      (author) =>
        author.short_name.toLowerCase().includes(query) ||
        author.full_name.toLowerCase().includes(query) ||
        author.email.toLowerCase().includes(query),
    );
  }, [authors, authorSearch]);

  const visibleAuthors = showAllAuthors
    ? filteredAuthors
    : filteredAuthors.slice(0, 4);

  const durationFromInvalid =
    draft.durationFrom.trim() !== "" && parseDurationInput(draft.durationFrom) === undefined;
  const durationToInvalid =
    draft.durationTo.trim() !== "" && parseDurationInput(draft.durationTo) === undefined;

  const durationFromSec = parseDurationInput(draft.durationFrom);
  const durationToSec = parseDurationInput(draft.durationTo);
  const durationRangeInvalid =
    durationFromSec !== undefined &&
    durationToSec !== undefined &&
    durationFromSec > durationToSec;

  const dateRangeInvalid =
    draft.datePreset === "custom" &&
    Boolean(draft.dateFrom) &&
    Boolean(draft.dateTo) &&
    draft.dateFrom > draft.dateTo;

  const hasValidationError =
    durationFromInvalid || durationToInvalid || durationRangeInvalid || dateRangeInvalid;

  const handleApply = () => {
    if (hasValidationError) return;
    onApply(draft);
  };

  const handleReset = () => {
    setAuthorSearch("");
    setShowAllAuthors(false);
    setSelectedResolutions([]);
    setSelectedFps("");
    onReset();
  };

  return (
    <aside
      className={cn(className)}
      aria-label="Фильтры видео"
      style={{
        width: "100%",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--color-bg)",
        border: "none",
        borderRadius: 0,
        overflow: "hidden",
        height: "100%",
        ...style,
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "0 0 64px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            height: 40,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            padding: "24px 12px 0",
            backgroundColor: "var(--color-bg)",
          }}
        >
          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              lineHeight: "20px",
              color: "var(--color-text)",
            }}
          >
            Фильтрация видео
          </span>
        </div>

        {/* Дата загрузки в систему */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.date}
            onClick={() => toggleSection("date")}
          >
            <span style={sectionTitleStyle}>Дата загрузки в систему</span>
            <Icon name={openSections.date ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.date && (
            <div style={sectionBodyStyle}>
              <div style={selectWrapperStyle}>
                <select
                  className="va-input"
                  aria-label="Дата загрузки в систему"
                  style={{
                    height: 40,
                    borderRadius: 10,
                    padding: "10px 30px 10px 10px",
                    fontSize: 14,
                    lineHeight: "18px",
                    color:
                      draft.datePreset === "all"
                        ? "var(--color-text-secondary)"
                        : "var(--color-text)",
                    appearance: "none",
                    WebkitAppearance: "none",
                    MozAppearance: "none",
                    cursor: "pointer",
                  }}
                  value={draft.datePreset}
                  onChange={(event) => {
                    const preset = event.target.value as VideoDatePreset;
                    setDraft((prev) => ({
                      ...prev,
                      datePreset: preset,
                      dateFrom: preset === "custom" ? prev.dateFrom : "",
                      dateTo: preset === "custom" ? prev.dateTo : "",
                    }));
                  }}
                >
                  {DATE_PRESET_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true" style={selectCaretStyle}>
                  <Icon name="caretDown" size={12} />
                </span>
              </div>

              {draft.datePreset === "custom" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <Input
                    type="date"
                    label="От"
                    value={draft.dateFrom}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, dateFrom: event.target.value }))
                    }
                  />
                  <Input
                    type="date"
                    label="До"
                    value={draft.dateTo}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, dateTo: event.target.value }))
                    }
                    error={dateRangeInvalid ? "Дата «До» раньше даты «От»" : undefined}
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Продолжительность */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.duration}
            onClick={() => toggleSection("duration")}
          >
            <span style={sectionTitleStyle}>Продолжительность</span>
            <Icon name={openSections.duration ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.duration && (
            <div style={sectionBodyStyle}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 24px 1fr",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Input
                  type="text"
                  aria-label="Продолжительность от"
                  placeholder="От"
                  leftIcon={<Icon name="timer" size={20} />}
                  style={{
                    height: 40,
                    borderRadius: 10,
                    fontSize: 14,
                    lineHeight: "18px",
                    paddingLeft: 38,
                  }}
                  value={draft.durationFrom}
                  error={durationFromInvalid ? "Формат чч:мм:сс" : undefined}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, durationFrom: event.target.value }))
                  }
                />
                <span
                  aria-hidden="true"
                  style={{
                    width: 24,
                    height: 1,
                    backgroundColor: "var(--color-border)",
                  }}
                />
                <Input
                  type="text"
                  aria-label="Продолжительность до"
                  placeholder="До"
                  leftIcon={<Icon name="timer" size={20} />}
                  style={{
                    height: 40,
                    borderRadius: 10,
                    fontSize: 14,
                    lineHeight: "18px",
                    paddingLeft: 38,
                  }}
                  value={draft.durationTo}
                  error={
                    durationToInvalid
                      ? "Формат чч:мм:сс"
                      : durationRangeInvalid
                        ? "До < От"
                        : undefined
                  }
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, durationTo: event.target.value }))
                  }
                />
              </div>
            </div>
          )}
        </section>

        {/* Обработка трасс */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.tracing}
            onClick={() => toggleSection("tracing")}
          >
            <span style={sectionTitleStyle}>Обработка трасс</span>
            <Icon name={openSections.tracing ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.tracing && (
            <div style={sectionBodyStyle}>
              {TRACING_STATUS_OPTIONS.map((option) => (
                <div key={option.value} style={optionRowStyle}>
                  <Checkbox
                    checked={draft.tracingStatuses.includes(option.value)}
                    onChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        tracingStatuses: toggleItem(prev.tracingStatuses, option.value, checked),
                      }))
                    }
                    label={
                      <span
                        style={{
                          ...optionTextStyle,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "var(--radius-full)",
                            backgroundColor: option.dotColor,
                            flexShrink: 0,
                          }}
                        />
                        <span>{option.label}</span>
                      </span>
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Время суток */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.timeOfDay}
            onClick={() => toggleSection("timeOfDay")}
          >
            <span style={sectionTitleStyle}>Время суток</span>
            <Icon name={openSections.timeOfDay ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.timeOfDay && (
            <div style={sectionBodyStyle}>
              {TIME_OF_DAY_OPTIONS.map((option) => (
                <div key={option.value} style={optionRowStyle}>
                  <Checkbox
                    checked={draft.timesOfDay.includes(option.value)}
                    onChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        timesOfDay: toggleItem(prev.timesOfDay, option.value, checked),
                      }))
                    }
                    label={<span style={optionTextStyle}>{option.label}</span>}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Загрузивший */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.author}
            onClick={() => toggleSection("author")}
          >
            <span style={sectionTitleStyle}>Загрузивший</span>
            <Icon name={openSections.author ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.author && (
            <div style={{ ...sectionBodyStyle, gap: 10 }}>
              <Input
                type="text"
                placeholder="Поиск"
                aria-label="Поиск по ФИО"
                value={authorSearch}
                style={{
                  height: 40,
                  borderRadius: 10,
                  backgroundColor: "var(--color-surface-subtle)",
                  border: "none",
                  fontSize: 14,
                  lineHeight: "18px",
                  padding: "10px 34px 10px 10px",
                }}
                rightIcon={<Icon name="magnifyingGlassSmall" size={16} />}
                onChange={(event) => setAuthorSearch(event.target.value)}
              />

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={optionRowStyle}>
                  <Checkbox
                    checked={draft.authorIds.length === 0}
                    onChange={(checked) => {
                      if (checked) {
                        setDraft((prev) => ({ ...prev, authorIds: [] }));
                      }
                    }}
                    label={<span style={optionTextStyle}>Все</span>}
                  />
                </div>

                <div
                  aria-hidden="true"
                  style={{
                    height: 1,
                    backgroundColor: "var(--color-divider)",
                    margin: "2px 0",
                  }}
                />

                {isAuthorsLoading ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px" }}>
                    <Spinner size={14} />
                    <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                      Загрузка списка…
                    </span>
                  </div>
                ) : visibleAuthors.length === 0 ? (
                  <span style={{ fontSize: 12, color: "var(--color-text-muted)", padding: "2px 8px" }}>
                    Авторы не найдены
                  </span>
                ) : (
                  visibleAuthors.map((author) => (
                    <div key={author.id} style={optionRowStyle}>
                      <Checkbox
                        checked={draft.authorIds.includes(author.id)}
                        onChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            authorIds: toggleItem(prev.authorIds, author.id, checked),
                          }))
                        }
                        label={
                          <span style={optionTextStyle} title={author.full_name}>
                            {author.short_name}
                          </span>
                        }
                      />
                    </div>
                  ))
                )}
              </div>

              {!isAuthorsLoading && filteredAuthors.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllAuthors((prev) => !prev)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    alignSelf: "flex-start",
                    gap: 2,
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    fontSize: 12,
                    lineHeight: "14px",
                    fontWeight: 700,
                    color: "#537ae9",
                    cursor: "pointer",
                  }}
                >
                  <span>{showAllAuthors ? "Свернуть" : "Показать все"}</span>
                  <Icon name={showAllAuthors ? "caretUp" : "caretDown"} size={12} />
                </button>
              )}
            </div>
          )}
        </section>

        {/* Разрешение */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.resolution}
            onClick={() => toggleSection("resolution")}
          >
            <span style={sectionTitleStyle}>Разрешение</span>
            <Icon name={openSections.resolution ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.resolution && (
            <div style={sectionBodyStyle}>
              {RESOLUTION_OPTIONS.map((option) => (
                <div key={option.value} style={optionRowStyle}>
                  <Checkbox
                    checked={selectedResolutions.includes(option.value)}
                    onChange={(checked) =>
                      setSelectedResolutions((prev) => toggleItem(prev, option.value, checked))
                    }
                    label={<span style={optionTextStyle}>{option.label}</span>}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* FPS */}
        <section style={sectionStyle}>
          <button
            type="button"
            style={sectionHeaderButtonStyle}
            aria-expanded={openSections.fps}
            onClick={() => toggleSection("fps")}
          >
            <span style={sectionTitleStyle}>FPS</span>
            <Icon name={openSections.fps ? "caretDown" : "caretUp"} size={16} />
          </button>
          {openSections.fps && (
            <div style={sectionBodyStyle}>
              <div style={selectWrapperStyle}>
                <select
                  className="va-input"
                  aria-label="FPS"
                  value={selectedFps}
                  onChange={(event) => setSelectedFps(event.target.value)}
                  style={{
                    height: 40,
                    borderRadius: 10,
                    padding: "10px 30px 10px 10px",
                    fontSize: 14,
                    lineHeight: "18px",
                    color: selectedFps
                      ? "var(--color-text)"
                      : "var(--color-text-secondary)",
                    appearance: "none",
                    WebkitAppearance: "none",
                    MozAppearance: "none",
                    cursor: "pointer",
                  }}
                >
                  <option value="">Выберите значение</option>
                  {FPS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true" style={selectCaretStyle}>
                  <Icon name="caretDown" size={12} />
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Sticky footer actions */}
      <div
        style={{
          position: "sticky",
          bottom: 0,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          height: 64,
          alignItems: "center",
          padding: "12px",
          borderTop: "1px solid var(--color-divider)",
          backgroundColor: "var(--color-bg)",
        }}
      >
        <Button
          variant="primary"
          size="md"
          disabled={hasValidationError}
          onClick={handleApply}
          fullWidth
          rightIcon={<Icon name="check" size={18} />}
          style={{
            height: 40,
            borderRadius: 10,
            padding: "8px 8px 8px 16px",
            backgroundColor: "var(--color-accent)",
            color: "#f2e8fd",
            fontSize: 14,
            lineHeight: "16px",
            fontWeight: 700,
          }}
        >
          Применить
        </Button>
        <Button
          variant="ghost"
          size="md"
          onClick={handleReset}
          fullWidth
          rightIcon={<Icon name="close" size={18} />}
          style={{
            height: 40,
            borderRadius: 10,
            padding: 0,
            background: "transparent",
            border: "none",
            color: "var(--color-text)",
            fontSize: 14,
            lineHeight: "16px",
            fontWeight: 700,
          }}
        >
          Сброс
        </Button>
      </div>
    </aside>
  );
}
