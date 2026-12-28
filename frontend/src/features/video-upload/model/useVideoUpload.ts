import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@shared/api";
import { cameraKeys } from "@entities/camera";
import { userKeys } from "@entities/user";
import {
  videoKeys,
  type AcceptedVideoItem,
  type RejectedFileItem,
  type VideoUploadResponse,
} from "@entities/video";
import { uploadFileMultipart } from "../api/multipartUpload";

export type FileUploadStatus = "pending" | "uploading" | "done" | "error";

export interface FileUploadState {
  progress: number;
  status: FileUploadStatus;
  error?: string;
}

export interface UseVideoUploadOptions {
  onUploaded?: (response: VideoUploadResponse) => void;
}

export function getUploadFileKey(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

function isMp4File(file: File): boolean {
  return file.name.toLowerCase().endsWith(".mp4");
}

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    return err.detail;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Не удалось загрузить файл. Попробуйте ещё раз.";
}

export function useVideoUpload(options: UseVideoUploadOptions = {}) {
  const queryClient = useQueryClient();
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileStates, setFileStates] = useState<Record<string, FileUploadState>>({});
  const [result, setResult] = useState<VideoUploadResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onUploadedRef = useRef(options.onUploaded);
  onUploadedRef.current = options.onUploaded;

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const uploadFiles = useCallback(
    async (cameraId: string, files: File[]): Promise<VideoUploadResponse | null> => {
      if (!cameraId || files.length === 0) return null;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const accepted: AcceptedVideoItem[] = [];
      const rejected: RejectedFileItem[] = [];
      const validFiles: File[] = [];
      const initialStates: Record<string, FileUploadState> = {};

      for (const file of files) {
        const key = getUploadFileKey(file);
        if (!isMp4File(file)) {
          const reason = "Поддерживаются только файлы формата .mp4";
          rejected.push({ filename: file.name, reason });
          initialStates[key] = { progress: 0, status: "error", error: reason };
        } else if (file.size === 0) {
          const reason = "Файл пуст (0 байт)";
          rejected.push({ filename: file.name, reason });
          initialStates[key] = { progress: 0, status: "error", error: reason };
        } else {
          validFiles.push(file);
          initialStates[key] = { progress: 0, status: "pending" };
        }
      }

      setProgress(0);
      setError(null);
      setResult(null);
      setFileStates(initialStates);

      if (validFiles.length === 0) {
        const response: VideoUploadResponse = { accepted, rejected };
        setResult(response);
        setIsUploading(false);
        abortControllerRef.current = null;
        return response;
      }

      setIsUploading(true);

      const totalValidBytes = validFiles.reduce((sum, file) => sum + file.size, 0);
      let completedValidBytes = 0;

      const updateOverallProgress = (currentLoaded: number) => {
        if (totalValidBytes <= 0) {
          setProgress(100);
          return;
        }
        const totalLoaded = Math.min(completedValidBytes + currentLoaded, totalValidBytes);
        setProgress(Math.min(100, Math.round((totalLoaded / totalValidBytes) * 100)));
      };

      const invalidateAfterUpload = async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: videoKeys.all }),
          queryClient.invalidateQueries({ queryKey: cameraKeys.all }),
          queryClient.invalidateQueries({ queryKey: userKeys.all }),
        ]);
      };

      try {
        for (const file of validFiles) {
          if (controller.signal.aborted) {
            throw new DOMException("Upload aborted", "AbortError");
          }

          const key = getUploadFileKey(file);
          setFileStates((prev) => ({
            ...prev,
            [key]: { progress: 0, status: "uploading" },
          }));

          try {
            const item = await uploadFileMultipart(cameraId, file, {
              signal: controller.signal,
              concurrency: 3,
              onProgress: ({ loadedBytes, percent }) => {
                setFileStates((prev) => ({
                  ...prev,
                  [key]: { progress: percent, status: "uploading" },
                }));
                updateOverallProgress(loadedBytes);
              },
            });

            accepted.push(item);
            completedValidBytes += file.size;
            updateOverallProgress(0);
            setFileStates((prev) => ({
              ...prev,
              [key]: { progress: 100, status: "done" },
            }));
          } catch (err) {
            if (
              controller.signal.aborted ||
              (err instanceof DOMException && err.name === "AbortError")
            ) {
              throw err;
            }

            const reason = getErrorMessage(err);
            rejected.push({ filename: file.name, reason });
            completedValidBytes += file.size;
            updateOverallProgress(0);
            setFileStates((prev) => ({
              ...prev,
              [key]: {
                progress: prev[key]?.progress ?? 0,
                status: "error",
                error: reason,
              },
            }));
          }
        }

        const response: VideoUploadResponse = { accepted, rejected };
        setResult(response);
        if (accepted.length > 0) {
          await invalidateAfterUpload();
          onUploadedRef.current?.(response);
        }
        return response;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setError("Загрузка отменена");
          if (accepted.length > 0) {
            await invalidateAfterUpload();
          }
          return null;
        }
        setError(getErrorMessage(err));
        return null;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsUploading(false);
      }
    },
    [queryClient],
  );

  const abort = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const reset = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsUploading(false);
    setProgress(0);
    setFileStates({});
    setResult(null);
    setError(null);
  }, []);

  return {
    uploadFiles,
    abort,
    reset,
    isUploading,
    progress,
    fileStates,
    result,
    error,
  };
}
