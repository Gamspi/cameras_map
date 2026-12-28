import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@shared/lib";
import { Button, Checkbox, Icon, Input, Spinner } from "@shared/ui";
import { useCameraFiltersQuery } from "@entities/camera";
import { EMPTY_CAMERA_FILTERS, type CameraFilterValues } from "../model/types";

export interface CameraFilterPanelProps {
  value: CameraFilterValues;
  onApply: (next: CameraFilterValues) => void;
  onReset: () => void;
  onClose?: () => void;
  className?: string;
}

interface CollapsibleSectionProps {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}

function CollapsibleSection({
  title,
  count = 0,
  defaultOpen = true,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      style={{
        borderBottom: "1px solid var(--color-border)",
        padding: "12px 16px",
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: 0,
          border: "none",
          background: "transparent",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 13,
            fontWeight: 600,
            color: "var(--color-text)",
          }}
        >
          <span>{title}</span>
          {count > 0 && (
            <span
              className="va-badge va-badge--accent"
              style={{ height: 18, padding: "0 6px", fontSize: 11 }}
            >
              {count}
            </span>
          )}
        </span>
        <Icon
          name={open ? "caretDown" : "caretRight"}
          size={14}
          style={{ opacity: 0.7 }}
        />
      </button>
      {open && <div style={{ marginTop: 10 }}>{children}</div>}
    </section>
  );
}

function parseNonNegativeInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

function toggleItem<T>(items: T[], target: T, checked: boolean): T[] {
  if (checked) {
    return items.includes(target) ? items : [...items, target];
  }
  return items.filter((item) => item !== target);
}

export function CameraFilterPanel({
  value,
  onApply,
  onReset,
  onClose,
  className,
}: CameraFilterPanelProps) {
  const [draft, setDraft] = useState<CameraFilterValues>(value);
  const [videosFromText, setVideosFromText] = useState(
    value.videos_from !== undefined ? String(value.videos_from) : "",
  );
  const [videosToText, setVideosToText] = useState(
    value.videos_to !== undefined ? String(value.videos_to) : "",
  );

  const { data: options, isLoading, isError, refetch } = useCameraFiltersQuery();

  useEffect(() => {
    setDraft(value);
    setVideosFromText(
      value.videos_from !== undefined ? String(value.videos_from) : "",
    );
    setVideosToText(
      value.videos_to !== undefined ? String(value.videos_to) : "",
    );
  }, [value]);

  const parsedFrom = parseNonNegativeInt(videosFromText);
  const parsedTo = parseNonNegativeInt(videosToText);
  const rangeInvalid =
    parsedFrom !== undefined && parsedTo !== undefined && parsedFrom > parsedTo;

  const videosActiveCount =
    (parsedFrom !== undefined ? 1 : 0) + (parsedTo !== undefined ? 1 : 0);

  const totalActiveCount =
    videosActiveCount +
    draft.model.length +
    draft.camera_type_cd.length +
    draft.camera_class_cd.length;

  const handleApply = () => {
    if (rangeInvalid) return;
    onApply({
      videos_from: parsedFrom,
      videos_to: parsedTo,
      model: draft.model,
      camera_type_cd: draft.camera_type_cd,
      camera_class_cd: draft.camera_class_cd,
    });
  };

  const handleReset = () => {
    setDraft(EMPTY_CAMERA_FILTERS);
    setVideosFromText("");
    setVideosToText("");
    onReset();
  };

  return (
    <aside
      className={cn(className)}
      aria-label="Фильтры камер"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        backgroundColor: "var(--color-surface)",
        borderRight: "1px solid var(--color-border)",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "12px 16px",
          borderBottom: "1px solid var(--color-border)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Icon name="funnel" size={16} />
          <h2
            style={{
              margin: 0,
              fontSize: 15,
              fontWeight: 600,
              color: "var(--color-text)",
            }}
          >
            Фильтры
          </h2>
          {totalActiveCount > 0 && (
            <span
              className="va-badge va-badge--accent"
              style={{ height: 20, padding: "0 7px", fontSize: 11 }}
            >
              {totalActiveCount}
            </span>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            className="va-icon-btn"
            aria-label="Закрыть фильтры"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </header>

      <div style={{ flex: 1, overflowY: "auto" }}>
        <CollapsibleSection
          title="Кол-во загруженных видео"
          count={videosActiveCount}
          defaultOpen
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
            }}
          >
            <Input
              label="От"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="0"
              value={videosFromText}
              onChange={(event) => {
                setVideosFromText(event.target.value);
                setDraft((prev) => ({
                  ...prev,
                  videos_from: parseNonNegativeInt(event.target.value),
                }));
              }}
            />
            <Input
              label="До"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="∞"
              value={videosToText}
              onChange={(event) => {
                setVideosToText(event.target.value);
                setDraft((prev) => ({
                  ...prev,
                  videos_to: parseNonNegativeInt(event.target.value),
                }));
              }}
            />
          </div>
          {rangeInvalid && (
            <div
              role="alert"
              style={{
                marginTop: 6,
                fontSize: 12,
                color: "var(--color-status-error-text)",
              }}
            >
              Значение «От» не может быть больше «До»
            </div>
          )}
        </CollapsibleSection>

        {isLoading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "16px",
              fontSize: 13,
              color: "var(--color-text-secondary)",
            }}
          >
            <Spinner size={16} />
            <span>Загрузка фильтров...</span>
          </div>
        )}

        {isError && (
          <div
            style={{
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              fontSize: 13,
              color: "var(--color-status-error-text)",
            }}
          >
            <span>Не удалось загрузить варианты фильтров.</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void refetch();
              }}
            >
              Повторить
            </Button>
          </div>
        )}

        {options && (
          <>
            <CollapsibleSection
              title="Модель камеры"
              count={draft.model.length}
              defaultOpen
            >
              {options.models.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных моделей
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    maxHeight: 200,
                    overflowY: "auto",
                    paddingRight: 4,
                  }}
                >
                  {options.models.map((modelName) => (
                    <Checkbox
                      key={modelName}
                      checked={draft.model.includes(modelName)}
                      label={modelName}
                      onChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          model: toggleItem(prev.model, modelName, checked),
                        }))
                      }
                    />
                  ))}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection
              title="Тип камеры"
              count={draft.camera_type_cd.length}
              defaultOpen
            >
              {options.types.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных типов
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  {options.types.map((item) => (
                    <Checkbox
                      key={item.cd}
                      checked={draft.camera_type_cd.includes(item.cd)}
                      label={item.name}
                      onChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          camera_type_cd: toggleItem(
                            prev.camera_type_cd,
                            item.cd,
                            checked,
                          ),
                        }))
                      }
                    />
                  ))}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection
              title="Класс камеры"
              count={draft.camera_class_cd.length}
              defaultOpen
            >
              {options.classes.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных классов
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  {options.classes.map((item) => (
                    <Checkbox
                      key={item.cd}
                      checked={draft.camera_class_cd.includes(item.cd)}
                      label={item.name}
                      onChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          camera_class_cd: toggleItem(
                            prev.camera_class_cd,
                            item.cd,
                            checked,
                          ),
                        }))
                      }
                    />
                  ))}
                </div>
              )}
            </CollapsibleSection>
          </>
        )}
      </div>

      <footer
        style={{
          position: "sticky",
          bottom: 0,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 8,
          padding: "12px 16px",
          borderTop: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
          flexShrink: 0,
        }}
      >
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={rangeInvalid}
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
      </footer>
    </aside>
  );
}
