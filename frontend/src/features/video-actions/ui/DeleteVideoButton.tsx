import { useState, type ReactNode } from "react";
import { ApiError } from "@shared/api";
import { Button, Modal, Spinner, type ButtonSize, type ButtonVariant } from "@shared/ui";
import type { VideoListItem } from "@entities/video";
import { useDeleteVideoMutation } from "../model/useVideoActions";

export interface DeleteVideoButtonProps {
  video: Pick<VideoListItem, "id" | "name" | "can_delete">;
  onDeleted?: (videoId: number) => void;
  onError?: (message: string) => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  mode?: "modal" | "inline";
  hideWhenForbidden?: boolean;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
}

export function DeleteVideoButton({
  video,
  onDeleted,
  onError,
  variant = "danger",
  size = "sm",
  mode = "modal",
  hideWhenForbidden = true,
  fullWidth = false,
  className,
  children = "Удалить",
}: DeleteVideoButtonProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const deleteMutation = useDeleteVideoMutation({
    onDeleted: (videoId) => {
      setConfirmOpen(false);
      setErrorMessage(null);
      onDeleted?.(videoId);
    },
  });

  if (!video.can_delete && hideWhenForbidden) {
    return null;
  }

  const handleConfirm = async () => {
    setErrorMessage(null);
    try {
      await deleteMutation.mutateAsync(video.id);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.detail : "Не удалось удалить видео";
      setErrorMessage(message);
      onError?.(message);
    }
  };

  if (mode === "inline" && confirmOpen) {
    return (
      <div
        style={{
          display: "inline-flex",
          flexDirection: "column",
          gap: 6,
          width: fullWidth ? "100%" : undefined,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12, color: "var(--color-status-error-text)" }}>
            Удалить?
          </span>
          <Button
            variant="danger"
            size="sm"
            disabled={deleteMutation.isPending}
            leftIcon={deleteMutation.isPending ? <Spinner size={12} /> : undefined}
            onClick={handleConfirm}
          >
            Да
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => {
              setConfirmOpen(false);
              setErrorMessage(null);
            }}
          >
            Отмена
          </Button>
        </div>
        {errorMessage && (
          <span style={{ fontSize: 12, color: "var(--color-status-error-text)" }}>
            {errorMessage}
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        fullWidth={fullWidth}
        className={className}
        disabled={!video.can_delete}
        title={!video.can_delete ? "Недостаточно прав для удаления" : undefined}
        onClick={() => {
          setErrorMessage(null);
          setConfirmOpen(true);
        }}
      >
        {children}
      </Button>

      {mode === "modal" && (
        <Modal
          open={confirmOpen}
          onClose={() => {
            if (!deleteMutation.isPending) {
              setConfirmOpen(false);
              setErrorMessage(null);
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
                  setErrorMessage(null);
                }}
              >
                Отмена
              </Button>
              <Button
                variant="danger"
                disabled={deleteMutation.isPending}
                leftIcon={deleteMutation.isPending ? <Spinner size={14} /> : undefined}
                onClick={handleConfirm}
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
            {errorMessage && (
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
                {errorMessage}
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
