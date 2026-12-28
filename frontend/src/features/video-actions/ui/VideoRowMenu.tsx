import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { ApiError } from "@shared/api";
import { Button, Icon, Modal, Spinner } from "@shared/ui";
import type { VideoListItem } from "@entities/video";
import { useDeleteVideoMutation, useDownloadVideo } from "../model/useVideoActions";

export interface VideoRowMenuProps {
  video: VideoListItem;
  onDetails: (video: VideoListItem) => void;
  onRunAnalysis: (video: VideoListItem) => void;
  onDeleted?: (videoId: number) => void;
  onError?: (message: string) => void;
}

const MENU_WIDTH = 196;
const ESTIMATED_MENU_HEIGHT = 180;

const menuItemStyle: CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "8px 12px",
  border: "none",
  borderRadius: "var(--radius-sm)",
  background: "transparent",
  color: "var(--color-text)",
  fontSize: 13,
  textAlign: "left",
  cursor: "pointer",
};

export function VideoRowMenu({
  video,
  onDetails,
  onRunAnalysis,
  onDeleted,
  onError,
}: VideoRowMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [position, setPosition] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const { downloadVideo, downloadingId } = useDownloadVideo({ onError });
  const isDownloading = downloadingId === video.id;

  const deleteMutation = useDeleteVideoMutation({
    onDeleted: (videoId) => {
      setConfirmOpen(false);
      setDeleteError(null);
      onDeleted?.(videoId);
    },
  });

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < ESTIMATED_MENU_HEIGHT && rect.top > ESTIMATED_MENU_HEIGHT
          ? Math.max(8, rect.top - ESTIMATED_MENU_HEIGHT)
          : Math.min(window.innerHeight - 8, rect.bottom + 4);

      const left = Math.max(8, Math.min(window.innerWidth - MENU_WIDTH - 8, rect.right - MENU_WIDTH));
      setPosition({ top, left });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const canAnalyze = video.tracing_status === "done";

  const handleToggle = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setOpen((prev) => !prev);
  };

  const handleDetails = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setOpen(false);
    onDetails(video);
  };

  const handleDownload = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setOpen(false);
    await downloadVideo(video.id, video.original_filename);
  };

  const handleAnalyze = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!canAnalyze) return;
    setOpen(false);
    onRunAnalysis(video);
  };

  const handleOpenDelete = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setOpen(false);
    setDeleteError(null);
    setConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(video.id);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.detail : "Не удалось удалить видео";
      setDeleteError(message);
      onError?.(message);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="va-icon-btn"
        aria-label={`Действия для видео ${video.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
        style={{
          width: 20,
          height: 20,
          padding: 0,
          border: "none",
          justifyContent: "flex-start",
        }}
      >
        {isDownloading ? (
          <Spinner size={14} />
        ) : (
          <Icon name="dotsThreeVertical" size={18} />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onClick={(event) => event.stopPropagation()}
            style={{
              position: "fixed",
              top: position.top,
              left: position.left,
              width: MENU_WIDTH,
              zIndex: "var(--z-dropdown)",
              padding: 4,
              backgroundColor: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              boxShadow: "var(--shadow-md)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <button
              type="button"
              role="menuitem"
              style={menuItemStyle}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--color-surface-hover)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
              onClick={handleDetails}
            >
              Подробнее
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isDownloading}
              style={{
                ...menuItemStyle,
                opacity: isDownloading ? 0.5 : 1,
                cursor: isDownloading ? "not-allowed" : "pointer",
              }}
              onMouseEnter={(e) => {
                if (!isDownloading) {
                  e.currentTarget.style.backgroundColor = "var(--color-surface-hover)";
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
              onClick={handleDownload}
            >
              {isDownloading ? "Подготовка…" : "Скачать"}
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={!canAnalyze}
              title={
                !canAnalyze
                  ? "Доступно после завершения обработки трасс"
                  : undefined
              }
              style={{
                ...menuItemStyle,
                color: canAnalyze ? "var(--color-text)" : "var(--color-text-muted)",
                cursor: canAnalyze ? "pointer" : "not-allowed",
              }}
              onMouseEnter={(e) => {
                if (canAnalyze) {
                  e.currentTarget.style.backgroundColor = "var(--color-surface-hover)";
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
              onClick={handleAnalyze}
            >
              Запустить анализ
            </button>

            {video.can_delete && (
              <>
                <div
                  style={{
                    height: 1,
                    margin: "2px 4px",
                    backgroundColor: "var(--color-border)",
                  }}
                />
                <button
                  type="button"
                  role="menuitem"
                  style={{
                    ...menuItemStyle,
                    color: "var(--color-status-error-text)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "var(--color-status-error-bg)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                  }}
                  onClick={handleOpenDelete}
                >
                  Удалить
                </button>
              </>
            )}
          </div>,
          document.body,
        )}

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!deleteMutation.isPending) {
            setConfirmOpen(false);
            setDeleteError(null);
          }
        }}
        closeOnBackdrop={!deleteMutation.isPending}
        title="Удаление видео"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleteMutation.isPending}
              onClick={() => {
                setConfirmOpen(false);
                setDeleteError(null);
              }}
            >
              Отмена
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              leftIcon={deleteMutation.isPending ? <Spinner size={14} /> : undefined}
              onClick={handleConfirmDelete}
            >
              {deleteMutation.isPending ? "Удаление…" : "Удалить"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text)" }}>
            Удалить видео <strong>«{video.name}»</strong> (#{video.id})? Связанные
            трассы и результаты анализов также будут удалены.
          </p>
          {deleteError && (
            <div
              role="alert"
              style={{
                padding: "8px 10px",
                borderRadius: "var(--radius-md)",
                backgroundColor: "var(--color-status-error-bg)",
                border: "1px solid var(--color-status-error-border)",
                color: "var(--color-status-error-text)",
                fontSize: 13,
              }}
            >
              {deleteError}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
