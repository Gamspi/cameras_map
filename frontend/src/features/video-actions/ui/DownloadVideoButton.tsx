import type { ReactNode } from "react";
import { Button, Spinner, type ButtonSize, type ButtonVariant } from "@shared/ui";
import { useDownloadVideo } from "../model/useVideoActions";

export interface DownloadVideoButtonProps {
  videoId: number;
  filename?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
  onError?: (message: string) => void;
}

export function DownloadVideoButton({
  videoId,
  filename,
  variant = "secondary",
  size = "sm",
  fullWidth = false,
  className,
  children = "Скачать",
  onError,
}: DownloadVideoButtonProps) {
  const { downloadVideo, downloadingId } = useDownloadVideo({ onError });
  const isLoading = downloadingId === videoId;

  const handleClick = async () => {
    await downloadVideo(videoId, filename);
  };

  return (
    <Button
      variant={variant}
      size={size}
      fullWidth={fullWidth}
      className={className}
      disabled={isLoading}
      onClick={handleClick}
      leftIcon={isLoading ? <Spinner size={14} /> : undefined}
    >
      {isLoading ? "Подготовка…" : children}
    </Button>
  );
}
