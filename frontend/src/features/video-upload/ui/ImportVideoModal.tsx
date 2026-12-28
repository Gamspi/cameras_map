import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from "react";
import { Button, Icon, Modal } from "@shared/ui";
import type { VideoUploadResponse } from "@entities/video";
import {
  getUploadFileKey,
  useVideoUpload,
  type FileUploadState,
} from "../model/useVideoUpload";

export interface ImportVideoModalProps {
  open: boolean;
  onClose: () => void;
  cameraId: string;
  cameraCode?: string;
  cameraName?: string;
  onUploaded?: (response: VideoUploadResponse) => void;
}

const CARD_ACTION_BUTTON_STYLE: CSSProperties = {
  width: 16,
  height: 16,
  padding: 0,
  border: "none",
  background: "transparent",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export function ImportVideoModal({
  open,
  onClose,
  cameraId,
  cameraCode,
  cameraName,
  onUploaded,
}: ImportVideoModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [cachedStates, setCachedStates] = useState<Record<string, FileUploadState>>({});
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const {
    uploadFiles,
    abort,
    reset,
    isUploading,
    fileStates,
    result,
    error,
  } = useVideoUpload({ onUploaded });

  useEffect(() => {
    if (Object.keys(fileStates).length === 0) return;
    setCachedStates((prev) => ({ ...prev, ...fileStates }));
  }, [fileStates]);

  useEffect(() => {
    if (!open) {
      reset();
      setSelectedFiles([]);
      setCachedStates({});
      setIsDragging(false);
    }
  }, [open, reset]);

  const getFileState = useCallback(
    (key: string): FileUploadState | undefined => fileStates[key] ?? cachedStates[key],
    [fileStates, cachedStates],
  );

  const appendFiles = useCallback((incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;

    setSelectedFiles((prev) => {
      const existingKeys = new Set(prev.map(getUploadFileKey));
      const next = [...prev];
      for (const file of arr) {
        const key = getUploadFileKey(file);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          next.push(file);
        }
      }
      return next;
    });
  }, []);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isUploading) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      appendFiles(event.dataTransfer.files);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleRemoveFile = (key: string) => {
    if (isUploading) {
      abort();
    }
    const remaining = selectedFiles.filter((file) => getUploadFileKey(file) !== key);
    setSelectedFiles(remaining);
    setCachedStates((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (remaining.length === 0) {
      reset();
    }
  };

  const handleRetryFile = async (file: File) => {
    if (isUploading || !cameraId) return;
    await uploadFiles(cameraId, [file]);
  };

  const hasFiles = selectedFiles.length > 0;
  const allDone =
    hasFiles &&
    selectedFiles.every((file) => getFileState(getUploadFileKey(file))?.status === "done");

  const handlePrimaryClick = async () => {
    if (isUploading) return;
    if (allDone) {
      onClose();
      return;
    }
    if (!cameraId) return;
    const filesToUpload = selectedFiles.filter(
      (file) => getFileState(getUploadFileKey(file))?.status !== "done",
    );
    if (filesToUpload.length === 0) {
      onClose();
      return;
    }
    await uploadFiles(cameraId, filesToUpload);
  };

  const handleClose = () => {
    if (isUploading) {
      abort();
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeOnBackdrop={!isUploading}
      title="Импорт видео"
      size="lg"
      footer={
        hasFiles ? (
          <>
            <Button variant="link" onClick={handleClose}>
              Отмена
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={isUploading || (!allDone && !cameraId)}
              onClick={handlePrimaryClick}
              style={{
                height: 40,
                padding: "8px 16px",
                borderRadius: 10,
                color: "#f2e8fd",
                fontWeight: 700,
              }}
            >
              {allDone ? "Готово" : "Загрузить"}
            </Button>
          </>
        ) : (
          <Button variant="link" onClick={handleClose}>
            Отмена
          </Button>
        )
      }
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".mp4,video/mp4"
        style={{ display: "none" }}
        onChange={(event) => {
          if (event.target.files) {
            appendFiles(event.target.files);
          }
          event.target.value = "";
        }}
      />

      {(cameraCode || cameraName) && (
        <div
          style={{
            marginBottom: 12,
            fontSize: 13,
            lineHeight: "18px",
            color: "var(--color-text-secondary)",
          }}
        >
          Камера:{" "}
          <strong style={{ color: "var(--color-text)" }}>
            {cameraCode ? `#${cameraCode}` : ""}
            {cameraCode && cameraName ? " — " : ""}
            {cameraName ?? ""}
          </strong>
        </div>
      )}

      {!hasFiles ? (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          style={{
            height: 116,
            padding: 24,
            gap: 16,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 10,
            border: isDragging
              ? "1px solid var(--color-accent)"
              : "1px solid var(--color-border)",
            backgroundColor: isDragging
              ? "var(--color-accent-soft)"
              : "var(--color-surface-toner)",
            transition: "border-color 0.15s ease, background-color 0.15s ease",
          }}
        >
          <p
            style={{
              fontSize: 12,
              lineHeight: "16px",
              fontWeight: 400,
              color: "var(--color-text-secondary)",
              textAlign: "center",
              margin: 0,
            }}
          >
            Перенесите файл в данную область или загрузите из каталога вручную
          </p>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            style={{
              height: 24,
              padding: "2px 8px 2px 4px",
              gap: 2,
              borderRadius: 6,
              border: "none",
              backgroundColor: "var(--color-accent)",
              color: "#f2e8fd",
              fontSize: 12,
              lineHeight: "14px",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <Icon name="upload" size={12} style={{ objectFit: "contain" }} />
            <span>Загрузить</span>
          </button>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {selectedFiles.map((file) => {
            const key = getUploadFileKey(file);
            const state = getFileState(key);
            const status = state?.status;
            const rejectedItem = result?.rejected.find(
              (item) => item.filename === file.name,
            );
            const acceptedItem = result?.accepted.find(
              (item) =>
                item.name === file.name ||
                item.name === file.name.replace(/\.[^.]+$/, ""),
            );
            const isAborted = !isUploading && status === "uploading";
            const isDone = status === "done";
            const isError =
              status === "error" ||
              isAborted ||
              (!isDone && status !== "uploading" && Boolean(rejectedItem));
            const errorReason =
              state?.error ?? rejectedItem?.reason ?? (isAborted ? error ?? "Загрузка отменена" : "Ошибка загрузки");

            const percent = isDone ? 100 : state?.progress ?? 0;
            const statusLabel = isDone
              ? acceptedItem
                ? `Загружено #${acceptedItem.id}`
                : "Загружено"
              : status === "uploading" || (isUploading && status === "pending")
                ? "Идёт загрузка"
                : "Готов к загрузке";

            return (
              <div
                key={key}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 16,
                  borderRadius: 10,
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      padding: 10,
                      borderRadius: 6,
                      backgroundColor: "var(--color-surface-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon name="videoCard" size={24} />
                  </div>

                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 16,
                        lineHeight: "18px",
                        fontWeight: 400,
                        color: "var(--color-text)",
                        overflowWrap: "anywhere",
                        wordBreak: "break-word",
                      }}
                    >
                      {file.name}
                    </div>

                    {isError ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                          fontSize: 14,
                          lineHeight: "16px",
                          fontWeight: 400,
                          color: "#e32525",
                        }}
                      >
                        <Icon name="warning" size={14} />
                        <span>{errorReason}</span>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: 14,
                          lineHeight: "16px",
                          fontWeight: 400,
                          color: "var(--color-text-secondary)",
                        }}
                      >
                        {statusLabel}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      flexShrink: 0,
                    }}
                  >
                    {isError && (
                      <button
                        type="button"
                        disabled={isUploading || !cameraId}
                        aria-label={`Повторить загрузку ${file.name}`}
                        title="Повторить загрузку"
                        onClick={() => handleRetryFile(file)}
                        style={{
                          ...CARD_ACTION_BUTTON_STYLE,
                          cursor: isUploading || !cameraId ? "not-allowed" : "pointer",
                          opacity: isUploading || !cameraId ? 0.45 : 1,
                        }}
                      >
                        <Icon name="arrowCounterClockwise" size={16} />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label={
                        isUploading
                          ? `Отменить загрузку ${file.name}`
                          : `Удалить файл ${file.name}`
                      }
                      title={isUploading ? "Отменить загрузку" : "Удалить"}
                      onClick={() => handleRemoveFile(key)}
                      style={CARD_ACTION_BUTTON_STYLE}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 9999,
                      backgroundColor: "#eef0ee",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        borderRadius: 9999,
                        backgroundColor: isError ? "#e32525" : "#62a744",
                        width: `${percent}%`,
                        transition: "width 0.2s ease",
                      }}
                    />
                  </div>

                  <span
                    style={{
                      fontSize: 10,
                      lineHeight: "12px",
                      fontWeight: 400,
                      color: isError ? "#e32525" : "var(--color-text)",
                      flexShrink: 0,
                    }}
                  >
                    {percent}%
                  </span>
                </div>
              </div>
            );
          })}

          {!isUploading && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              style={{
                alignSelf: "flex-start",
                border: "1px dashed var(--color-border)",
                borderRadius: 8,
                background: "transparent",
                padding: "6px 12px",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--color-accent)",
                cursor: "pointer",
              }}
            >
              + Добавить файлы
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
