import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, uploadWithProgress } from "@shared/api";
import { cameraKeys } from "@entities/camera";
import { userKeys } from "@entities/user";
import { videoKeys, type VideoUploadResponse } from "@entities/video";

export interface UseVideoUploadOptions {
  onUploaded?: (response: VideoUploadResponse) => void;
}

export function useVideoUpload(options: UseVideoUploadOptions = {}) {
  const queryClient = useQueryClient();
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<VideoUploadResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onUploadedRef = useRef(options.onUploaded);
  onUploadedRef.current = options.onUploaded;

  const uploadFiles = useCallback(
    async (cameraId: string, files: File[]): Promise<VideoUploadResponse | null> => {
      if (!cameraId || files.length === 0) return null;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsUploading(true);
      setProgress(0);
      setError(null);
      setResult(null);

      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }

      try {
        const response = await uploadWithProgress<VideoUploadResponse>(
          `/cameras/${encodeURIComponent(cameraId)}/videos`,
          formData,
          (percent) => setProgress(percent),
          controller.signal,
        );

        setProgress(100);
        setResult(response);

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: videoKeys.all }),
          queryClient.invalidateQueries({ queryKey: cameraKeys.all }),
          queryClient.invalidateQueries({ queryKey: userKeys.all }),
        ]);

        onUploadedRef.current?.(response);
        return response;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setError("Загрузка отменена");
          return null;
        }
        if (err instanceof ApiError) {
          setError(err.detail);
        } else {
          setError("Не удалось загрузить файлы. Попробуйте ещё раз.");
        }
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
    setResult(null);
    setError(null);
  }, []);

  return {
    uploadFiles,
    abort,
    reset,
    isUploading,
    progress,
    result,
    error,
  };
}
