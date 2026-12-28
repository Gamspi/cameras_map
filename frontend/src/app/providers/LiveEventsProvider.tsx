import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToEvents } from "@shared/api";
import { analysisKeys } from "@entities/analysis";
import { cameraKeys } from "@entities/camera";
import { userKeys } from "@entities/user";
import { videoKeys } from "@entities/video";
import { useAuth } from "./AuthProvider";

export interface LiveEventsProviderProps {
  children: ReactNode;
}

export function LiveEventsProvider({ children }: LiveEventsProviderProps) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const controller = new AbortController();
    let openCount = 0;
    let flushTimer: number | null = null;

    const KEY_MAP = {
      video: videoKeys.all,
      camera: cameraKeys.all,
      analysis: analysisKeys.all,
      user: userKeys.all,
    } as const;

    type KeyName = keyof typeof KEY_MAP;
    const pendingKeys = new Set<KeyName>();

    const scheduleInvalidation = (...keys: KeyName[]) => {
      for (const key of keys) {
        pendingKeys.add(key);
      }
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
      }
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        const toInvalidate = Array.from(pendingKeys);
        pendingKeys.clear();
        for (const key of toInvalidate) {
          void queryClient.invalidateQueries({ queryKey: KEY_MAP[key] });
        }
      }, 200);
    };

    subscribeToEvents({
      signal: controller.signal,
      onOpen: () => {
        openCount += 1;
        if (openCount > 1) {
          scheduleInvalidation("video", "camera", "analysis");
        }
      },
      onEvent: (message) => {
        switch (message.event) {
          case "video.updated":
          case "video.deleted":
            scheduleInvalidation("video", "user");
            break;
          case "camera.updated":
            scheduleInvalidation("camera");
            break;
          case "analysis.updated":
            scheduleInvalidation("analysis", "video");
            break;
          default:
            break;
        }
      },
    });

    return () => {
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
        flushTimer = null;
      }
      pendingKeys.clear();
      controller.abort();
    };
  }, [isAuthenticated, queryClient]);

  return <>{children}</>;
}
