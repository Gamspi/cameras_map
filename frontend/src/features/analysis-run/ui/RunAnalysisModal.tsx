import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@shared/api";
import { Button, Modal, Spinner } from "@shared/ui";
import type { AnalysisItem, AnalysisType } from "@entities/analysis";
import type { VideoListItem } from "@entities/video";
import { useRunAnalysisMutation } from "../model/useRunAnalysisMutation";

export interface RunAnalysisModalProps {
  open: boolean;
  onClose: () => void;
  video?: Pick<VideoListItem, "id" | "name" | "tracing_status"> | null;
  videos?: VideoListItem[];
  onStarted?: (analysis: AnalysisItem) => void;
}

const ANALYSIS_OPTIONS: Array<{
  type: AnalysisType;
  title: string;
  description: string;
}> = [
  {
    type: "traffic",
    title: "Подсчёт трафика",
    description: "Подсчёт транспортных средств по классам на основе построенных трасс.",
  },
  {
    type: "speed",
    title: "Оценка скоростей",
    description: "Расчёт средней, минимальной и максимальной скорости движения.",
  },
];

const EMPTY_VIDEOS: VideoListItem[] = [];

export function RunAnalysisModal({
  open,
  onClose,
  video,
  videos = EMPTY_VIDEOS,
  onStarted,
}: RunAnalysisModalProps) {
  const readyVideos = useMemo(
    () => videos.filter((item) => item.tracing_status === "done"),
    [videos],
  );

  const [selectedType, setSelectedType] = useState<AnalysisType>("traffic");
  const [selectedVideoId, setSelectedVideoId] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useRunAnalysisMutation({
    onSuccess: (analysis) => {
      setErrorMessage(null);
      onStarted?.(analysis);
      onClose();
    },
  });

  const targetVideoId = video?.id;

  useEffect(() => {
    if (!open) return;
    setSelectedType("traffic");
    setErrorMessage(null);
  }, [open, targetVideoId]);

  useEffect(() => {
    if (!open) return;
    if (targetVideoId !== undefined) {
      setSelectedVideoId(String(targetVideoId));
      return;
    }
    setSelectedVideoId((prev) => {
      if (prev && readyVideos.some((item) => String(item.id) === prev)) {
        return prev;
      }
      return readyVideos.length > 0 ? String(readyVideos[0].id) : "";
    });
  }, [open, targetVideoId, readyVideos]);

  const resolvedVideoId = video ? video.id : Number(selectedVideoId);
  const hasValidVideo = Boolean(
    video
      ? video.tracing_status === "done"
      : Number.isFinite(resolvedVideoId) && resolvedVideoId > 0 && readyVideos.length > 0,
  );

  const handleSubmit = async () => {
    if (!hasValidVideo || mutation.isPending) return;
    setErrorMessage(null);
    try {
      await mutation.mutateAsync({
        videoId: resolvedVideoId,
        type: selectedType,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrorMessage(
            err.detail
              ? `Невозможно запустить анализ: ${err.detail}`
              : "Анализ нельзя запустить: конфликт состояния (трассы не готовы или задача уже выполняется).",
          );
        } else {
          setErrorMessage(err.detail);
        }
      } else {
        setErrorMessage("Не удалось запустить анализ. Попробуйте ещё раз.");
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!mutation.isPending) {
          onClose();
        }
      }}
      closeOnBackdrop={!mutation.isPending}
      title="Запуск анализа"
      size="sm"
      footer={
        <>
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            disabled={!hasValidVideo || mutation.isPending}
            leftIcon={mutation.isPending ? <Spinner size={14} /> : undefined}
            onClick={handleSubmit}
          >
            {mutation.isPending ? "Запуск…" : "Запустить"}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Target video */}
        {video ? (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-md)",
              backgroundColor: "var(--color-surface-hover)",
              border: "1px solid var(--color-border)",
              fontSize: 13,
            }}
          >
            <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
              Видео #{video.id}
            </div>
            <div
              style={{
                marginTop: 2,
                fontWeight: 600,
                color: "var(--color-text)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={video.name}
            >
              {video.name}
            </div>
            {video.tracing_status !== "done" && (
              <div
                style={{
                  marginTop: 6,
                  fontSize: 12,
                  color: "var(--color-status-error-text)",
                }}
              >
                Запуск анализа доступен только после завершения обработки трасс.
              </div>
            )}
          </div>
        ) : (
          <div className="va-input-wrap">
            <label htmlFor="run-analysis-video-select" className="va-input-label">
              Видео (со статусом «Готово»)
            </label>
            {readyVideos.length > 0 ? (
              <select
                id="run-analysis-video-select"
                className="va-input"
                value={selectedVideoId}
                onChange={(event) => setSelectedVideoId(event.target.value)}
              >
                {readyVideos.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    #{item.id} — {item.name}
                  </option>
                ))}
              </select>
            ) : (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: "var(--color-surface-hover)",
                  border: "1px solid var(--color-border)",
                  fontSize: 13,
                  color: "var(--color-text-secondary)",
                }}
              >
                Нет доступных видео со статусом «Готово». Дождитесь завершения обработки
                трасс.
              </div>
            )}
          </div>
        )}

        {/* Analysis type radio cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="va-input-label">Тип анализа</span>
          {ANALYSIS_OPTIONS.map((option) => {
            const isSelected = selectedType === option.type;
            return (
              <label
                key={option.type}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "11px 12px",
                  borderRadius: "var(--radius-md)",
                  border: `1px solid ${
                    isSelected ? "var(--color-accent)" : "var(--color-border)"
                  }`,
                  backgroundColor: isSelected
                    ? "var(--color-accent-soft)"
                    : "var(--color-surface)",
                  cursor: "pointer",
                  transition: "border-color 0.15s ease, background-color 0.15s ease",
                }}
              >
                <input
                  type="radio"
                  name="analysis-type"
                  value={option.type}
                  checked={isSelected}
                  onChange={() => setSelectedType(option.type)}
                  style={{
                    marginTop: 2,
                    accentColor: "var(--color-accent)",
                    cursor: "pointer",
                  }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: isSelected ? "var(--color-accent-active)" : "var(--color-text)",
                    }}
                  >
                    {option.title}
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      fontSize: 12,
                      color: "var(--color-text-secondary)",
                    }}
                  >
                    {option.description}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {/* Error banner */}
        {errorMessage && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-md)",
              backgroundColor: "var(--color-status-error-bg)",
              border: "1px solid var(--color-status-error-border)",
              color: "var(--color-status-error-text)",
              fontSize: 13,
            }}
          >
            {errorMessage}
          </div>
        )}
      </div>
    </Modal>
  );
}
